/**
 * Arctos "Apply to work with us" alerts. The static page at
 * arctos-checklist.vercel.app/apply writes one doc per application to
 * arctos_applications (rules in firestore.rules). Each run emails every new
 * application to admins, Reply-To the applicant, and marks it 'sent'.
 * Runs from ads-webinar-emails.yml every 10 minutes (speed to lead: the
 * first business to call back usually wins, so the alert carries a ready
 * text-then-call script).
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

/** First name for the text/call script. */
const first = (name: unknown) => String(name ?? '').trim().split(/\s+/)[0] || 'there';

/**
 * Speed-to-lead block: text first so the number isn't a stranger, call a
 * couple of minutes later, book the same or next day with every decision
 * maker on it. Call slots follow Aldo's rules (Wed/Fri any time, other
 * weekdays at noon or after 6 pm).
 */
export function speedScript(a: App): string {
  const name = first(a.name);
  const steps: string[] = a.phone
    ? [
        `Text ${a.phone} first: "Hi ${name}, it's Aldo from Arctos Launchpad. Just got your application for ${a.business}. Mind if I give you a quick call in a couple of minutes?"`,
        'Call 2 minutes later. No answer: leave a short voicemail and email the same ask.',
      ]
    : ['No phone given: reply to this email now and ask for the best number for a quick call.'];
  steps.push(
    'Book the call today or tomorrow (Wed/Fri any time, other weekdays at noon or after 6 pm) and ask: "Is there anyone else who decides on this who should join?"',
    'Before the call: send a 1-2 minute screen video of their site with the one fix you would make first.',
  );
  const lines = ['Speed to lead (reply within 5 minutes if you can):', ...steps.map((t, i) => `${i + 1}. ${t}`)];
  return lines.join('\n');
}

/** Quote-tool sign-ups (consent arctos-quote-v1) carry trade + ad source, not the apply-form fields. */
export const isQuoteLead = (a: App) => a.consent === 'arctos-quote-v1';

export function quoteAlertText(a: App): string {
  const when = new Date(Number(a.createdAt)).toLocaleString('en-CA', { timeZone: 'America/Edmonton' });
  const name = first(a.name);
  const ad = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].map((k) => (a[k] ? `${k.slice(4)}=${a[k]}` : '')).filter(Boolean).join(', ');
  return [
    `New instant-quote tool sign-up (${when} Calgary time)`,
    '',
    `Name: ${a.name}`,
    `Business: ${a.business}`,
    `Trade: ${a.trade}`,
    `Phone: ${a.phone}`,
    a.email ? `Email: ${a.email}` : '',
    a.website ? `Website: ${a.website}` : '',
    `Demo they saw: https://arctos-instant-quote.vercel.app/${a.trade}/`,
    `Ad: ${ad || '(no ad tags)'}`,
    '',
    'Offer: $79/mo, setup free, no contract. The page promised a text TODAY.',
    '',
    'Speed to lead (reply within 5 minutes if you can):',
    `1. Text ${a.phone}: "Hi ${name}, it's Aldo from Arctos Launchpad. Got your request for an instant price page for ${a.business}. What do you usually charge for a typical job? I'll load your prices and send you your own page to try."`,
    '2. Build their branded demo (their logo, photos and rates) and text the link the same day.',
    '3. Book a short call (Wed/Fri any time, other weekdays at noon or after 6 pm) to switch it on.',
    '',
    a.email ? 'Reply to this email to answer them (Reply-To is the applicant).' : 'No email given: answer by text.',
  ].filter((l) => l !== '').join('\n');
}

export function alertText(a: App): string {
  if (isQuoteLead(a)) return quoteAlertText(a);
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
    '',
    speedScript(a),
    '',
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
      body: JSON.stringify({
        from: 'Arctos applications <aldo@calgarywatch.ca>', to: admins, text,
        ...(a.email ? { reply_to: String(a.email) } : {}),
        subject: isQuoteLead(a) ? `New quote-tool lead, text now: ${a.business} (${a.trade})` : `New Arctos lead, call now: ${a.business} (${a.revenue})`,
      }),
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
