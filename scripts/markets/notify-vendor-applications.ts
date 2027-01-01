/**
 * Emails for new vendor applications (src/lib/vendorAccount.ts has the copy
 * and the rules). Run hourly by .github/workflows/discovery-actions.yml, next
 * to the claim alerts.
 *
 *   - the vendor gets one confirmation email per application;
 *   - CalgaryWatch admins get one email per run listing every new
 *     application, with markets no organizer runs on CalgaryWatch called out
 *     (nobody else sees those).
 *
 * Each email goes once. The application doc carries the marker, written with
 * admin credentials (the client rules never touch these fields):
 * confirmationStatus 'sending' is set in a transaction before the send, then
 * 'sent' + confirmationSentAt; a failed send clears it so the next run retries.
 * adminAlertStatus / adminAlertedAt work the same way.
 *
 * Applications made before VENDOR_MAIL_START (the ones sent before vendor
 * accounts existed) and anything older than 14 days are never mailed.
 *
 * The vendor confirmation is the notice-register paper email
 * (scripts/digest/paper/notices.ts), cover and seals as inline cid
 * attachments, with the application id as its reference. Without
 * DIGEST_MAILING_ADDRESS it goes as the plain-text part alone. The admin alert
 * stays a plain internal email.
 *
 *   ADMIN_ALERT_TO=a@b.c,d@e.f   admin recipients (default jorti104@mtroyal.ca)
 *   VENDOR_MAIL_DRY_RUN=1        render and log, send and record nothing
 */
import { readFileSync } from 'node:fs';
import type { DocumentReference } from 'firebase-admin/firestore';
import { inventoryDatabase } from '../discovery/firebase';
import { exitForQuota, isQuotaExhausted } from '../lib/quota.js';
import { APPLICATIONS, type VendorApplication } from '../../src/lib/markets.js';
import { CLAIMS, type ListingClaim } from '../../src/lib/claims.js';
import { entityPath } from '../../src/lib/discovery.js';
import {
  VENDOR_MAIL_LOOKBACK_MS, VENDOR_MAIL_START, needsAdminAlert, needsConfirmation, vendorAdminAlertEmail, vendorConfirmationEmail,
  type AlertRow, type ApplicationContext, type ApplicationMailState,
} from '../../src/lib/vendorAccount.js';
import { noticeBranding, noticeMail } from '../digest/paper/notices.js';
import { toResendAttachments } from '../digest/paper/assets.js';
import type { InlineImage } from '../digest/send.js';

const log = (m: string) => console.log(`[markets:vendor-applications] ${m}`);
const recipients = (process.env.ADMIN_ALERT_TO || 'jorti104@mtroyal.ca').split(',').map((s) => s.trim()).filter(Boolean);
const FROM = 'CalgaryWatch <aldo@calgarywatch.ca>';

type IndexEntity = { id: string; kind: string; slug: string; title: string; organizerEntityId?: string; website?: string; sources?: Array<{ url: string; kind?: string }> };
const index = JSON.parse(readFileSync(new URL('../../src/generated/discovery-index.json', import.meta.url), 'utf8')) as { entities: IndexEntity[] };
const byId = new Map(index.entities.map((e) => [e.id, e]));

async function send(to: string[], mail: { subject: string; text: string; html?: string; inline?: InlineImage[] }, key: string): Promise<string> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({
      from: FROM, to, reply_to: 'aldo@calgarywatch.ca', subject: mail.subject, text: mail.text,
      ...(mail.html ? { html: mail.html } : {}),
      ...(mail.inline?.length ? { attachments: toResendAttachments(mail.inline) } : {}),
    }),
  });
  const body = await res.json().catch(() => ({})) as { id?: string; message?: string };
  if (!res.ok || !body.id) throw new Error(`Resend ${res.status}: ${body.message ?? 'rejected'}`);
  return body.id;
}

/** Sets `<field>Status: 'sending'` only if nobody has; false when another run got there first. */
async function lock(db: FirebaseFirestore.Firestore, ref: DocumentReference, field: 'confirmationStatus' | 'adminAlertStatus'): Promise<boolean> {
  return db.runTransaction(async (t) => {
    const fresh = await t.get(ref);
    if (fresh.get(field)) return false;
    t.update(ref, { [field]: 'sending' });
    return true;
  });
}

async function run() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { log('No Firebase credentials; nothing to do.'); return; }
  const db = inventoryDatabase();
  const dry = process.env.VENDOR_MAIL_DRY_RUN === '1';
  const now = Date.now();
  const since = Math.max(VENDOR_MAIL_START, now - VENDOR_MAIL_LOOKBACK_MS);

  // One range filter on a single field: no composite index needed, and old applications are never read.
  const snap = await db.collection(APPLICATIONS).where('createdAt', '>=', since).limit(300).get();
  const apps = snap.docs.map((d) => ({ ref: d.ref, id: d.id, a: d.data() as VendorApplication & ApplicationMailState }));
  const confirm = apps.filter((x) => needsConfirmation(x.a, now));
  const alert = apps.filter((x) => needsAdminAlert(x.a, now));
  if (!confirm.length && !alert.length) { log(`${apps.length} recent application(s); nothing new.`); return; }

  // Which markets someone runs on CalgaryWatch: an approved claim on the market or on its organizer.
  const approved = await db.collection(CLAIMS).where('status', '==', 'approved').limit(1000).get();
  const claimed = new Set<string>();
  for (const d of approved.docs) {
    const c = d.data() as ListingClaim;
    claimed.add(c.entityId);
    if (c.approvedOrganizationId) claimed.add(c.approvedOrganizationId);
  }
  const context = (marketId: string): ApplicationContext => {
    const m = byId.get(marketId);
    const official = m?.website || m?.sources?.find((s) => s.kind === 'official')?.url || m?.sources?.[0]?.url;
    return {
      hasOrganizer: claimed.has(marketId) || (!!m?.organizerEntityId && claimed.has(m.organizerEntityId)),
      marketUrl: official && /^https:\/\//.test(official) ? official : undefined,
      marketPath: m ? entityPath(m as Parameters<typeof entityPath>[0]) : undefined,
    };
  };

  if (!dry && !process.env.RESEND_API_KEY) { log(`No RESEND_API_KEY; ${confirm.length} confirmation(s) and ${alert.length} alert(s) waiting.`); return; }
  const identity = noticeBranding(process.env, { supportEmail: 'aldo@calgarywatch.ca' });
  if (confirm.length && !identity.complete) log('No DIGEST_MAILING_ADDRESS: confirmations go as plain text only.');

  // Vendor confirmations: one email each.
  for (const x of confirm) {
    const mail = noticeMail(vendorConfirmationEmail(x.a, context(x.a.marketId), { reference: x.id }).spec, identity);
    if (dry) { log(`dry run → ${x.a.email}: ${mail.subject}\n${mail.text}`); continue; }
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(x.a.email)) { await x.ref.update({ confirmationStatus: 'skipped' }); continue; }
    if (!(await lock(db, x.ref, 'confirmationStatus'))) continue;
    try {
      await send([x.a.email], mail, `vendor-confirm-${x.id}`);
      await x.ref.update({ confirmationStatus: 'sent', confirmationSentAt: Date.now() });
      log(`confirmation → ${x.a.email} (${x.a.marketTitle})`);
    } catch (e) {
      await x.ref.update({ confirmationStatus: null }).catch(() => undefined);
      log(`confirmation to ${x.a.email} failed: ${e instanceof Error ? e.message : e}`);
    }
    await new Promise((r) => setTimeout(r, 600)); // Resend's default rate limit is 2/s.
  }

  // Admin alert: one email for everything new this run.
  if (!alert.length) return;
  const rows = (list: typeof alert): AlertRow[] => list.sort((p, q) => p.a.createdAt - q.a.createdAt).map((x) => ({ ...x.a, ...context(x.a.marketId) }));
  if (dry) { const mail = vendorAdminAlertEmail(rows(alert)); log(`dry run → ${recipients.join(', ')}: ${mail.subject}\n${mail.text}`); return; }
  const mine: typeof alert = [];
  for (const x of alert) if (await lock(db, x.ref, 'adminAlertStatus')) mine.push(x);
  if (!mine.length) return;
  const mail = vendorAdminAlertEmail(rows(mine));
  try {
    await send(recipients, mail, `vendor-alert-${mine.map((x) => x.id).sort().join('-')}`.slice(0, 250));
    const at = Date.now();
    await Promise.all(mine.map((x) => x.ref.update({ adminAlertStatus: 'sent', adminAlertedAt: at })));
    log(`sent "${mail.subject}" → ${recipients.join(', ')}`);
  } catch (e) {
    await Promise.all(mine.map((x) => x.ref.update({ adminAlertStatus: null }).catch(() => undefined)));
    throw e;
  }
}

run().catch((e) => {
  if (isQuotaExhausted(e)) exitForQuota('markets:vendor-applications');
  console.error('[markets:vendor-applications] fatal:', e);
  process.exit(1);
});
