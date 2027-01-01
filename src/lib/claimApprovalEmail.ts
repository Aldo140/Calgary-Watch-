/**
 * The email a claimant gets when an admin approves their listing claim. Sent
 * by scripts/claims/send-approval-emails.ts, which runs hourly from
 * .github/workflows/discovery-actions.yml.
 *
 * Every line describes something that is already built:
 *  - the Verified mark shows on the listing as soon as the claim is approved
 *    (ClaimCta reads verified_listings at runtime);
 *  - the account is a business account (src/lib/businessAccount.ts) and the
 *    dashboard at /plans shows the listing with "Manage listing";
 *  - the ranking weight (src/lib/verified.ts) is mentioned only while
 *    VERIFICATION_PRIORITY_ENABLED, and starts with the next site build.
 * No guarantee wording, ever (docs/verified-listings.md).
 *
 * Pure, so the copy is tested without Firestore or Resend. The email is a
 * NoticeSpec (plain data, type-only import: this module is also in the web
 * bundle); scripts/digest/paper/notices.ts renders it in the notice register
 * with the claim-approved cover and the approval seal as cid attachments.
 */

import { subjectLine } from './emailSubject';
import { VERIFICATION_PRIORITY_ENABLED } from './verified';
import { calgaryDateTimeFormat } from './calgaryTz';
import type { NoticeSpec } from '../../scripts/digest/paper/notices';

export const SITE = 'https://calgarywatch.ca';

/**
 * Claims approved before automatic approval emails existed never get one;
 * those organizations were already told by hand.
 */
export const APPROVAL_EMAILS_SINCE = Date.parse('2026-10-14T01:30:00Z');

export type ApprovalEmailStatus = 'sending' | 'sent' | 'failed' | 'skipped';

export interface ApprovalEmailClaim {
  entityId: string;
  entityTitle: string;
  entityPath: string;
  name: string;
  workEmail: string;
  accountEmail: string;
  status: string;
  reviewedAt?: number | null;
  approvalEmailStatus?: ApprovalEmailStatus;
}


/** True when this approved claim still needs its approval email. */
export function needsApprovalEmail(c: ApprovalEmailClaim, since = APPROVAL_EMAILS_SINCE): boolean {
  return c.status === 'approved' && !c.approvalEmailStatus && typeof c.reviewedAt === 'number' && c.reviewedAt >= since;
}

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

/** The signed-in account's address first, then the work email if it's a different one. */
export function approvalRecipients(c: Pick<ApprovalEmailClaim, 'accountEmail' | 'workEmail'>): string[] {
  const out: string[] = [];
  for (const raw of [c.accountEmail, c.workEmail]) {
    const e = (raw ?? '').trim();
    if (EMAIL.test(e) && !out.some((x) => x.toLowerCase() === e.toLowerCase())) out.push(e);
  }
  return out;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0]?.replace(/[^\p{L}\p{M}'’-]/gu, '') || '';
/** "Dana M." from "Dana Morales": the key/value panel never prints a full surname. */
const shortName = (name: string) => {
  const parts = name.trim().split(/\s+/).map((x) => x.replace(/[^\p{L}\p{M}'’-]/gu, '')).filter(Boolean);
  if (!parts.length) return '';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
};

// ---------------------------------------------------------------------------
// Calgary dates for the lifecycle notices (shared by vendorAccount, featureLeads,
// cwPicks and adsWebinar). Calgary is UTC-6 all year (calgaryTz.ts).

const dayFmt = () => calgaryDateTimeFormat('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
const timeFmt = () => calgaryDateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

/** "Friday, January 1" in Calgary. */
export function noticeDate(ms: number): string {
  return dayFmt().format(ms);
}
/** "10:42 am" in Calgary. */
export function noticeTime(ms: number): string {
  return timeFmt().format(ms).replace(/\s*AM$/i, ' am').replace(/\s*PM$/i, ' pm').replace(/\u202f/g, ' ');
}
/** "Friday, January 1 · 10:42 am": the filed line on a notice. */
export const noticeStamp = (ms: number): string => `${noticeDate(ms)} · ${noticeTime(ms)}`;

// ---------------------------------------------------------------------------
// The email

/** What the published listing shows today, from src/generated/discovery-index.json. */
export interface ApprovalListing {
  /** Shown above the name in the preview, e.g. the neighbourhood. */
  kicker?: string;
  /** Public fields that are empty today; each becomes an Add pill for the owner. */
  missing: Array<'hours' | 'phone' | 'website' | 'photos'>;
}

/** Owner stats; each shows only at 5 or more (no reach estimates, ever). */
export interface ApprovalStats { views?: number; searches?: { count: number; term: string } }

export interface ApprovalEmail { to: string[]; subject: string; spec: NoticeSpec }

const COUNT = ['No', 'One', 'Two', 'Three', 'Four'];

/** The empty public fields of an index entity (the preview's owner-only strip). */
export function missingListingFields(e: { hours?: unknown; phone?: unknown; website?: unknown; images?: unknown[]; image?: unknown } | undefined | null): ApprovalListing['missing'] {
  if (!e) return [];
  const out: ApprovalListing['missing'] = [];
  const empty = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as object).length);
  if (empty(e.hours)) out.push('hours');
  if (empty(e.phone)) out.push('phone');
  if (empty(e.website)) out.push('website');
  if (empty(e.images) && empty(e.image)) out.push('photos');
  return out;
}

export function approvalEmail(
  c: Pick<ApprovalEmailClaim, 'entityId' | 'entityTitle' | 'entityPath' | 'name' | 'accountEmail' | 'workEmail'> & { reviewedAt?: number | null },
  opts: { priorityEnabled?: boolean; listing?: ApprovalListing | null; stats?: ApprovalStats; replyTo?: string; now?: number } = {},
): ApprovalEmail {
  const title = c.entityTitle.trim() || 'your listing';
  const listingUrl = `${SITE}${c.entityPath.startsWith('/') ? c.entityPath : `/${c.entityPath}`}`;
  const claimUrl = `${SITE}/claim/${encodeURIComponent(c.entityId)}`;
  const plansUrl = `${SITE}/plans`;
  const priority = opts.priorityEnabled ?? VERIFICATION_PRIORITY_ENABLED;
  const hi = firstName(c.name);
  const who = shortName(c.name);
  const to = approvalRecipients(c);
  const reply = opts.replyTo ?? 'aldo@calgarywatch.ca';
  const now = opts.now ?? Date.now();

  const missing = opts.listing?.missing ?? [];
  const rows = missing.filter((m) => m !== 'photos');
  const pill: Record<ApprovalListing['missing'][number], { label: string; href: string }> = {
    hours: { label: 'Add hours', href: claimUrl },
    phone: { label: 'Add phone', href: claimUrl },
    website: { label: 'Add website', href: claimUrl },
    photos: { label: 'Send photos', href: `mailto:${reply}?subject=${encodeURIComponent(`Photos for ${title}`)}` },
  };
  const emptyNote = rows.length
    ? `${COUNT[rows.length] ?? rows.length} ${rows.length === 1 ? 'row is' : 'rows are'} empty, so neighbours don’t see ${rows.length === 1 ? 'it' : 'them'} yet.`
    : 'No photos yet. We add them for you.';

  const searches = opts.stats?.searches;
  const spec: NoticeSpec = {
    kind: 'claim',
    subject: subjectLine(`${title} is now verified on CalgaryWatch`),
    preheader: 'The Verified mark is on your page, and your account is now a business account.',
    desk: 'For businesses',
    date: noticeDate(now),
    status: 'approved',
    stamp: typeof c.reviewedAt === 'number' ? noticeStamp(c.reviewedAt) : undefined,
    aside: 'seal-approved',
    title: `${title} is now verified on CalgaryWatch.`,
    body: [`Great news${hi ? `, ${hi}` : ''}. We checked your claim by hand and approved it. The Verified mark is already on your page, and your account is now a business account.`],
    pairs: [
      ['Listing', title],
      ...(who ? [['Claimed by', who] as [string, string]] : []),
      ['Shows as', 'Verified · Confirmed by the organization'],
      ['Account', 'Business account'],
      ...(priority ? [['In results', 'A modest nudge, from the next site update'] as [string, string]] : []),
    ],
    smallPrint: priority
      ? ['Verified listings are given more weight when we surface relevant listings and recommendations across CalgaryWatch. It’s a modest nudge that starts with the next site update, usually within a day, not a fixed spot.']
      : undefined,
    after: [
      { type: 'heading', text: 'How neighbours see it now', meta: 'Your page on calgarywatch.ca, as neighbours see it today.' },
      {
        type: 'preview', url: listingUrl, kicker: opts.listing?.kicker, title,
        badge: { strong: 'Verified', rest: 'Confirmed by the organization' },
        empty: missing.map((m) => ({ ...pill[m], ariaLabel: `${pill[m].label} to ${title}` })),
        emptyNote,
      },
      { type: 'small', lines: ['Your changes go live the moment you publish, with no waiting for approval. We add photos for you.', [{ a: 'Your dashboard', href: plansUrl }, ' keeps your page and events in one place.']] },
      {
        type: 'stats', label: 'Your page, last 30 days', note: 'Counted from visits to your page. A number only shows once it reaches 5.',
        items: [
          ...(opts.stats?.views !== undefined ? [{ figure: opts.stats.views, label: 'people opened your page' }] : []),
          ...(searches ? [{ figure: searches.count, label: `found it searching “${searches.term}”` }] : []),
        ],
      },
      { type: 'heading', text: 'Three things to do first' },
      {
        type: 'steps', steps: [
          { title: 'Add your hours, phone and links', body: 'It takes about five minutes. You see a preview first, and it goes live as soon as you publish.' },
          { title: 'Send us your photos', body: 'Reply to this email with a few. We add them to your page for you.' },
          { title: 'Add an offer or an event', body: 'It shows on your page. You can publish once a week; need a change sooner? Reply and we’ll do it.' },
        ],
      },
      { type: 'cta', cta: { label: 'Finish your page', href: claimUrl, ariaLabel: `Finish your page for ${title}` } },
    ],
    footer: {
      why: `This is a service email about your claim for ${title.replace(/\.$/, '')}. You get it whether or not you're on any of our lists.`,
      links: 'service',
      recipient: to[0],
    },
  };
  return { to, subject: spec.subject, spec };
}
