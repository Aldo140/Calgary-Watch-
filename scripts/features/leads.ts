/**
 * Feature lead delivery. Paid Feature pages with a lead form (src/lib/featureLeads.ts)
 * write one doc per request to feature_leads. Each run emails every new lead to
 * the business (Reply-To the reader, Bcc admins as the record), sends the reader
 * a one-time receipt, and marks the doc 'sent'. The same reader asking the same
 * business again within a day is marked 'duplicate' and not re-sent. Leads
 * older than 12 months are deleted (the privacy page says so).
 * Runs from ads-webinar-emails.yml (every 10 minutes).
 *
 * Both emails are notice-register paper emails (scripts/digest/paper/notices.ts)
 * with the lead-receipt cover as an inline cid attachment. Without
 * DIGEST_MAILING_ADDRESS they go as the plain-text part alone, as before.
 *
 *   ADMIN_ALERT_TO=a@b.c,...   Bcc on every lead
 *   FEATURE_LEADS_DRY_RUN=1    log only
 */
import { inventoryDatabase } from '../discovery/firebase';
import { exitForQuota, isQuotaExhausted } from '../lib/quota.js';
import { featureBySlug } from '../../src/lib/features';
import { FEATURE_LEADS, leadEmailForBusiness, leadReceiptForReader, type FeatureLead } from '../../src/lib/featureLeads';
import { noticeBranding, noticeMail } from '../digest/paper/notices.js';
import { toResendAttachments } from '../digest/paper/assets.js';
import type { InlineImage } from '../digest/send.js';

const log = (m: string) => console.log(`[feature-leads] ${m}`);
const admins = (process.env.ADMIN_ALERT_TO || 'aldo@calgarywatch.ca').split(',').map((s) => s.trim()).filter(Boolean);
const dry = process.env.FEATURE_LEADS_DRY_RUN === '1';
const FROM = 'CalgaryWatch <aldo@calgarywatch.ca>';
const DAY = 24 * 60 * 60 * 1000;
const identity = noticeBranding(process.env, { supportEmail: 'aldo@calgarywatch.ca' });

/** The Resend body fields for a rendered notice: text always, HTML and cid images when complete. */
const content = (m: { subject: string; text: string; html?: string; inline: InlineImage[] }) => ({
  subject: m.subject, text: m.text,
  ...(m.html ? { html: m.html } : {}),
  ...(m.inline.length ? { attachments: toResendAttachments(m.inline) } : {}),
});

async function send(body: Record<string, unknown>, key: string) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({})) as { id?: string; message?: string };
  if (!res.ok || !out.id) throw new Error(`Resend ${res.status} ${out.message ?? ''}`);
  return out.id;
}

async function run() {
  const db = inventoryDatabase();
  const snap = await db.collection(FEATURE_LEADS).where('status', '==', 'new').limit(50).get();
  for (const d of snap.docs) {
    const l = d.data() as FeatureLead;
    const f = featureBySlug(l.feature);
    if (!f?.leads) { await d.ref.update({ status: 'skipped', skipReason: 'no lead form on this feature' }); log(`${d.id}: skipped (${l.feature})`); continue; }
    const earlier = await db.collection(FEATURE_LEADS).where('email', '==', l.email).where('feature', '==', l.feature).limit(10).get();
    if (earlier.docs.some((e) => e.id !== d.id && e.get('status') === 'sent' && Math.abs(Number(e.get('createdAt')) - l.createdAt) < DAY)) {
      await d.ref.update({ status: 'duplicate' }); log(`${d.id}: duplicate`); continue;
    }
    const biz = noticeMail(leadEmailForBusiness(f, l).spec, identity);
    const receipt = noticeMail(leadReceiptForReader(f, l).spec, identity);
    if (dry) { log(`to ${f.leads.to}\n${biz.subject}\n${biz.text}\n---\nto ${l.email}\n${receipt.subject}\n${receipt.text}`); continue; }
    try {
      const id = await send({ from: FROM, to: [f.leads.to], bcc: admins, reply_to: l.email, ...content(biz) }, `feature-lead-${d.id}`);
      await d.ref.update({ status: 'sent', sentAt: Date.now(), sentTo: f.leads.to, resendId: id });
    } catch (e) { log(`${d.id}: business email failed: ${(e as Error).message}`); continue; }
    try {
      await send({ from: FROM, to: [l.email], reply_to: 'aldo@calgarywatch.ca', ...content(receipt) }, `feature-lead-receipt-${d.id}`);
      await d.ref.update({ receiptAt: Date.now() });
    } catch (e) { log(`${d.id}: receipt failed: ${(e as Error).message}`); }
    log(`${d.id}: sent to ${f.leads.to}`);
  }
  // Privacy page promise: our copy goes after 12 months.
  const old = await db.collection(FEATURE_LEADS).where('createdAt', '<', Date.now() - 365 * DAY).limit(50).get();
  if (!dry) for (const d of old.docs) await d.ref.delete();
  log(`new ${snap.size}, expired ${old.size}`);
}

if (process.argv[1]?.endsWith('leads.ts')) {
  run().catch((e) => {
    if (isQuotaExhausted(e)) exitForQuota('feature-leads');
    console.error(e);
    process.exit(1);
  });
}
