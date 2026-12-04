import {useAdminView} from '../../hooks/useAdminView';
import {useAdminBadge} from '../../hooks/useAdminInbox';
import { useActiveTabInView } from './WorkspaceTabs';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ThursdayPicksPanel, useThursdayData } from './ThursdayPicksPanel';
import { EmailGallery, useEmailManifest } from './EmailGallery';
import { SAMPLE_MONDAY, SAMPLE_THURSDAY } from './emailPlannerFixtures';
import { SEGMENTS, segmentReaders, type SegmentProfile } from '@/src/lib/emailSegments';
import './email-planner.css';
import {
  collection, doc, getDoc, onSnapshot, query, runTransaction, where, writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle, Bell, Bold, BookOpenText, CalendarDays, Check, Copy, Eye, FileText, Heading3,
  HelpCircle, History, Inbox, LayoutDashboard, Link2, List, Loader2, MailCheck, MapPin, Monitor, Newspaper, PenLine, Quote, RefreshCw,
  Send, ShieldCheck, Smartphone, Sparkles, Trash2, Users, X,
} from 'lucide-react';

import { useAuth } from '@/src/components/FirebaseProvider';
import { db } from '@/src/firebase';
import { alertPushContent } from '@/src/lib/alerts';
import type { Incident } from '@/src/types';
import type { UserProfile } from '@/src/hooks/useAdminData';
import {
  CONTRIBUTION_STYLE_COPY,
  CONTRIBUTION_AUDIENCE_COPY,
  CONTRIBUTION_OUTLINES,
  DIGEST_CONTRIBUTION_AUDIENCES,
  DIGEST_CONTRIBUTION_STYLES,
  DIGEST_TEMPLATE_PURPOSES,
  digestBodyPlainText,
  contributionAppliesToScope,
  normalizeDigestUrl,
  parseDigestBody,
  upcomingDigestWeeks,
  type DigestInlineToken,
  type DigestContribution,
  type DigestContributionAudience,
  type DigestContributionStyle,
} from '@/src/lib/digestPlanner';
import {
  AdminButton, Chip, Field, Panel, StatusDot, T, display, inputClass, inputStyle, mono,
} from './ui';
import { configuredDigestAudienceForecast, DigestAudienceForecast } from './DigestAudienceForecast';
import { DigestReplyInbox } from './DigestReplyInbox';
import { calgaryDateTimeFormat } from '../../lib/calgaryTz';

const MAX_BODY = 2400;
const MIN_BODY = 20;
const PROOF_SERVICE_ENABLED = String(import.meta.env.VITE_DIGEST_PROOF_ENABLED ?? '').toLowerCase() === 'true';

const TEMPLATE_ICONS = {
  welcome: BookOpenText,
  weekly: Newspaper,
  'admin-proof': ShieldCheck,
} as const;

const AUDIENCE_ICONS = {
  everyone: Users,
  local: MapPin,
  citywide: Newspaper,
} as const;

type SaveState = 'idle' | 'loading' | 'saving' | 'saved' | 'error' | 'conflict';
type MessageTone = 'neutral' | 'ok' | 'attention' | 'critical';
type TestStatus = 'pending' | 'sending' | 'retrying' | 'sent' | 'partial' | 'failed';
type PlannerView = 'overview' | 'emails' | 'readers' | 'compose' | 'replies' | 'rules';

type TestRequest = {
  id: string;
  planWeekKey: string;
  action?: 'preview' | 'cancelled';
  status: TestStatus;
  submittedAt: number;
  submittedByEmail?: string;
  processedAt?: number | null;
  error?: string | null;
  recipients?: Array<{ email: string; ok: boolean; providerId?: string; error?: string }>;
};

type Draft = {
  headline: string;
  preheader: string;
  body: string;
  style: DigestContributionStyle;
  audience: DigestContributionAudience;
  byline: string;
  ctaLabel: string;
  ctaUrl: string;
  baseRevision: number;
  ownerUid: string;
  savedAt: number;
};

class PlannerConflictError extends Error {}

const DRAFT_TTL = 30 * 24 * 60 * 60 * 1000;
const draftKey = (uid: string, weekKey: string) => `cw_weekly_email_draft_${uid}_${weekKey}`;
const draftRead = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const draftRemove = (key: string) => { try { localStorage.removeItem(key); } catch { /* storage may be blocked */ } };
const draftWrite = (key: string, value: Draft) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
};
const signature = (
  headline: string, preheader: string, body: string, style: DigestContributionStyle,
  audience: DigestContributionAudience, byline: string, ctaLabel: string, ctaUrl: string,
) => JSON.stringify([headline, preheader, body, style, audience, byline, ctaLabel, ctaUrl]);

function formatTime(value: number | undefined): string {
  if (!value) return '';
  return calgaryDateTimeFormat('en-CA', {
    timeZone: 'America/Edmonton', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(new Date(value));
}

function safeDraft(value: string | null, ownerUid: string): Draft | null {
  if (!value) return null;
  try {
    const draft = JSON.parse(value) as Partial<Draft>;
    if (
      typeof draft.headline !== 'string' || typeof draft.preheader !== 'string' || typeof draft.body !== 'string' ||
      typeof draft.byline !== 'string' || typeof draft.ctaLabel !== 'string' || typeof draft.ctaUrl !== 'string' ||
      typeof draft.baseRevision !== 'number' || typeof draft.savedAt !== 'number' || draft.ownerUid !== ownerUid ||
      Date.now() - draft.savedAt > DRAFT_TTL ||
      !DIGEST_CONTRIBUTION_STYLES.includes(draft.style as DigestContributionStyle) ||
      !DIGEST_CONTRIBUTION_AUDIENCES.includes(draft.audience as DigestContributionAudience)
    ) return null;
    return draft as Draft;
  } catch {
    return null;
  }
}

function PreviewInline({ tokens }: { tokens: DigestInlineToken[] }) {
  return <>{tokens.map((token, index) => {
    if (token.type === 'strong') return <strong key={index} style={{ color: '#F2EFE8' }}>{token.text}</strong>;
    if (token.type === 'link') return <span key={index} className="font-semibold underline" style={{ color: '#87DCE8' }}>{token.text}</span>;
    return <span key={index} className="whitespace-pre-line">{token.text}</span>;
  })}</>;
}

function PreviewBody({ body }: { body: string }) {
  const blocks = parseDigestBody(body);
  if (!blocks.length) return <p style={{ color: '#9DB2C9' }}>Your optional opening note will appear here.</p>;
  return <div className="mt-2 space-y-2.5 text-[0.82rem] leading-relaxed" style={{ color: '#C9D6E4' }}>
    {blocks.map((block, index) => {
      if (block.type === 'heading') return <p key={index} className="pt-1 text-[0.92rem] font-bold" style={{ fontFamily: display, color: '#F2EFE8' }}><PreviewInline tokens={block.content} /></p>;
      if (block.type === 'quote') return <blockquote key={index} className="border-s-2 ps-3 italic" style={{ borderColor: '#FFDF4F' }}><PreviewInline tokens={block.content} /></blockquote>;
      if (block.type === 'list') return <ul key={index} className="space-y-1 ps-4">{block.items.map((item, itemIndex) => <li key={itemIndex} className="list-disc marker:text-[#FFDF4F]"><PreviewInline tokens={item} /></li>)}</ul>;
      return <p key={index}><PreviewInline tokens={block.content} /></p>;
    })}
  </div>;
}

function DeliveryStatus({ request }: { request: TestRequest | undefined }) {
  if (!request) {
    return <span className="text-xs" style={{ color: T.muted }}>No test has been sent for this edition.</span>;
  }
  const action = request.action === 'cancelled' ? 'Cancellation notice' : 'Test email';
  const config: Record<TestStatus, { tone: 'neutral' | 'attention' | 'critical' | 'ok'; label: string }> = {
    pending: { tone: 'attention', label: `${action} queued` },
    sending: { tone: 'attention', label: `${action} sending` },
    retrying: { tone: 'attention', label: `${action} retrying` },
    sent: { tone: 'ok', label: request.action === 'cancelled' ? 'Admins notified' : 'Delivered to every admin' },
    partial: { tone: 'critical', label: 'Some admin tests failed' },
    failed: { tone: 'critical', label: `${action} failed` },
  };
  const shown = config[request.status] ?? config.pending;
  return (
    <div className="flex min-w-0 items-center gap-2" aria-live="polite">
      <StatusDot tone={shown.tone} pulse={['pending', 'sending', 'retrying'].includes(request.status)} />
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold" style={{ color: shown.tone === 'critical' ? T.critical : T.ink }}>
          {shown.label}
        </p>
        <p className="truncate text-[0.68rem]" style={{ color: T.muted }}>
          {formatTime(request.processedAt ?? request.submittedAt)}
          {request.submittedByEmail ? ` · requested by ${request.submittedByEmail}` : ''}
        </p>
      </div>
    </div>
  );
}

function OpeningPreview({
  style, headline, body, weekKey, byline, ctaLabel,
}: {
  style: DigestContributionStyle;
  headline: string;
  body: string;
  weekKey: string;
  byline: string;
  ctaLabel: string;
}) {
  const copy = CONTRIBUTION_STYLE_COPY[style];
  const content = (
    <>
      <p className="text-lg font-bold leading-snug" style={{ fontFamily: display, color: '#F2EFE8' }}>
        {headline.trim() || copy.label}
      </p>
      <PreviewBody body={body} />
      {byline.trim() && <p className="mt-3 text-[0.72rem] font-semibold" style={{ color: '#9DB2C9' }}>{byline.trim()}</p>}
      {ctaLabel.trim() && <span className="mt-4 inline-block rounded-sm px-3 py-2 text-[0.7rem] font-bold" style={{ background: '#F2EFE8', color: '#06162F' }}>{ctaLabel.trim()} →</span>}
    </>
  );

  if (style === 'news-brief') {
    return (
      <div className="rounded-sm border p-4" style={{ background: '#0E2242', borderColor: '#22406C' }}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-[0.62rem] font-bold uppercase tracking-[0.14em]" style={{ color: '#FFDF4F' }}>{copy.emailLabel}</p>
          <p className="text-[0.62rem]" style={{ color: '#9DB2C9', fontFamily: mono }}>{weekKey}</p>
        </div>
        {content}
      </div>
    );
  }

  if (style === 'personal-story') {
    return (
      <div className="border-y px-1 py-4" style={{ borderColor: '#2E5287' }}>
        <p className="mb-3 text-[0.62rem] font-bold uppercase tracking-[0.14em]" style={{ color: '#FFDF4F' }}>{copy.emailLabel}</p>
        {content}
        {!byline.trim() && <p className="mt-4 text-[0.72rem] font-semibold" style={{ color: '#9DB2C9' }}>From the Calgary Watch team</p>}
      </div>
    );
  }

  return (
    <div className="rounded-lg border p-4" style={{ background: '#0E2242', borderColor: '#22406C' }}>
      <p className="mb-2 text-[0.62rem] font-bold uppercase tracking-[0.14em]" style={{ color: '#FFDF4F' }}>{copy.emailLabel}</p>
      {content}
    </div>
  );
}

/**
 * A mock of the browser/phone push that rides along with the alert email, built
 * from the same alertPushContent the sender uses so the two never diverge. The
 * sample mirrors the alert-email fixture (an emergency + two nearby reports).
 */
function PushNotificationPreview() {
  const sample = [
    { title: 'Grass fire near the pathway' },
    { title: 'Break and enter on the 200 block' },
    { title: 'Catalytic converter theft reported' },
  ] as unknown as Incident[];
  const { title, body } = alertPushContent(sample);
  return (
    <div className="mx-auto mb-4 max-w-[26rem]">
      <p className="mb-2 flex items-center gap-1.5 text-[0.68rem] font-bold" style={{ color: T.muted }}>
        <Smartphone size={12} /> Also delivered as a push notification
      </p>
      <div className="flex items-start gap-3 rounded-2xl p-3 shadow-sm" style={{ background: '#F4F5F7', border: '1px solid #E2E5EA' }}>
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: '#06162F' }}>
          <Bell size={17} className="text-[#F2EFE8]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[0.64rem]" style={{ color: '#6B7280' }}>
            <span className="font-semibold" style={{ color: '#374151' }}>Calgary Watch</span>
            <span>· now</span>
          </div>
          <p className="mt-0.5 text-[0.82rem] font-bold leading-tight" style={{ color: '#111827' }}>{title}</p>
          <p className="mt-0.5 text-[0.76rem] leading-snug" style={{ color: '#4B5563' }}>{body}</p>
        </div>
      </div>
    </div>
  );
}

// Dev server with no Firebase (`/admin?preview`): sample readers, so the
// segment cards and recipient lists can be reviewed. False in production.
const DEV_SAMPLE = Boolean(import.meta.env?.DEV) && !db;

export function WeeklyEmailPlanner({ profiles: liveProfiles, profilesLoading: liveLoading, profilesError }: { profiles: UserProfile[]; profilesLoading: boolean; profilesError: string }) {
  const { user } = useAuth();
  const profiles = DEV_SAMPLE && !liveProfiles.length ? SAMPLE_MONDAY : liveProfiles;
  const profilesLoading = DEV_SAMPLE ? false : liveLoading;
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const toggleGroup = (id: string) => setOpenGroups((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const thursdayData = useThursdayData(DEV_SAMPLE ? SAMPLE_THURSDAY : undefined);
  const emailCases = useEmailManifest();
  const [galleryFile, setGalleryFile] = useState('digest.html');
  const weeks = useMemo(() => upcomingDigestWeeks(Date.now(), 8), []);
  const [plannerView, setPlannerView] = useAdminView(['overview','emails','readers','compose','replies','rules'] as const,'overview');
  const replyBadge = useAdminBadge('planner', 'replies');
  const tabsRef = useRef<HTMLElement>(null);
  useActiveTabInView(tabsRef, plannerView);
  const [plans, setPlans] = useState<Record<string, DigestContribution>>({});
  const [selectedWeek, setSelectedWeek] = useState(weeks[0]?.weekKey ?? '');
  const [loadedPlan, setLoadedPlan] = useState<DigestContribution | null>(null);
  const [headline, setHeadline] = useState('');
  const [preheader, setPreheader] = useState('');
  const [body, setBody] = useState('');
  const [style, setStyle] = useState<DigestContributionStyle>('neighbour-note');
  const [audience, setAudience] = useState<DigestContributionAudience>('everyone');
  const [byline, setByline] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [previewMode, setPreviewMode] = useState<'visual' | 'text'>('visual');
  const [previewWidth, setPreviewWidth] = useState<'desktop' | 'mobile'>('desktop');
  const [previewScope, setPreviewScope] = useState<'local' | 'citywide'>('local');
  const [activeTemplateId, setActiveTemplateId] = useState<(typeof DIGEST_TEMPLATE_PURPOSES)[number]['id']>('weekly');
  const [saveState, setSaveState] = useState<SaveState>('loading');
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<MessageTone>('neutral');
  const [testRequests, setTestRequests] = useState<TestRequest[]>([]);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const selected = weeks.find((week) => week.weekKey === selectedWeek) ?? weeks[0];
  const loadedRevision = loadedPlan?.revision ?? 0;
  const baseline = signature(
    loadedPlan?.headline ?? '', loadedPlan?.preheader ?? '', loadedPlan?.body ?? '', loadedPlan?.style ?? 'neighbour-note',
    loadedPlan?.audience ?? 'everyone',
    loadedPlan?.byline ?? '', loadedPlan?.ctaLabel ?? '', loadedPlan?.ctaUrl ?? '',
  );
  const dirty = saveState !== 'loading'
    && signature(headline, preheader, body, style, audience, byline, ctaLabel, ctaUrl) !== baseline;
  const remoteRevision = plans[selectedWeek]?.revision ?? 0;
  const hasRemoteChange = saveState !== 'loading' && remoteRevision !== loadedRevision;
  const bodyLength = body.trim().length;
  const validBody = bodyLength >= MIN_BODY && body.length <= MAX_BODY;
  const hasCta = !!ctaLabel.trim() || !!ctaUrl.trim();
  const validCta = !hasCta || (!!ctaLabel.trim() && !!normalizeDigestUrl(ctaUrl));
  const hasOutlinePrompts = /replace this/i.test(body);
  const formattedLinks = [...body.matchAll(/\[[^\]\n]+\]\(([^)\n]*)\)/g)];
  const validBodyLinks = !body.includes('](') || (
    formattedLinks.length > 0 && formattedLinks.every((match) => !!normalizeDigestUrl(match[1]))
  );
  const canSubmit = PROOF_SERVICE_ENABLED && !!db && !!user && !!selected && validBody && validCta && validBodyLinks && !hasOutlinePrompts
    && dirty && !hasRemoteChange && saveState !== 'saving';
  const latestTest = testRequests[0];
  const activeTemplate = DIGEST_TEMPLATE_PURPOSES.find((template) => template.id === activeTemplateId)
    ?? DIGEST_TEMPLATE_PURPOSES[1];

  useEffect(() => {
    if (!db) return;
    return onSnapshot(collection(db, 'weekly_email_plans'), (snapshot) => {
      const next: Record<string, DigestContribution> = {};
      snapshot.docs.forEach((item) => {
        const value = item.data() as DigestContribution;
        if (value.status === 'published') next[item.id] = value;
      });
      setPlans(next);
    }, (error) => {
      console.error('Could not load weekly email plans:', error);
      setMessage('Saved editions could not be loaded. Check the connection before writing.');
      setMessageTone('critical');
      setSaveState('error');
    });
  }, []);

  useEffect(() => {
    if (!db || !selectedWeek) return;
    const tests = query(collection(db, 'digest_test_requests'), where('planWeekKey', '==', selectedWeek));
    return onSnapshot(tests, (snapshot) => {
      const rows = snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as TestRequest));
      rows.sort((a, b) => (b.submittedAt ?? 0) - (a.submittedAt ?? 0));
      setTestRequests(rows);
    }, (error) => {
      console.error('Could not load planner delivery status:', error);
      setTestRequests([]);
    });
  }, [selectedWeek]);

  async function loadWeek(weekKey: string, discardDraft = false) {
    if (!db || !user?.uid) return;
    setSaveState('loading');
    setMessage('');
    try {
      const snapshot = await getDoc(doc(db, 'weekly_email_plans', weekKey));
      const plan = snapshot.exists() ? snapshot.data() as DigestContribution : null;
      const revision = plan?.revision ?? 0;
      const key = draftKey(user?.uid ?? '', weekKey);
      const stored = discardDraft ? null : safeDraft(draftRead(key), user?.uid ?? '');
      const draft = stored?.baseRevision === revision ? stored : null;
      if (stored && !draft) draftRemove(key);

      setLoadedPlan(plan);
      setHeadline(draft?.headline ?? plan?.headline ?? '');
      setPreheader(draft?.preheader ?? plan?.preheader ?? '');
      setBody(draft?.body ?? plan?.body ?? '');
      setStyle(draft?.style ?? plan?.style ?? 'neighbour-note');
      setAudience(draft?.audience ?? plan?.audience ?? 'everyone');
      setByline(draft?.byline ?? plan?.byline ?? '');
      setCtaLabel(draft?.ctaLabel ?? plan?.ctaLabel ?? '');
      setCtaUrl(draft?.ctaUrl ?? plan?.ctaUrl ?? '');
      setSaveState('idle');
      if (draft) {
        setMessage('Your saved draft was restored on this device.');
        setMessageTone('attention');
      }
    } catch (error) {
      console.error('Could not load this email week:', error);
      setSaveState('error');
      setMessage('This edition could not be loaded. Nothing you type will be scheduled until it reconnects.');
      setMessageTone('critical');
    }
  }

  useEffect(() => { if (user?.uid) void loadWeek(selectedWeek); }, [user?.uid]);

  useEffect(() => {
    if (!selectedWeek || saveState === 'loading') return;
    if (dirty) {
      const draft: Draft = {
        headline, preheader, body, style, audience, byline, ctaLabel, ctaUrl,
        baseRevision: loadedRevision, ownerUid: user?.uid ?? '', savedAt: Date.now(),
      };
      draftWrite(draftKey(user?.uid ?? '', selectedWeek), draft);
    } else {
      draftRemove(draftKey(user?.uid ?? '', selectedWeek));
    }
  }, [audience, body, byline, ctaLabel, ctaUrl, dirty, headline, loadedRevision, preheader, saveState, selectedWeek, style, user?.uid]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function changeWeek(nextWeek: string) {
    if (nextWeek === selectedWeek) return;
    if (dirty && !window.confirm('Leave this edition? Your draft will remain on this device.')) return;
    setSelectedWeek(nextWeek);
    setTestRequests([]);
    await loadWeek(nextWeek);
  }

  async function reloadRemote() {
    if (dirty && !window.confirm('Replace your draft with the latest saved version?')) return;
    await loadWeek(selectedWeek, true);
  }

  function testPayload(plan: DigestContribution, action: 'preview' | 'cancelled' = 'preview') {
    return {
      action,
      planWeekKey: plan.weekKey,
      headline: plan.headline,
      preheader: plan.preheader ?? '',
      body: plan.body,
      style: plan.style,
      audience: plan.audience ?? 'everyone',
      byline: plan.byline ?? '',
      ctaLabel: plan.ctaLabel ?? '',
      ctaUrl: plan.ctaUrl ?? '',
      revision: plan.revision ?? 1,
      submittedByUid: user!.uid,
      submittedByEmail: user!.email ?? '',
      submittedAt: Date.now(),
      status: 'pending',
      processedAt: null,
    };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit || !db || !user || !selected) return;
    setSaveState('saving');
    setMessage('');

    const now = Date.now();
    const testRef = doc(collection(db, 'digest_test_requests'));
    const auditRef = doc(collection(db, 'admin_audit_logs'));
    const planRef = doc(db, 'weekly_email_plans', selected.weekKey);

    try {
      let savedPlan: DigestContribution | null = null;
      await runTransaction(db, async (transaction) => {
        const current = await transaction.get(planRef);
        const server = current.exists() ? current.data() as DigestContribution : null;
        const serverRevision = server?.revision ?? 0;
        if (serverRevision !== loadedRevision) throw new PlannerConflictError();

        savedPlan = {
          weekKey: selected.weekKey,
          weekStart: selected.weekStart,
          headline: headline.trim(),
          preheader: preheader.trim(),
          body: body.trim(),
          style,
          audience,
          byline: byline.trim(),
          ctaLabel: ctaLabel.trim(),
          ctaUrl: ctaLabel.trim() ? normalizeDigestUrl(ctaUrl) : '',
          status: 'published',
          authorUid: user.uid,
          authorEmail: user.email ?? '',
          authorName: user.displayName ?? '',
          createdAt: server?.createdAt ?? now,
          updatedAt: now,
          revision: serverRevision + 1,
        };
        transaction.set(planRef, savedPlan);
        transaction.set(testRef, testPayload(savedPlan));
        transaction.set(auditRef, {
          action: server ? 'weekly_email_plan_update' : 'weekly_email_plan_create',
          targetCollection: 'weekly_email_plans', targetId: selected.weekKey,
          adminUid: user.uid, adminEmail: user.email ?? '', timestamp: now,
          changes: {
            revision: savedPlan.revision, style, audience, headline: savedPlan.headline,
            bodyLength: savedPlan.body.length, hasPreheader: !!savedPlan.preheader,
            hasByline: !!savedPlan.byline, hasCta: !!savedPlan.ctaUrl,
          },
          metadata: { testRequestId: testRef.id },
        });
      });

      setLoadedPlan(savedPlan);
      setHeadline(savedPlan!.headline);
      setPreheader(savedPlan!.preheader ?? '');
      setBody(savedPlan!.body);
      setByline(savedPlan!.byline ?? '');
      setCtaLabel(savedPlan!.ctaLabel ?? '');
      setCtaUrl(savedPlan!.ctaUrl ?? '');
      draftRemove(draftKey(user.uid, selected.weekKey));
      setSaveState('saved');
      setMessage('Approved for Monday. Test delivery has started for every admin.');
      setMessageTone('ok');
    } catch (error) {
      if (error instanceof PlannerConflictError) {
        setSaveState('conflict');
        setMessage('Another admin changed this edition while you were writing. Review their version before publishing yours.');
        setMessageTone('critical');
      } else {
        console.error('Could not save weekly email plan:', error);
        setSaveState('error');
        setMessage('Nothing was scheduled. Your draft is still safe in this tab.');
        setMessageTone('critical');
      }
    }
  }

  async function resendTest() {
    if (!PROOF_SERVICE_ENABLED || !db || !user || !loadedPlan || dirty || hasRemoteChange || saveState === 'saving') return;
    setSaveState('saving');
    const testRef = doc(collection(db, 'digest_test_requests'));
    const auditRef = doc(collection(db, 'admin_audit_logs'));
    try {
      const batch = writeBatch(db);
      batch.set(testRef, testPayload(loadedPlan));
      batch.set(auditRef, {
        action: 'weekly_email_plan_retest', targetCollection: 'weekly_email_plans', targetId: selectedWeek,
        adminUid: user.uid, adminEmail: user.email ?? '', timestamp: Date.now(),
        changes: { revision: loadedRevision }, metadata: { testRequestId: testRef.id },
      });
      await batch.commit();
      setSaveState('saved');
      setMessage('A fresh test is on its way to every admin.');
      setMessageTone('ok');
    } catch (error) {
      console.error('Could not resend planner test:', error);
      setSaveState('error');
      setMessage('The saved note is unchanged, but the new test could not be queued.');
      setMessageTone('critical');
    }
  }

  async function unschedule() {
    if (!db || !user || !loadedPlan || dirty || hasRemoteChange) return;
    if (!window.confirm(`Remove the opening note from ${selected?.label}? The standard weekly email will still send.`)) return;
    setSaveState('saving');
    const planRef = doc(db, 'weekly_email_plans', selectedWeek);
    const testRef = doc(collection(db, 'digest_test_requests'));
    const auditRef = doc(collection(db, 'admin_audit_logs'));
    try {
      await runTransaction(db, async (transaction) => {
        const current = await transaction.get(planRef);
        const server = current.exists() ? current.data() as DigestContribution : null;
        if (!server || (server.revision ?? 0) !== loadedRevision) throw new PlannerConflictError();
        transaction.delete(planRef);
        transaction.set(testRef, testPayload(server, 'cancelled'));
        transaction.set(auditRef, {
          action: 'weekly_email_plan_delete', targetCollection: 'weekly_email_plans', targetId: selectedWeek,
          adminUid: user.uid, adminEmail: user.email ?? '', timestamp: Date.now(),
          changes: { removedRevision: loadedRevision }, metadata: { notificationRequestId: testRef.id },
        });
      });
      draftRemove(draftKey(user.uid, selectedWeek));
      setLoadedPlan(null);
      setHeadline(''); setPreheader(''); setBody(''); setStyle('neighbour-note'); setAudience('everyone'); setByline(''); setCtaLabel(''); setCtaUrl('');
      setSaveState('saved');
      setMessage('Opening note removed. The normal weekly brief remains scheduled, and every admin is being notified.');
      setMessageTone('ok');
    } catch (error) {
      if (error instanceof PlannerConflictError) {
        setSaveState('conflict');
        setMessage('This edition changed before it could be removed. Load the latest version and review it first.');
      } else {
        console.error('Could not unschedule weekly email note:', error);
        setSaveState('error');
        setMessage('The opening note is still scheduled. It could not be removed.');
      }
      setMessageTone('critical');
    }
  }

  function insertFormatting(prefix: string, suffix = '', fallback = '') {
    const field = bodyRef.current;
    if (!field) return;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const selectedText = body.slice(start, end) || fallback;
    const next = `${body.slice(0, start)}${prefix}${selectedText}${suffix}${body.slice(end)}`;
    if (next.length > MAX_BODY) return;
    setBody(next);
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(start + prefix.length, start + prefix.length + selectedText.length);
    });
  }

  function insertLink() {
    const field = bodyRef.current;
    if (!field) return;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const label = body.slice(start, end) || 'link text';
    const inserted = `[${label}](https://)`;
    if (body.length + inserted.length - (end - start) > MAX_BODY) return;
    setBody(`${body.slice(0, start)}${inserted}${body.slice(end)}`);
    requestAnimationFrame(() => {
      const cursor = start + 1 + label.length + '](https://'.length;
      field.focus();
      field.setSelectionRange(cursor, cursor);
    });
  }

  function copyAnotherEdition() {
    const source = weeks.map((week) => plans[week.weekKey]).find((plan) => plan && plan.weekKey !== selectedWeek);
    if (!source) return;
    setHeadline(source.headline);
    setPreheader(source.preheader ?? '');
    setBody(source.body);
    setStyle(source.style);
    setAudience(source.audience ?? 'everyone');
    setByline(source.byline ?? '');
    setCtaLabel(source.ctaLabel ?? '');
    setCtaUrl(source.ctaUrl ?? '');
    setMessage(`Copied ${source.weekKey} into this draft. Review dates and links before scheduling.`);
    setMessageTone('attention');
  }

  function applyOutline() {
    const outline = CONTRIBUTION_OUTLINES[style];
    if ((headline.trim() || body.trim()) && !window.confirm('Replace the current headline and contribution with this outline?')) return;
    setHeadline(outline.headline);
    setBody(outline.body);
    setMessage(`${outline.label} added. Replace every prompt before scheduling.`);
    setMessageTone('attention');
    requestAnimationFrame(() => bodyRef.current?.focus());
  }

  const toneColor: Record<MessageTone, string> = {
    neutral: T.muted, ok: T.ok, attention: T.attention, critical: T.critical,
  };
  const wordCount = body.trim() ? digestBodyPlainText(body).trim().split(/\s+/).length : 0;
  const readingSeconds = Math.max(5, Math.ceil((wordCount / 220) * 60));
  const previewShowsOpening = contributionAppliesToScope(
    { audience }, previewScope === 'local' ? 'home' : 'city',
  );
  const plainTextPreview = [
    CONTRIBUTION_STYLE_COPY[style].emailLabel.toUpperCase(),
    headline.trim() || CONTRIBUTION_STYLE_COPY[style].label,
    '', digestBodyPlainText(body).trim(),
    ...(byline.trim() ? ['', byline.trim()] : []),
    ...(ctaLabel.trim() && normalizeDigestUrl(ctaUrl) ? ['', `${ctaLabel.trim()}: ${normalizeDigestUrl(ctaUrl)}`] : []),
  ].join('\n');
  const reusablePlan = weeks.some((week) => week.weekKey !== selectedWeek && plans[week.weekKey]);
  const preflightIssues = [
    ...(!PROOF_SERVICE_ENABLED ? ['Finish Firebase proof-service setup before approval so every admin receives the required proof'] : []),
    ...(!validBody ? [bodyLength === 0 ? 'Write the opening note' : body.length > MAX_BODY ? `Shorten the note by ${body.length - MAX_BODY} characters` : `${MIN_BODY - bodyLength} more characters needed`] : []),
    ...(hasOutlinePrompts ? ['Replace the outline prompts'] : []),
    ...(!validBodyLinks ? ['Finish or remove the incomplete body link'] : []),
    ...(!validCta ? ['Complete both call-to-action fields with an https:// link'] : []),
    ...(hasRemoteChange ? ['Load the latest saved revision'] : []),
  ];
  const audienceForecast = useMemo(() => configuredDigestAudienceForecast(profiles), [profiles]);
  const nextWeek = weeks[0];
  const nextPlan = nextWeek ? plans[nextWeek.weekKey] : undefined;
  const scheduledAudience = audienceForecast.rows.filter((row) => row.status === 'scheduled');
  const scheduledWelcome = scheduledAudience.filter((row) => row.kind === 'welcome').length;
  const scheduledWeekly = scheduledAudience.filter((row) => row.kind === 'weekly').length;
  const heldAudience = audienceForecast.rows.filter((row) => row.status.startsWith('held-')).length;
  const attentionAudience = audienceForecast.rows.filter((row) => row.status === 'attention').length;
  const segments = useMemo(
    () => segmentReaders(profiles as SegmentProfile[], (thursdayData.thursday ?? []) as SegmentProfile[]),
    [profiles, thursdayData.thursday],
  );
  const mondaySegments = SEGMENTS.filter((seg) => seg.day === 'Monday');
  const thursdaySegments = SEGMENTS.filter((seg) => seg.day === 'Thursday');
  const mondayCount = mondaySegments.reduce((n, seg) => n + segments.counts[seg.id], 0);
  const thursdayCount = thursdaySegments.reduce((n, seg) => n + segments.counts[seg.id], 0);
  const bothLists = segments.counts.both + segments.counts['welcome-both'];
  const activeVersions = SEGMENTS.filter((seg) => segments.counts[seg.id] > 0).length;
  const thursdayDate = useMemo(() => {
    const at = new Date();
    at.setDate(at.getDate() + ((4 - at.getDay() + 7) % 7 || 7));
    return calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', weekday: 'short', month: 'short', day: 'numeric' }).format(at);
  }, []);
  const mondayDate = nextWeek?.label.split('–')[0].trim() ?? 'Monday';
  const plannerViews: Array<{ id: PlannerView; label: string; count?: number; unread?: number }> = [
    { id: 'overview', label: 'This week' },
    { id: 'emails', label: 'Every email', count: emailCases?.length || undefined },
    { id: 'readers', label: 'Readers', count: segments.total || undefined },
    { id: 'compose', label: dirty ? 'Opening note · draft' : 'Opening note' },
    { id: 'replies', label: 'Replies', count: replyBadge?.count, unread: replyBadge?.unread },
    { id: 'rules', label: 'How it works' },
  ];

  async function openNextCompose() {
    setPlannerView('compose');
    if (dirty || !nextWeek || selectedWeek === nextWeek.weekKey) return;
    setSelectedWeek(nextWeek.weekKey);
    setTestRequests([]);
    await loadWeek(nextWeek.weekKey);
  }

  function selectPlannerView(view: PlannerView) {
    setPlannerView(view);
    if (view !== 'overview' || dirty || !nextWeek || selectedWeek === nextWeek.weekKey) return;
    setSelectedWeek(nextWeek.weekKey);
    setTestRequests([]);
    void loadWeek(nextWeek.weekKey);
  }

  function openEmail(file: string) {
    setGalleryFile(file);
    setPlannerView('emails');
  }

  const mix = (list: typeof SEGMENTS[number][], total: number) => (
    <div className="ep-send-mix" aria-hidden>
      {list.map((seg) => segments.counts[seg.id] > 0 && (
        <span key={seg.id} className={`tone-${seg.tone}`} style={{ width: `${(segments.counts[seg.id] / Math.max(1, total)) * 100}%` }} />
      ))}
    </div>
  );

  return (
    <div className="ep">
      <nav className="ep-tabs" aria-label="Email planner sections" ref={tabsRef}>
        {plannerViews.map((item) => (
          <button key={item.id} type="button" className="ep-tab" aria-current={plannerView === item.id ? 'page' : undefined} onClick={() => selectPlannerView(item.id)}>
            {item.label}{item.count ? <b data-unread={item.unread ? '' : undefined}>{item.count}</b> : null}
          </button>
        ))}
      </nav>

      {thursdayData.errors?.length?<div role="alert" className="admin-read-warning">{thursdayData.errors.join(' ')}</div>:null}
      {plannerView === 'emails' && <EmailGallery cases={emailCases} selected={galleryFile} onSelect={setGalleryFile} aboveFrame={(file) => (file === 'alert.html' ? <PushNotificationPreview /> : null)} />}

      {plannerView === 'replies' && <DigestReplyInbox />}

      {plannerView === 'readers' && <div className="space-y-4">
        <DigestAudienceForecast profiles={profiles} loading={profilesLoading} error={profilesError} />
        <ThursdayPicksPanel mondayProfiles={profiles} data={thursdayData} />
      </div>}

      {plannerView === 'overview' && (<>
        <section className="ep-hero" aria-labelledby="email-overview-title">
          <p className="ep-kicker">Email planner · {nextWeek?.weekKey}</p>
          <h2 id="email-overview-title">Every reader gets <span>their own</span> email</h2>
          <p className="ep-hero-lead">
            {profilesLoading ? 'Counting readers…' : profilesError ? 'The recipient forecast could not load. Open Readers to see the error before relying on these counts.'
              : `${segments.total} readers across ${activeVersions} versions this week. Each one opens with its own cover, and every Monday leads with a CW pick angle computed from that reader’s own week, so nobody gets the same email twice.`}
          </p>
          <div className="ep-sends">
            <div className="ep-send">
              <div className="ep-send-top"><span className="ep-send-day"><i className="tone-blue" />Monday · {mondayDate}</span><span>09:00 Calgary</span></div>
              <p className="ep-send-n">{profilesLoading ? '…' : mondayCount}<small>emails</small></p>
              {mix(mondaySegments, mondayCount)}
              <p className="ep-send-note">{segments.counts.welcome + segments.counts['welcome-city'] + segments.counts['welcome-both']} welcome letters · {segments.counts.both} combined weeks · {segments.counts['monday-home'] + segments.counts['monday-city']} Monday briefs</p>
            </div>
            <div className="ep-send">
              <div className="ep-send-top"><span className="ep-send-day"><i className="tone-yellow" />Thursday · {thursdayDate}</span><span>08:00 Calgary</span></div>
              <p className="ep-send-n">{thursdayData.thursday === null ? '…' : thursdayCount}<small>emails</small></p>
              {mix(thursdaySegments, thursdayCount)}
              <p className="ep-send-note">{bothLists ? `${bothLists} on both lists get one email on Monday instead${segments.counts['welcome-both'] ? ` (${segments.counts['welcome-both']} of them new, so their welcome covers both)` : ''}.` : 'Readers on both lists get one email on Monday instead.'}</p>
            </div>
          </div>
          <div className="ep-hero-ctas">
            <button type="button" className="ep-btn ep-btn-primary" onClick={() => setPlannerView('emails')}><Eye size={15} /> See every email</button>
            <button type="button" className="ep-btn" onClick={() => void openNextCompose()}><PenLine size={15} /> {dirty ? 'Finish the opening note' : nextPlan ? 'Review the opening note' : 'Add an opening note'}</button>
          </div>
        </section>

        <div className="ep-head">
          <h3>Who gets <span>which</span> email</h3>
          <p>Every subscriber falls into exactly one group, using the same rules as the senders. Tap a group to open the exact email it gets.</p>
        </div>
        <div className="ep-segments">
          {SEGMENTS.map((seg) => {
            const n = segments.counts[seg.id];
            const share = segments.total ? Math.round((n / segments.total) * 100) : 0;
            const people = segments.members[seg.id];
            const open = openGroups.has(seg.id);
            const shown = open ? people : people.slice(0, 4);
            return (
              <article key={seg.id} className="ep-card ep-seg" aria-label={`${seg.label}: ${n} readers`}>
                <div className={`ep-seg-cover tone-${seg.tone}`}><small>{seg.day}</small><strong>{profilesLoading ? '…' : n}</strong></div>
                <div className="ep-seg-body">
                  <h4>{seg.label}</h4>
                  <p>{seg.who}</p>
                  <p style={{ color: '#151515' }}>{seg.tailored}</p>
                  <div className="ep-share" aria-hidden><i style={{ width: `${share}%` }} /></div>
                  {people.length ? (
                    <ul className="ep-seg-people" aria-label={`Readers in ${seg.label}`}>
                      {shown.map((p) => (
                        <li key={p.uid}>
                          <b>{p.displayName?.trim() || p.email?.split('@')[0] || 'Unnamed reader'}</b>
                          <span>{(p.neighborhood || p.inferredNeighborhood || '').trim() || 'No area'}</span>
                        </li>
                      ))}
                      {people.length > 4 && (
                        <li><button type="button" className="ep-seg-more" aria-expanded={open} onClick={() => toggleGroup(seg.id)}>{open ? 'Show fewer' : `+ ${people.length - 4} more`}</button></li>
                      )}
                    </ul>
                  ) : <p className="ep-seg-none">Nobody this week</p>}
                </div>
                <button type="button" className="ep-seg-foot" onClick={() => openEmail(seg.file)}>See their email →<span>{share}% of readers</span></button>
              </article>
            );
          })}
        </div>
        <div className="ep-modifiers">
          <span className="ep-pill"><b>{segments.topicFiltered}</b> Monday readers chose some topics only</span>
          <span className="ep-pill"><b>{segments.noInterests}</b> Thursday readers with no interests get a bit of everything</span>
          <button type="button" className="ep-pill" style={{ cursor: 'pointer', borderColor: segments.blocked ? T.critical : undefined }} onClick={() => setPlannerView('readers')}><b>{segments.blocked}</b> opted in but can’t be mailed yet →</button>
        </div>

        <div className="ep-head">
          <h3>Before <span>Monday</span></h3>
          <p>{nextWeek?.label} · automatic run at 15:00 UTC (09:00 MDT / 08:00 MST)</p>
        </div>
        <section className="ep-card ep-ready" aria-label="Monday readiness">
          <div className="ep-ready-row">
            <span className="ep-ready-icon" style={{ background: profilesError ? '#ffe1de' : '#e7f6ec' }}><Users size={17} /></span>
            <div><h4>{profilesError ? 'Forecast unavailable' : profilesLoading ? 'Checking recipients' : 'Recipients ready'}</h4><p>{profilesLoading ? 'Loading recipient forecast…' : profilesError ? 'Open Readers to review the connection error before relying on these counts.' : `${scheduledAudience.length} scheduled: ${scheduledWelcome} welcome ${scheduledWelcome === 1 ? 'letter' : 'letters'} and ${scheduledWeekly} weekly ${scheduledWeekly === 1 ? 'email' : 'emails'}. ${heldAudience + attentionAudience} held.`}</p></div>
            <button type="button" className="ep-btn" onClick={() => setPlannerView('readers')}>Readers</button>
          </div>
          <div className="ep-ready-row">
            <span className="ep-ready-icon" style={{ background: dirty ? '#fff4d6' : nextPlan ? '#e7f6ec' : '#fff' }}><PenLine size={17} /></span>
            <div>{dirty ? <><h4>Opening note waiting for approval</h4><p>Your draft is saved on this device. The last approved email stays unchanged until you publish.</p></> : nextPlan ? <><h4>Opening note approved</h4><p>“{nextPlan.headline || CONTRIBUTION_STYLE_COPY[nextPlan.style]?.label || 'Editorial note'}” · revision {nextPlan.revision ?? 1} · {CONTRIBUTION_AUDIENCE_COPY[nextPlan.audience ?? 'everyone'].label.toLowerCase()}</p></> : <><h4>No opening note</h4><p>Optional. Every reader still gets their own email; a note adds context above the greeting.</p></>}</div>
            <button type="button" className="ep-btn" onClick={() => void openNextCompose()}>{dirty ? 'Finish' : nextPlan ? 'Review' : 'Add one'}</button>
          </div>
          <div className="ep-ready-row">
            <span className="ep-ready-icon" style={{ background: !PROOF_SERVICE_ENABLED ? '#ffe1de' : '#fff' }}><ShieldCheck size={17} /></span>
            <div>{!PROOF_SERVICE_ENABLED ? <><h4 style={{ color: T.critical }}>Admin proof service is not enabled</h4><p>Deploy the proof function, set the repository variable DIGEST_PROOF_ENABLED, and rebuild the site. This screen cannot determine the Firebase billing plan.</p></> : nextPlan && selectedWeek === nextWeek?.weekKey ? <DeliveryStatus request={latestTest} /> : <><h4>Admin proof</h4><p>{nextPlan ? 'Proof history is attached to the approved edition.' : 'Proofs are sent only when an opening note is published, updated or removed.'}</p></>}</div>
            {!PROOF_SERVICE_ENABLED ? <a className="ep-btn" href="https://github.com/Aldo140/Calgary-Watch-/actions/workflows/deploy-firebase-backend.yml" target="_blank" rel="noreferrer">Backend setup</a> : nextPlan && selectedWeek === nextWeek?.weekKey ? <button type="button" className="ep-btn" onClick={() => void resendTest()} disabled={dirty || hasRemoteChange || saveState === 'saving'}>{saveState === 'saving' ? <Loader2 size={13} className="motion-safe:animate-spin" /> : <Send size={13} />} Send test</button> : <span />}
          </div>
          {message && <div className="ep-ready-row"><span /><p role="status" className="text-xs" style={{ color: toneColor[messageTone] }}>{message}</p><span /></div>}
        </section>
      </>)}

      {plannerView === 'compose' && <div className="ep-head">
        <h3>An <span>opening note</span>, when it matters</h3>
        <p>Optional. Most weeks every reader’s own email says enough. Add a note for news, a change or a story, and it sits above the greeting for the readers you choose.</p>
      </div>}

      {plannerView === 'compose' && <section className="rounded-xl border bg-white px-4 py-3" style={{ borderColor: T.line }} aria-label="Selected email edition">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: `${T.signal}12`, color: T.signal }}>
              <CalendarDays size={18} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold" style={{ color: T.ink }}>{selected?.label}</p>
                {loadedPlan ? <Chip tone="ok"><Check size={11} /> Approved</Chip> : <Chip>Optional draft</Chip>}
                {dirty && <Chip tone="attention">Unsaved draft</Chip>}
              </div>
              <p className="mt-0.5 text-xs" style={{ color: T.muted }}>
                {loadedPlan
                  ? `Revision ${loadedRevision} · edited by ${loadedPlan.authorName || loadedPlan.authorEmail || 'an admin'} · ${formatTime(loadedPlan.updatedAt)}`
                  : 'No optional opening note. The regular personalized digest will still send.'}
              </p>
            </div>
          </div>
          <div className="w-full lg:w-[19rem]">
            <label className="sr-only" htmlFor="planner-week">Choose email week</label>
            <select id="planner-week" className={inputClass} style={inputStyle} value={selectedWeek} onChange={(event) => void changeWeek(event.target.value)}>
              {weeks.map((week, index) => (
                <option key={week.weekKey} value={week.weekKey}>
                  {plans[week.weekKey] ? 'Approved · ' : ''}{index === 0 ? 'Next · ' : ''}{week.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <details className="mt-3 border-t pt-3" style={{ borderColor: T.line }}>
          <summary className="cursor-pointer text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2" style={{ color: T.signal, outlineColor: T.signal }}>View the 8-week editorial calendar</summary>
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" aria-label="Eight-week editorial calendar">
            {weeks.map((week, index) => {
              const active = week.weekKey === selectedWeek;
              const scheduled = !!plans[week.weekKey];
              return <button key={week.weekKey} type="button" onClick={() => void changeWeek(week.weekKey)} aria-pressed={active} className="min-w-[7.25rem] rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2" style={{ background: active ? `${T.signal}10` : T.card, border: `1px solid ${active ? T.signal : T.line}`, outlineColor: T.signal }}>
                <span className="flex items-center justify-between gap-2 text-[0.65rem] font-bold" style={{ color: active ? T.signal : T.ink }}><span>{index === 0 ? 'Next Monday' : week.weekKey}</span><StatusDot tone={scheduled ? 'ok' : 'neutral'} /></span>
                <span className="mt-1 block text-[0.68rem]" style={{ color: T.muted }}>{week.label.split('–')[0].trim()}</span>
                <span className="mt-0.5 block text-[0.62rem]" style={{ color: scheduled ? T.ok : T.muted }}>{scheduled ? 'Opening approved' : 'Standard brief'}</span>
              </button>;
            })}
          </div>
        </details>
      </section>}

      {plannerView === 'rules' && <section className="overflow-hidden rounded-xl border bg-white" style={{ borderColor: T.line }} aria-labelledby="template-routing-title">
        <div className="border-b px-4 py-3" style={{ borderColor: T.line }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="template-routing-title" className="text-sm font-bold" style={{ color: T.ink }}>Template routing</h2>
            <span className="inline-flex items-center gap-1 text-[0.68rem] font-semibold" style={{ color: T.muted }}><HelpCircle size={13} /> Hover, focus or tap a format</span>
          </div>
          <p className="mt-0.5 text-xs" style={{ color: T.muted }}>Each format has one job. Weekly edits never alter the subscriber welcome letter.</p>
        </div>
        <div className="divide-y md:grid md:grid-cols-3 md:divide-x md:divide-y-0" style={{ borderColor: T.line }} role="list" aria-label="Email templates">
          {DIGEST_TEMPLATE_PURPOSES.map((template) => {
            const Icon = TEMPLATE_ICONS[template.id];
            const editing = template.id === 'weekly';
            const active = template.id === activeTemplateId;
            return (
              <button
                key={template.id}
                type="button"
                role="listitem"
                aria-pressed={active}
                aria-controls="template-routing-details"
                onMouseEnter={() => setActiveTemplateId(template.id)}
                onFocus={() => setActiveTemplateId(template.id)}
                onClick={() => setActiveTemplateId(template.id)}
                className="flex w-full gap-3 p-4 text-left transition-colors duration-150 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                style={{ background: active ? `${T.signal}0A` : T.card, outlineColor: T.signal }}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: active ? `${T.signal}16` : T.surface, color: active ? T.signal : T.muted }}>
                  <Icon size={15} />
                </span>
                <div className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-xs font-bold" style={{ color: T.ink }}>
                    {template.label}{editing && <Chip tone="signal">Editing</Chip>}
                  </span>
                  <span className="mt-0.5 block text-[0.68rem] font-semibold" style={{ color: active ? T.signal : T.muted }}>{template.timing}</span>
                  <span className="mt-1 block text-[0.7rem] leading-snug" style={{ color: T.muted }}>{template.purpose}</span>
                </div>
              </button>
            );
          })}
        </div>
        <div id="template-routing-details" className="border-t px-4 py-4" style={{ borderColor: T.line, background: `${T.signal}05` }} aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold" style={{ color: T.ink }}>{activeTemplate.label}: exact delivery rules</p>
            <Chip tone={activeTemplate.id === 'admin-proof' ? 'attention' : activeTemplate.id === 'weekly' ? 'signal' : 'neutral'}>{activeTemplate.timing}</Chip>
          </div>
          <dl className="mt-3 grid gap-3 md:grid-cols-2">
            {[
              ['When it runs', activeTemplate.schedule],
              ['How it is chosen', activeTemplate.trigger],
              ['Who receives it now', activeTemplate.recipients],
              ['Safety and repeat rules', activeTemplate.protection],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border p-3" style={{ borderColor: T.line, background: T.card }}>
                <dt className="text-[0.66rem] font-bold uppercase tracking-[0.08em]" style={{ color: T.signal }}>{label}</dt>
                <dd className="mt-1 text-[0.72rem] leading-relaxed" style={{ color: T.muted }}>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t pt-3" style={{ borderColor: T.line }}>
            <p className="max-w-2xl text-[0.72rem] leading-relaxed" style={{ color: T.muted }}>Every version of this email, rendered from the production template with sample readers, is in Every email.</p>
            <AdminButton variant="outline" size="sm" onClick={() => openEmail(activeTemplate.id === 'welcome' ? 'welcome.html' : 'digest.html')}><Eye size={14} /> Open {activeTemplate.id === 'welcome' ? 'the welcome letters' : 'the Monday emails'}</AdminButton>
          </div>
        </div>
      </section>}

      {plannerView === 'compose' && hasRemoteChange && (
        <div className="flex items-start justify-between gap-4 rounded-xl border p-4" style={{ background: `${T.critical}0A`, borderColor: `${T.critical}55` }} role="alert">
          <div className="flex min-w-0 gap-3">
            <AlertTriangle className="mt-0.5 shrink-0" size={18} style={{ color: T.critical }} />
            <div>
              <p className="text-sm font-bold" style={{ color: T.ink }}>A newer version was saved</p>
              <p className="mt-0.5 max-w-2xl text-xs leading-relaxed" style={{ color: T.muted }}>Your draft has not been overwritten. Load the saved version before scheduling, then reapply anything you still need.</p>
            </div>
          </div>
          <AdminButton variant="outline" tone="critical" size="sm" onClick={() => void reloadRemote()}><RefreshCw size={13} /> Load latest</AdminButton>
        </div>
      )}

      {plannerView === 'compose' && <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.08fr)_minmax(350px,0.92fr)] [&>*]:min-w-0">
        <Panel title="Weekly opening note" subtitle="Optional. It appears only in the recurring weekly brief, before the automated neighbourhood briefing." action={saveState === 'loading'
          ? <Chip tone="attention"><Loader2 size={11} className="motion-safe:animate-spin" /> Loading</Chip>
          : reusablePlan ? <AdminButton variant="ghost" size="sm" onClick={copyAnotherEdition} disabled={saveState === 'saving'}><Copy size={13} /> Reuse edition</AdminButton> : undefined}>
          <form className="space-y-5" onSubmit={submit}>
            <fieldset>
              <legend className="text-xs font-semibold" style={{ color: T.ink }}>Editorial format</legend>
              <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg p-1" style={{ background: T.surface }}>
                {DIGEST_CONTRIBUTION_STYLES.map((option) => {
                  const active = option === style;
                  const copy = CONTRIBUTION_STYLE_COPY[option];
                  return (
                    <button key={option} type="button" aria-pressed={active} onClick={() => setStyle(option)} disabled={saveState === 'loading' || saveState === 'saving'} className="min-h-9 rounded-md px-2 text-center text-[0.7rem] font-bold transition-colors duration-150 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2" style={{ background: active ? T.card : 'transparent', color: active ? T.signal : T.muted, boxShadow: active ? `0 1px 3px ${T.rail}14` : 'none', outlineColor: T.signal }}>
                      {copy.label}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <p className="text-[0.7rem] leading-snug" style={{ color: T.muted }}>{CONTRIBUTION_STYLE_COPY[style].description}</p>
                <AdminButton variant="ghost" size="sm" onClick={applyOutline} disabled={saveState === 'loading' || saveState === 'saving'}><Sparkles size={13} /> Use outline</AdminButton>
              </div>
            </fieldset>

            <Field label="Headline (optional)">
              <input className={inputClass} style={inputStyle} maxLength={100} value={headline} disabled={saveState === 'loading' || saveState === 'saving'} onChange={(event) => setHeadline(event.target.value)} placeholder="What should readers take away?" />
              <p className="mt-1.5 text-[0.7rem]" style={{ color: T.muted }}>This labels the opening note. Subscriber subject lines remain personalized to their area.</p>
            </Field>

            <Field label="Inbox preview text (optional)">
              <input className={inputClass} style={inputStyle} maxLength={140} value={preheader} disabled={saveState === 'loading' || saveState === 'saving'} onChange={(event) => setPreheader(event.target.value)} placeholder="A short reason to open this week’s brief" />
              <div className="mt-1.5 flex justify-between gap-3 text-[0.7rem]" style={{ color: T.muted }}><span>Appears beside the subject in many inboxes. The automatic area summary is the fallback.</span><span className="shrink-0 tabular-nums" style={{ fontFamily: mono }}>{preheader.length}/140</span></div>
            </Field>

            <fieldset>
              <legend className="text-xs font-semibold" style={{ color: T.ink }}>Recipient audience</legend>
              <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg p-1" style={{ background: T.surface }}>
                {DIGEST_CONTRIBUTION_AUDIENCES.map((option) => {
                  const active = audience === option;
                  const copy = CONTRIBUTION_AUDIENCE_COPY[option];
                  const Icon = AUDIENCE_ICONS[option];
                  return <button key={option} type="button" aria-pressed={active} onClick={() => setAudience(option)} disabled={saveState === 'loading' || saveState === 'saving'} className="flex min-h-9 items-center justify-center gap-1.5 rounded-md px-2 text-[0.7rem] font-bold transition-colors duration-150 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2" style={{ background: active ? T.card : 'transparent', color: active ? T.signal : T.muted, boxShadow: active ? `0 1px 3px ${T.rail}14` : 'none', outlineColor: T.signal }}>
                    <Icon size={12} />{copy.label}
                  </button>;
                })}
              </div>
              <p className="mt-2 text-[0.7rem] leading-snug" style={{ color: T.muted }}>{CONTRIBUTION_AUDIENCE_COPY[audience].description} This affects only the optional opening; the normal brief still goes to every eligible subscriber.</p>
            </fieldset>

            <Field label="Your contribution">
              <div className="mb-2 flex flex-wrap gap-1 rounded-lg p-1" style={{ background: T.surface }} role="toolbar" aria-label="Email formatting">
                <AdminButton variant="ghost" size="sm" onClick={() => insertFormatting('**', '**', 'important text')}><Bold size={13} /> Bold</AdminButton>
                <AdminButton variant="ghost" size="sm" onClick={() => insertFormatting('## ', '', 'Section heading')}><Heading3 size={13} /> Heading</AdminButton>
                <AdminButton variant="ghost" size="sm" onClick={() => insertFormatting('- ', '', 'List item')}><List size={13} /> List</AdminButton>
                <AdminButton variant="ghost" size="sm" onClick={() => insertFormatting('> ', '', 'Quoted text')}><Quote size={13} /> Quote</AdminButton>
                <AdminButton variant="ghost" size="sm" onClick={insertLink}><Link2 size={13} /> Link</AdminButton>
              </div>
              <textarea ref={bodyRef} className="w-full min-h-60 resize-y rounded-xl border px-3.5 py-3 text-sm leading-relaxed outline-none transition-colors duration-200 focus:border-slate-500 disabled:opacity-60" style={inputStyle} maxLength={MAX_BODY} value={body} disabled={saveState === 'loading' || saveState === 'saving'} onChange={(event) => setBody(event.target.value)} placeholder="Write the note readers should see before their weekly briefing…" aria-describedby="planner-count planner-guidance planner-validation" />
              <div className="mt-1.5 flex items-start justify-between gap-3 text-[0.7rem]" style={{ color: T.muted }}>
                <span id="planner-guidance">Formatting is converted to email-safe HTML and a readable plain-text fallback.</span>
                <span id="planner-count" className="shrink-0 tabular-nums" style={{ fontFamily: mono, color: body.length > MAX_BODY * 0.9 ? T.attention : T.muted }}>{body.length}/{MAX_BODY}</span>
              </div>
              <p id="planner-validation" className="mt-1 min-h-4 text-[0.7rem]" style={{ color: bodyLength > 0 && bodyLength < MIN_BODY ? T.attention : T.muted }}>
                {bodyLength > 0 && bodyLength < MIN_BODY ? `${MIN_BODY - bodyLength} more characters needed.` : `${wordCount} words · about ${readingSeconds} seconds to read`}
              </p>
            </Field>

            <details className="rounded-xl border" style={{ borderColor: T.line }} open={!!(byline || ctaLabel || ctaUrl)}>
              <summary className="cursor-pointer px-4 py-3 text-xs font-bold" style={{ color: T.ink }}>Attribution & call to action <span className="font-normal" style={{ color: T.muted }}>· optional</span></summary>
              <div className="space-y-4 border-t px-4 py-4" style={{ borderColor: T.line }}>
                <Field label="Attribution line">
                  <input className={inputClass} style={inputStyle} maxLength={80} value={byline} disabled={saveState === 'loading' || saveState === 'saving'} onChange={(event) => setByline(event.target.value)} placeholder="By Jane, Calgary Watch editor" />
                  <p className="mt-1.5 text-[0.7rem]" style={{ color: T.muted }}>For personal stories, this replaces the standard team sign-off.</p>
                </Field>
                <div className="grid gap-3 sm:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
                  <Field label="Button label">
                    <input className={inputClass} style={inputStyle} maxLength={50} value={ctaLabel} disabled={saveState === 'loading' || saveState === 'saving'} onChange={(event) => setCtaLabel(event.target.value)} placeholder="Read the update" />
                  </Field>
                  <Field label="Button destination">
                    <input className={inputClass} style={inputStyle} inputMode="url" maxLength={500} value={ctaUrl} disabled={saveState === 'loading' || saveState === 'saving'} onChange={(event) => setCtaUrl(event.target.value)} placeholder="https://calgarywatch.ca/…" aria-invalid={hasCta && !validCta} />
                  </Field>
                </div>
                {hasCta && !validCta && <p className="text-[0.7rem]" style={{ color: T.critical }}>Add both a button label and a secure https:// destination.</p>}
              </div>
            </details>

            <div className="flex items-start gap-3 rounded-lg px-3 py-2.5" style={{ background: preflightIssues.length ? `${T.attention}0D` : `${T.ok}0D` }} aria-label="Publishing readiness">
              {preflightIssues.length ? <AlertTriangle className="mt-0.5 shrink-0" size={15} style={{ color: T.attention }} /> : <Check className="mt-0.5 shrink-0" size={15} style={{ color: T.ok }} />}
              <div>
                <p className="text-xs font-bold" style={{ color: T.ink }}>{preflightIssues.length ? 'Before publishing' : 'Ready to publish'}</p>
                <p className="mt-0.5 text-[0.7rem] leading-relaxed" style={{ color: T.muted }}>{preflightIssues.length ? preflightIssues.join(' · ') : `${CONTRIBUTION_AUDIENCE_COPY[audience].label} will see this optional opening. Publishing also sends a proof to every admin.`}</p>
              </div>
            </div>

            <div className="border-t pt-4" style={{ borderColor: T.line }}>
              <div className="flex flex-wrap items-center gap-2">
                <AdminButton type="submit" tone="signal" disabled={!canSubmit}>{saveState === 'saving' ? <><Loader2 size={14} className="motion-safe:animate-spin" /> Working…</> : <><Send size={14} /> Approve & send test</>}</AdminButton>
                {loadedPlan && <AdminButton variant="outline" size="sm" onClick={() => void resendTest()} disabled={!PROOF_SERVICE_ENABLED || dirty || hasRemoteChange || saveState === 'saving'} title={!PROOF_SERVICE_ENABLED ? 'Deploy the proof function and enable DIGEST_PROOF_ENABLED before rebuilding' : undefined}><RefreshCw size={13} /> Send test again</AdminButton>}
                {loadedPlan && <AdminButton variant="ghost" tone="critical" size="sm" onClick={() => void unschedule()} disabled={dirty || hasRemoteChange || saveState === 'saving'}><Trash2 size={13} /> Remove note</AdminButton>}
              </div>
              <div className="mt-3 flex min-h-8 items-center gap-2">
                {message && <p role="status" className="text-xs leading-snug" style={{ color: toneColor[messageTone] }}>{message}</p>}
                {!message && dirty && <p className="text-xs" style={{ color: T.muted }}>Per-admin draft saved on this device for 30 days.</p>}
              </div>
            </div>
          </form>
        </Panel>

        <div className="space-y-4 xl:sticky xl:top-24">
          <Panel title="Inbox preview" subtitle="A close representation of the opening subscribers will receive." action={<MailCheck size={16} style={{ color: T.signal }} />} padded={false}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2" style={{ borderColor: T.line, background: T.surface }}>
              <div className="flex gap-1" aria-label="Preview content mode">
                <AdminButton size="sm" variant={previewMode === 'visual' ? 'outline' : 'ghost'} tone={previewMode === 'visual' ? 'signal' : 'neutral'} onClick={() => setPreviewMode('visual')}><MailCheck size={13} /> Designed</AdminButton>
                <AdminButton size="sm" variant={previewMode === 'text' ? 'outline' : 'ghost'} tone={previewMode === 'text' ? 'signal' : 'neutral'} onClick={() => setPreviewMode('text')}><FileText size={13} /> Plain text</AdminButton>
              </div>
              {previewMode === 'visual' && <div className="flex gap-1" aria-label="Preview width">
                <AdminButton size="sm" variant={previewWidth === 'desktop' ? 'outline' : 'ghost'} tone={previewWidth === 'desktop' ? 'signal' : 'neutral'} onClick={() => setPreviewWidth('desktop')} title="Desktop width"><Monitor size={13} /></AdminButton>
                <AdminButton size="sm" variant={previewWidth === 'mobile' ? 'outline' : 'ghost'} tone={previewWidth === 'mobile' ? 'signal' : 'neutral'} onClick={() => setPreviewWidth('mobile')} title="Mobile width"><Smartphone size={13} /></AdminButton>
              </div>}
            </div>
            <div className="flex items-center justify-between gap-3 border-b px-3 py-2" style={{ borderColor: T.line, background: '#fff' }}>
              <span className="text-[0.68rem] font-semibold" style={{ color: T.muted }}>Reader scenario</span>
              <div className="flex gap-1">
                <AdminButton size="sm" variant={previewScope === 'local' ? 'outline' : 'ghost'} tone={previewScope === 'local' ? 'signal' : 'neutral'} onClick={() => setPreviewScope('local')}><MapPin size={13} /> Local results</AdminButton>
                <AdminButton size="sm" variant={previewScope === 'citywide' ? 'outline' : 'ghost'} tone={previewScope === 'citywide' ? 'signal' : 'neutral'} onClick={() => setPreviewScope('citywide')}><Newspaper size={13} /> City-wide</AdminButton>
              </div>
            </div>
            <div className="border-b px-4 py-3" style={{ borderColor: T.line, background: '#fff' }} aria-label="Inbox row preview">
              <div className="flex min-w-0 gap-3 text-xs"><span className="shrink-0 font-bold" style={{ color: T.ink }}>Calgary Watch</span><p className="min-w-0 truncate" style={{ color: T.muted }}><strong style={{ color: T.ink }}>Your personalized weekly subject</strong> — {preheader.trim() || 'Automatic neighbourhood summary'}</p></div>
            </div>
            {previewMode === 'text' ? (
              <pre className="max-h-[36rem] overflow-auto whitespace-pre-wrap p-5 text-xs leading-relaxed" style={{ background: '#06162F', color: '#C9D6E4', fontFamily: mono }}>{previewShowsOpening ? plainTextPreview : `OPENING NOTE NOT SHOWN\n\nThis ${previewScope} reader is outside the selected audience. Their normal personalized weekly brief continues unchanged.`}</pre>
            ) : <div className="overflow-x-auto p-3 sm:p-5" style={{ background: '#06162F' }}>
              <div className={`mx-auto transition-[max-width] duration-200 ${previewWidth === 'mobile' ? 'max-w-[20rem]' : 'max-w-[34rem]'}`} style={{ color: '#C9D6E4' }}>
                <div className="flex items-center justify-between border-b-2 pb-3" style={{ borderColor: '#FFDF4F' }}>
                  <div className="flex items-center gap-2.5">
                    <img src="/images/email/logo.png" width="40" height="40" alt="" className="h-10 w-10 object-contain" />
                    <div><p className="text-[0.68rem] font-bold tracking-[0.16em]" style={{ color: '#F2EFE8' }}>CALGARY WATCH</p><p className="mt-1 text-[0.65rem]" style={{ color: '#9DB2C9' }}>{selected?.label}</p></div>
                  </div>
                  <span className="text-[0.65rem]" style={{ color: '#9DB2C9' }}>{selected?.weekKey}</span>
                </div>
                <div className="py-5">
                  <div className="mb-5 flex items-end justify-between gap-3 rounded-xl p-4" style={{ background: previewScope === 'local' ? '#1554D1' : '#15305A', color: '#fff' }}>
                    <div><p className="text-[0.6rem] font-bold uppercase tracking-[0.14em]" style={{ color: '#FFDF4F', fontFamily: mono }}>Monday brief · {previewScope === 'local' ? 'their area' : 'Calgary'}</p><p className="mt-2 text-lg font-extrabold leading-tight" style={{ fontFamily: display }}>{previewScope === 'local' ? 'Their area’s week' : 'Calgary’s week'}</p></div>
                    <p className="text-4xl font-extrabold leading-none" style={{ fontFamily: display }}>#</p>
                  </div>
                  {previewShowsOpening
                    ? <OpeningPreview style={style} headline={headline} body={body} weekKey={selected?.weekKey ?? ''} byline={byline} ctaLabel={validCta ? ctaLabel : ''} />
                    : <div className="rounded-md border px-4 py-3 text-[0.72rem] leading-relaxed" style={{ borderColor: '#2E5287', color: '#9DB2C9' }}>This reader is outside the selected opening-note audience. Their standard weekly brief begins here.</div>}
                  <div className={previewShowsOpening ? 'pt-6' : 'pt-4'}>
                    <p className="text-xl font-bold" style={{ fontFamily: display, color: '#F2EFE8' }}>Morning, neighbour.</p>
                    <p className="mt-2 text-[0.78rem] leading-relaxed" style={{ color: '#9DB2C9' }}>Their own day-by-day strip, CW pick angle and report list continue below, built for each reader on Monday.</p>
                  </div>
                </div>
              </div>
            </div>}
          </Panel>

          <Panel title="Admin proof delivery" subtitle="A private branded proof follows every publish, retest and removal." action={<History size={15} style={{ color: T.muted }} />}>
            <DeliveryStatus request={latestTest} />
            {latestTest?.error && <p className="mt-2 rounded-lg px-3 py-2 text-[0.7rem] leading-relaxed" style={{ background: `${T.critical}0A`, color: T.critical }}>{latestTest.error}</p>}
            {testRequests.length > 1 && (
              <details className="mt-3 border-t pt-3" style={{ borderColor: T.line }}>
                <summary className="cursor-pointer text-xs font-semibold" style={{ color: T.signal }}>Earlier activity ({testRequests.length - 1})</summary>
                <div className="mt-3 space-y-3">{testRequests.slice(1, 4).map((request) => <DeliveryStatus key={request.id} request={request} />)}</div>
              </details>
            )}
          </Panel>
        </div>
      </div>}
    </div>
  );
}
