/**
 * CalgaryWatch Network alerts. /network writes one doc per join or intro
 * request to network_requests (rules in firestore.rules). Each run emails every
 * new request to admins, Reply-To the business, and marks it 'sent'.
 * Runs from ads-webinar-emails.yml (twice an hour).
 *
 *   ADMIN_ALERT_TO=a@b.c,...   who hears about requests
 *   NETWORK_DRY_RUN=1          log only
 */
import { inventoryDatabase } from '../discovery/firebase';
import { exitForQuota, isQuotaExhausted } from '../lib/quota.js';

const log = (m: string) => console.log(`[network] ${m}`);
const admins = (process.env.ADMIN_ALERT_TO || 'aldo@calgarywatch.ca,jorti104@mtroyal.ca').split(',').map((s) => s.trim()).filter(Boolean);
const dry = process.env.NETWORK_DRY_RUN === '1';

type Req = Record<string, string | number | boolean>;

export function networkAlertText(r: Req): string {
  const when = new Date(Number(r.createdAt)).toLocaleString('en-CA', { timeZone: 'America/Edmonton' });
  const intro = r.mode === 'intro';
  return [
    `${intro ? 'Intro request' : 'New network member'} (${when} Calgary time)`,
    '',
    `Name: ${r.name}`,
    `Business: ${r.business}`,
    `Email: ${r.email}`,
    r.website ? `Website: ${r.website}` : '',
    `Kind: ${r.kind}`,
    r.neighbourhood ? `Neighbourhood: ${r.neighbourhood}` : '',
    `Wants to meet / needs: ${r.need || '(blank)'}`,
    `Can offer other businesses: ${r.offer || '(blank)'}`,
    r.perk ? `Member perk offered: ${r.perk}` : '',
    `Open to community drop-offs / giving back: ${r.givesBack ? 'yes' : 'no'}`,
    r.via ? `Came from: ${r.via}` : '',
    '',
    'Next step: check they are listed on CalgaryWatch (add them if not), then look for an opt-in match. Ask both sides before connecting.',
  ].filter((l) => l !== '').join('\n');
}

async function run() {
  const db = inventoryDatabase();
  const snap = await db.collection('network_requests').where('status', '==', 'new').limit(50).get();
  for (const d of snap.docs) {
    const r = d.data() as Req;
    const text = networkAlertText(r);
    if (dry) { log(text); continue; }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json', 'Idempotency-Key': `network-${d.id}` },
      body: JSON.stringify({ from: 'CalgaryWatch Network <aldo@calgarywatch.ca>', to: admins, reply_to: String(r.email), subject: `${r.mode === 'intro' ? 'Intro request' : 'Network join'}: ${r.business}`, text }),
    });
    const body = await res.json().catch(() => ({})) as any;
    if (!res.ok) { log(`${d.id}: Resend ${res.status} ${body.message ?? ''}`); continue; }
    await d.ref.update({ status: 'sent', sentAt: Date.now() });
  }
  log(`new ${snap.size}`);
}

if (process.argv[1]?.endsWith('requests.ts')) {
  run().catch((e) => {
    if (isQuotaExhausted(e)) exitForQuota('network');
    console.error(e);
    process.exit(1);
  });
}
