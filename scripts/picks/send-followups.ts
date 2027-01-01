/**
 * CalgaryWatch Pick follow-ups (src/lib/cwPicks.ts, docs/cw-picks.md): one
 * email, seven days after a reader asked us to check in, then the address is
 * wiped once they answer or after 60 days.
 *
 * The email is the notice-register paper design (scripts/digest/paper/notices.ts),
 * pick-followup cover and postmark as inline cid attachments. Without
 * DIGEST_MAILING_ADDRESS it goes as the plain-text part alone.
 *
 * Runs from discovery-actions.yml, 9 am to noon Calgary time. A sample:
 *
 *   PICK_EMAIL_SAMPLE_TO=a@b.c   send one sample to that address and nothing else
 *   PICKS_DRY_RUN=1              render and log, send nothing, change nothing
 */
import { readFileSync } from 'node:fs';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { inventoryDatabase } from '../discovery/firebase';
import { exitForQuota, isQuotaExhausted } from '../lib/quota.js';
import { serviceById } from '../../src/data/localServices.js';
import { followupEmail, shelfFor, PICK_FOLLOWUPS, PICK_REVIEWS, type PickFollowup } from '../../src/lib/cwPicks.js';
import { noticeBranding, noticeMail } from '../digest/paper/notices.js';
import { toResendAttachments } from '../digest/paper/assets.js';
import type { InlineImage } from '../digest/send.js';

const log = (m: string) => console.log(`[picks:followups] ${m}`);
const sender = JSON.parse(readFileSync(new URL('../../brand/outreach.json', import.meta.url), 'utf8')).sender as { name: string; mailbox: string };
const RETENTION_MS = 60 * 86_400_000;
const label = (list: string) => serviceById(list)?.label;

const identity = noticeBranding(process.env, { supportEmail: sender.mailbox });

interface Mail { to: string; subject: string; text: string; html?: string; inline: InlineImage[] }

function render(...args: Parameters<typeof followupEmail>): Mail {
  const { to, spec } = followupEmail(...args);
  return { to, ...noticeMail(spec, identity) };
}

async function send(mail: Mail): Promise<string> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: `CalgaryWatch <${sender.mailbox}>`, to: [mail.to], reply_to: sender.mailbox, subject: mail.subject, text: mail.text,
      ...(mail.html ? { html: mail.html } : {}),
      ...(mail.inline.length ? { attachments: toResendAttachments(mail.inline) } : {}),
    }),
  });
  const body = await res.json().catch(() => ({})) as { id?: string; message?: string };
  if (!res.ok || !body.id) throw new Error(`Resend ${res.status}: ${body.message ?? 'rejected'}`);
  return body.id;
}

async function run() {
  const dry = process.env.PICKS_DRY_RUN === '1';
  const sampleTo = (process.env.PICK_EMAIL_SAMPLE_TO ?? '').trim();
  if (sampleTo) {
    const shelf = shelfFor('plumbing')!;
    const p = shelf.contenders[0];
    const mail = render({ email: sampleTo, placeName: p.name, list: shelf.service.id, place: p.key, createdAt: Date.now() - 7 * 86_400_000, contact: 'call' }, 'SAMPLEsample0000', 'sample-key-not-valid-000', { listLabel: shelf.service.label });
    mail.subject = `[Sample] ${mail.subject}`;
    log(`sample (address not logged: public repo)\n${mail.text}`);
    if (dry) return;
    if (!process.env.RESEND_API_KEY) throw new Error('No RESEND_API_KEY.');
    log(`sent sample (${await send(mail)})`);
    return;
  }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { log('No Firebase credentials; nothing to do.'); return; }
  if (!getApps().length) initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  const db = inventoryDatabase();
  const now = Date.now();

  // 1. Due follow-ups. A handful a day at most; filtering here avoids a composite index.
  const pending = await db.collection(PICK_FOLLOWUPS).where('status', '==', 'pending').limit(200).get();
  const due = pending.docs.filter(d => (d.data() as PickFollowup).dueAt <= now);
  log(`${pending.size} pending, ${due.length} due`);
  if (due.length && !identity.complete) log('No DIGEST_MAILING_ADDRESS: sending the plain-text part only.');
  if (due.length && !process.env.RESEND_API_KEY && !dry) log(`No RESEND_API_KEY; ${due.length} waiting.`);
  for (const doc of due) {
    if (!process.env.RESEND_API_KEY && !dry) break;
    const f = doc.data() as PickFollowup;
    const mail = render(f, doc.id, f.key, { listLabel: label(f.list) });
    if (dry) { log(`dry run → ${f.list}/${f.place}`); continue; }
    const mine = await db.runTransaction(async t => {
      const fresh = await t.get(doc.ref);
      if ((fresh.data() as PickFollowup | undefined)?.status !== 'pending') return false;
      t.update(doc.ref, { status: 'sending', sentAt: Date.now() });
      return true;
    });
    if (!mine) continue;
    try {
      const id = await send(mail);
      await doc.ref.update({ status: 'sent', emailId: id });
      log(`sent ${f.list}/${f.place}`);
    } catch (e) {
      if (isQuotaExhausted(e)) exitForQuota('picks:followups');
      await doc.ref.update({ status: 'failed', error: (e instanceof Error ? e.message : String(e)).slice(0, 300) }).catch(() => undefined);
      log(`FAILED ${f.list}/${f.place}: ${e instanceof Error ? e.message : e}`);
    }
    await new Promise(r => setTimeout(r, 600));
  }

  // 2. Wipe addresses: answered, or 60 days old. The doc stays (minus the email) so the review rule still matches its key.
  const sent = await db.collection(PICK_FOLLOWUPS).where('status', 'in', ['sent', 'failed']).limit(400).get();
  let wiped = 0;
  for (const doc of sent.docs) {
    const f = doc.data() as PickFollowup;
    const answered = (await db.collection(PICK_REVIEWS).doc(doc.id).get()).exists;
    if (!answered && now - f.createdAt < RETENTION_MS) continue;
    if (!dry) await doc.ref.update({ email: '', status: answered ? 'answered' : 'expired', closedAt: now });
    wiped++;
  }
  log(`${dry ? 'would wipe' : 'wiped'} ${wiped} address(es)`);
}

run().catch(e => {
  if (isQuotaExhausted(e)) exitForQuota('picks:followups');
  console.error('[picks:followups] fatal:', e);
  process.exit(1);
});
