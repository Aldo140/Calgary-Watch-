/**
 * Arctos "Apply to work with us" alerts. The static page at
 * arctos-checklist.vercel.app/apply writes one doc per application to
 * arctos_applications (rules in firestore.rules). Each run emails every new
 * application to admins, Reply-To the applicant, and marks it 'sent'.
 * Runs from ads-webinar-emails.yml (twice an hour).
 *
 *   ADMIN_ALERT_TO=a@b.c,...   who hears about applications
 *   APPLY_DRY_RUN=1            log only
 */
import { inventoryDatabase } from '../discovery/firebase';
import { exitForQuota, isQuotaExhausted } from '../lib/quota.js';

const log = (m: string) => console.log(`[arctos:apply] ${m}`);
const admins = (process.env.ADMIN_ALERT_TO || 'aldo@calgarywatch.ca,jorti104@mtroyal.ca').split(',').map((s) => s.trim()).filter(Boolean);
const dry = process.env.APPLY_DRY_RUN === '1';

/** Which rung of the price ladder the revenue band points to. */
export function rung(revenue: string): string {
  if (/rather/i.test(revenue)) return 'Ask about size on the reply.';
  if (/under/i.test(revenue)) return 'Start with the $149 fix.';
  if (/5k/i.test(revenue) && /20k/i.test(revenue)) return '$149 fix, then $49/mo care.';
  return 'Book a build call (builds from $1,500).';
}

type App = Record<string, string | number>;

export function alertText(a: App): string {
  const when = new Date(Number(a.createdAt)).toLocaleString('en-CA', { timeZone: 'America/Edmonton' });
  return [
    `New Arctos application (${when} Calgary time)`,
    '',
    `Name: ${a.name}`,
    `Business: ${a.business}`,
    `Email: ${a.email}`,
    a.phone ? `Phone: ${a.phone}` : '',
    a.website ? `Website: ${a.website}` : '',
    `Type of business: ${a.type}`,
    `Wants more: ${a.wants}`,
    `Monthly revenue: ${a.revenue}`,
    `Budget a month: ${a.budget}`,
    `Current marketing: ${a.marketing || '(blank)'}`,
    `Found us: ${a.source || '(blank)'}`,
    '',
    `Suggested next step: ${rung(String(a.revenue))}`,
    'Reply to this email to answer them (Reply-To is the applicant). Arctos leads are answered from the Arctos mailbox.',
  ].filter((l) => l !== '').join('\n');
}

async function run() {
  const db = inventoryDatabase();
  const snap = await db.collection('arctos_applications').where('status', '==', 'new').limit(50).get();
  for (const d of snap.docs) {
    const a = d.data() as App;
    const text = alertText(a);
    if (dry) { log(text); continue; }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json', 'Idempotency-Key': `arctos-apply-${d.id}` },
      body: JSON.stringify({ from: 'Arctos applications <aldo@calgarywatch.ca>', to: admins, reply_to: String(a.email), subject: `Arctos application: ${a.business} (${a.revenue})`, text }),
    });
    const body = await res.json().catch(() => ({})) as any;
    if (!res.ok) { log(`${d.id}: Resend ${res.status} ${body.message ?? ''}`); continue; }
    await d.ref.update({ status: 'sent', sentAt: Date.now() });
  }
  log(`new ${snap.size}`);
}

if (process.argv[1]?.endsWith('applications.ts')) {
  run().catch((e) => {
    if (isQuotaExhausted(e)) exitForQuota('arctos:apply');
    console.error(e);
    process.exit(1);
  });
}
