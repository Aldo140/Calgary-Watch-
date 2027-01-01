/**
 * Free ads webinar emails (src/lib/adsWebinar.ts). Hourly from discovery-actions.yml.
 *
 * For every new sign-up: the confirmation now, then the day-before reminder,
 * the hour-before reminder and the next-day follow-up scheduled through
 * Resend (scheduled_at), so their timing doesn't depend on when cron fires.
 * A kind Resend refuses is retried next run (status 'partial'). A second
 * sign-up from the same address is marked 'duplicate' and gets nothing.
 * One admin email per run lists the new sign-ups with every answer.
 *
 * Every email is a notice-register paper email (scripts/digest/paper/notices.ts):
 * webinar cover, desk seal and footer art go as inline cid attachments, and the
 * confirmation also attaches the .ics calendar file. The footer identity is
 * WEBINAR_BRANDING (Arctos Launchpad's address), so it is always complete.
 *
 *   WEBINAR_DRY_RUN=1          render and log, send and change nothing
 *   WEBINAR_SAMPLE_TO=a@b.c    send all four emails to that address now, nothing else
 *   WEBINAR_RESCHEDULE=1       after a date change: cancel every scheduled email
 *                              and schedule again from the current WEBINAR
 *   ADMIN_ALERT_TO=a@b.c,...   who hears about new sign-ups
 */
import { inventoryDatabase } from '../discovery/firebase';
import { exitForQuota, isQuotaExhausted } from '../lib/quota.js';
import {
  ADS_WEBINAR_SIGNUPS, WEBINAR, WEBINAR_BRANDING, adminAlertEmail, confirmationEmail, followupEmail, icsFile, reminderDayBefore, reminderHourBefore,
  type WebinarEmail, type WebinarSignup,
} from '../../src/lib/adsWebinar.js';
import { renderNotice } from '../digest/paper/notices.js';
import { toResendAttachments } from '../digest/paper/assets.js';

const log = (m: string) => console.log(`[webinar:emails] ${m}`);
const FROM = 'Aldo Ortiz, Arctos Launchpad <aldo@calgarywatch.ca>';
const REPLY_TO = 'aldo@calgarywatch.ca';
const admins = (process.env.ADMIN_ALERT_TO || 'jorti104@mtroyal.ca,aldo@calgarywatch.ca').split(',').map((s) => s.trim()).filter(Boolean);
const dry = process.env.WEBINAR_DRY_RUN === '1';
const KINDS = { dayBefore: reminderDayBefore, hourBefore: reminderHourBefore, followup: followupEmail } as const;
type Kind = keyof typeof KINDS;
/** A reminder whose moment is under 10 minutes away is pointless; skip it for good. */
const LEAD_MS = 10 * 60_000;

async function resend(path: string, body?: unknown, idem?: string): Promise<any> {
  const res = await fetch(`https://api.resend.com${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json', ...(idem ? { 'Idempotency-Key': idem } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({})) as any;
  if (!res.ok) throw new Error(`Resend ${res.status}: ${json.message ?? json.name ?? 'rejected'}`);
  return json;
}

/** The Resend body for one email: paper HTML, text part, cid images, and the .ics on the confirmation. */
function resendBody(m: WebinarEmail): Record<string, unknown> {
  const r = renderNotice(m.spec, { ...WEBINAR_BRANDING });
  const attachments = [
    ...toResendAttachments(r.inline),
    ...(m.ics ? [{ filename: 'ads-webinar.ics', content: Buffer.from(icsFile(), 'utf8').toString('base64'), content_type: 'text/calendar; charset=utf-8; method=PUBLISH' }] : []),
  ];
  return { subject: r.subject, text: r.text, html: r.html, attachments };
}

async function send(m: WebinarEmail, idem: string): Promise<string> {
  const rendered = resendBody(m); // render even on a dry run, so a broken email fails here
  if (dry) { log(`DRY ${m.sendAt ?? 'now'} · ${m.subject} · ${(rendered.attachments as unknown[]).length} attachments`); return 'dry'; }
  const body = await resend('/emails', {
    from: FROM, to: [m.to], reply_to: REPLY_TO, ...rendered, subject: m.subject,
    ...(m.sendAt ? { scheduled_at: m.sendAt } : {}),
    headers: { 'List-Unsubscribe': `<mailto:${REPLY_TO}?subject=stop>` },
  }, idem);
  if (!body.id) throw new Error('Resend gave no id');
  return body.id as string;
}

/** Schedules the kinds still missing for one sign-up. Returns the map and whether anything is left to retry. */
async function scheduleMissing(id: string, s: WebinarSignup, now: number) {
  const scheduled: Record<string, string> = { ...(s.scheduled ?? {}) };
  let left = false;
  for (const kind of Object.keys(KINDS) as Kind[]) {
    if (scheduled[kind]) continue;
    const m = KINDS[kind](s);
    if (Date.parse(m.sendAt!) - now < LEAD_MS) { scheduled[kind] = 'skipped'; continue; }
    try { scheduled[kind] = await send(m, `${WEBINAR.id}-${id}-${kind}`); }
    catch (e) { left = true; log(`${id} ${kind}: ${(e as Error).message}`); }
  }
  return { scheduled, left };
}

async function run() {
  const sampleTo = (process.env.WEBINAR_SAMPLE_TO ?? '').trim();
  if (sampleTo) {
    const s = { name: 'Sample Owner', email: sampleTo, business: 'Sample Business', question: 'Is $10 a day enough to start?', budget: 'Not spending on ads yet' };
    for (const m of [confirmationEmail(s), reminderDayBefore(s), reminderHourBefore(s), followupEmail(s)]) {
      log(`sample: ${m.subject}`);
      if (!dry) await send({ ...m, subject: `[Sample] ${m.subject}`, sendAt: undefined }, `sample-${Date.now()}-${m.subject.length}`);
    }
    return;
  }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { log('No Firebase credentials; nothing to do.'); return; }
  if (!process.env.RESEND_API_KEY && !dry) { log('No RESEND_API_KEY; nothing sent.'); return; }
  const db = inventoryDatabase();
  const col = db.collection(ADS_WEBINAR_SIGNUPS);
  const now = Date.now();

  if (process.env.WEBINAR_RESCHEDULE === '1') {
    const all = await col.where('status', 'in', ['confirmed', 'partial']).limit(2000).get();
    for (const d of all.docs) {
      const s = d.data() as WebinarSignup;
      for (const rid of Object.values(s.scheduled ?? {})) {
        if (!rid || rid === 'skipped' || rid === 'dry' || dry) continue;
        try { await resend(`/emails/${rid}/cancel`); } catch (e) { log(`cancel ${rid}: ${(e as Error).message}`); }
      }
      const { scheduled, left } = await scheduleMissing(d.id, { ...s, scheduled: {} }, now);
      if (!dry) await d.ref.update({ scheduled, scheduledFor: WEBINAR.id, status: left ? 'partial' : 'confirmed' });
    }
    log(`rescheduled ${all.size} sign-ups for ${WEBINAR.id}`);
    return;
  }

  const [fresh, partial] = await Promise.all([
    col.where('status', '==', 'new').limit(500).get(),
    col.where('status', '==', 'partial').limit(500).get(),
  ]);
  log(`${fresh.size} new, ${partial.size} to retry`);
  const newRows: WebinarSignup[] = [];

  // Oldest first, so a repeat sign-up is the one marked duplicate.
  const docs = [...fresh.docs].sort((a, b) => (a.get('createdAt') ?? 0) - (b.get('createdAt') ?? 0));
  for (const d of docs) {
    const s = d.data() as WebinarSignup;
    const earlier = await col.where('email', '==', s.email).limit(5).get();
    if (earlier.docs.some((o) => o.id !== d.id && o.get('status') !== 'new' && o.get('status') !== 'duplicate')) {
      log(`${d.id}: repeat sign-up, no emails`);
      if (!dry) await d.ref.update({ status: 'duplicate' });
      continue;
    }
    try {
      await send(confirmationEmail(s), `${WEBINAR.id}-${d.id}-confirm`);
    } catch (e) { log(`${d.id} confirm: ${(e as Error).message}`); continue; }
    const { scheduled, left } = await scheduleMissing(d.id, s, now);
    if (!dry) await d.ref.update({ status: left ? 'partial' : 'confirmed', confirmedAt: Date.now(), scheduled, scheduledFor: WEBINAR.id });
    newRows.push(s);
  }
  for (const d of partial.docs) {
    const s = d.data() as WebinarSignup;
    const { scheduled, left } = await scheduleMissing(d.id, s, now);
    if (!dry) await d.ref.update({ status: left ? 'partial' : 'confirmed', scheduled });
  }

  if (newRows.length && admins.length) {
    const total = (await col.count().get()).data().count;
    const m = adminAlertEmail(newRows, admins, total);
    if (dry) log(m.text);
    else await resend('/emails', { from: 'CalgaryWatch admin <aldo@calgarywatch.ca>', to: m.to, subject: m.subject, text: m.text, html: m.html });
  }
  log(`confirmed ${newRows.length}`);
}

run().catch((e) => {
  if (isQuotaExhausted(e)) exitForQuota('webinar:emails');
  console.error(e);
  process.exit(1);
});
