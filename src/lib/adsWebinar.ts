/**
 * Free ads webinar (Arctos Launchpad x CalgaryWatch): one live session where
 * Aldo sets up ads in a real Calgary business's ad account, step by step.
 *
 * The page (/ads-webinar) writes one registration to ADS_WEBINAR_SIGNUPS.
 * scripts/webinar/send-emails.ts (hourly, discovery-actions.yml) sends the
 * confirmation, schedules both reminders and the follow-up through Resend's
 * scheduled sending, and emails admins the new sign-ups.
 *
 * Change the date here and every page, email and calendar file follows.
 * Reminders already scheduled keep the old time: the sender cancels and
 * re-schedules them when WEBINAR.id changes (see the script).
 */

export const ADS_WEBINAR_SIGNUPS = 'ads_webinar_signups';
export const ADS_WEBINAR_CONSENT = 'ads-webinar-v1';

export const WEBINAR = {
  id: 'ads-2026-12-18',
  title: 'Set up ads that bring in customers',
  subtitle: 'A free live session for Calgary business owners',
  // Calgary is UTC-6 year-round (see calgary-utc6-offsets in project notes).
  start: '2026-12-18T12:00:00-06:00',
  end: '2026-12-18T13:00:00-06:00',
  whenLabel: 'Friday, December 18 · 12:00 to 1:00 pm (Calgary time)',
  whenShort: 'Fri Dec 18, 12 pm MT',
  where: 'Online, on Google Meet',
  host: 'Aldo Ortiz',
  /** Stable link every email carries; /ads-webinar/live forwards to joinUrl. */
  liveUrl: 'https://calgarywatch.ca/ads-webinar/live',
  /** The meeting itself. Empty until the room exists; the live page then says so. */
  joinUrl: 'https://meet.google.com/adb-wduc-pai',
  pageUrl: 'https://calgarywatch.ca/ads-webinar',
  /** Doors open this long before the start (live page forwards from then). */
  doorsOpenMs: 15 * 60_000,
  mailingAddress: 'Arctos Launchpad, 605 5 Ave SW, Calgary, AB T2P 3H5',
} as const;

export const INDUSTRIES = [
  'Restaurant, cafe or bar',
  'Retail or online shop',
  'Health, wellness or clinic',
  'Beauty, salon or spa',
  'Fitness or sport',
  'Home services or trades',
  'Professional services',
  'Events, arts or entertainment',
  'Real estate',
  'Automotive',
  'Non-profit or community',
  'Other',
] as const;

export const BUDGETS = [
  'Not spending on ads yet',
  'Under $300 a month',
  '$300 to $1,000 a month',
  '$1,000 to $3,000 a month',
  'Over $3,000 a month',
  'Not sure yet',
] as const;

export const AD_CHANNELS = [
  'Google Ads',
  'Facebook or Instagram',
  'TikTok',
  'Boosted posts only',
  'Something else',
  'None yet',
] as const;

export type WebinarSignup = {
  event: string;
  name: string;
  business: string;
  email: string;
  website: string;
  industry: string;
  budget: string;
  adUse: string[];
  question: string;
  marketingOptIn: boolean;
  consent: string;
  via: string;
  createdAt: number;
  status: 'new' | 'confirmed' | 'partial' | 'duplicate';
  confirmedAt?: number;
  scheduled?: Record<string, string>;
  scheduledFor?: string;
};

export type WebinarEmail = { to: string; subject: string; text: string; html: string; sendAt?: string };

const clean = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Website as typed ("mysite.ca", "www.x.com/") to a full https URL, or '' when it isn't one. */
export function normalizeWebsite(raw: string): string {
  const s = clean(raw, 200);
  if (!s) return '';
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    if (!/\.[a-z]{2,}$/i.test(u.hostname)) return '';
    return u.href.replace(/\/$/, '');
  } catch { return ''; }
}

export const isEmail = (s: string) => /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(s);

/** The document the page writes. Mirrors the firestore.rules check for ads_webinar_signups. */
export function buildSignup(input: {
  name: string; business: string; email: string; website: string; industry: string; budget: string;
  adUse: string[]; question: string; marketingOptIn: boolean; via: string;
}, now = Date.now()): WebinarSignup {
  const adUse = AD_CHANNELS.filter((c) => input.adUse.includes(c));
  return {
    event: WEBINAR.id,
    name: clean(input.name, 80),
    business: clean(input.business, 120),
    email: clean(input.email, 254).toLowerCase(),
    website: normalizeWebsite(input.website),
    industry: (INDUSTRIES as readonly string[]).includes(input.industry) ? input.industry : 'Other',
    budget: (BUDGETS as readonly string[]).includes(input.budget) ? input.budget : 'Not sure yet',
    adUse: adUse.length ? adUse : ['None yet'],
    question: clean(input.question, 500),
    marketingOptIn: Boolean(input.marketingOptIn),
    consent: ADS_WEBINAR_CONSENT,
    via: clean(input.via, 60).replace(/[^a-z0-9_.-]/gi, '') ,
    createdAt: now,
    status: 'new',
  };
}

/** Which problem to show = the form's validation, kept here so tests cover it. */
export function signupProblem(s: Pick<WebinarSignup, 'name' | 'business' | 'email'>): string {
  if (s.name.length < 2) return 'Add your name.';
  if (s.business.length < 2) return 'Add your business name.';
  if (!isEmail(s.email)) return 'That email does not look right.';
  return '';
}

const icsStamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function googleCalendarUrl(): string {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Free ads webinar: ${WEBINAR.title}`,
    dates: `${icsStamp(WEBINAR.start)}/${icsStamp(WEBINAR.end)}`,
    details: `Live with Aldo Ortiz (Arctos Launchpad). Join here: ${WEBINAR.liveUrl}`,
    location: WEBINAR.liveUrl,
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

export function icsFile(): string {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Arctos Launchpad//Ads webinar//EN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${WEBINAR.id}@calgarywatch.ca`,
    `DTSTAMP:${icsStamp(new Date().toISOString())}`,
    `DTSTART:${icsStamp(WEBINAR.start)}`,
    `DTEND:${icsStamp(WEBINAR.end)}`,
    `SUMMARY:Free ads webinar: ${WEBINAR.title}`,
    `DESCRIPTION:Live with Aldo Ortiz (Arctos Launchpad). Join here: ${WEBINAR.liveUrl}`,
    `URL:${WEBINAR.liveUrl}`,
    `LOCATION:${WEBINAR.liveUrl}`,
    'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Ads webinar starts in 15 minutes', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

/** What the live page should do at `now`: wait, forward, or say it has ended. */
export function livePhase(now = Date.now()): 'early' | 'open' | 'ended' {
  const start = Date.parse(WEBINAR.start);
  const end = Date.parse(WEBINAR.end);
  if (now < start - WEBINAR.doorsOpenMs) return 'early';
  if (now <= end + 30 * 60_000) return 'open';
  return 'ended';
}

// ── Emails ────────────────────────────────────────────────────────────────

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const first = (name: string) => clean(name, 80).split(' ')[0] || 'there';

function shell(paragraphs: string[], button?: { label: string; href: string }): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;font:16px/1.6 Georgia,'Times New Roman',serif;color:#0d1b1e">${p}</p>`).join('');
  const cta = button
    ? `<p style="margin:8px 0 24px"><a href="${esc(button.href)}" style="display:inline-block;background:#c4531c;color:#fff8ee;text-decoration:none;font:600 15px/1 Arial,sans-serif;padding:14px 22px;border-radius:4px">${esc(button.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f1ebdf"><div style="max-width:560px;margin:0 auto;padding:32px 24px">
<p style="margin:0 0 24px;font:600 11px/1 'Courier New',monospace;letter-spacing:.14em;text-transform:uppercase;color:#9f3f0e">Arctos Launchpad · Free ads webinar</p>
${body}${cta}
<p style="margin:32px 0 0;font:12px/1.6 Arial,sans-serif;color:#5b6466">You are getting this because you signed up at calgarywatch.ca/ads-webinar. Reply "stop" and you will not hear from us again.<br>${esc(WEBINAR.mailingAddress)}</p>
</div></body></html>`;
}

const textFooter = `\n\n--\nYou are getting this because you signed up at calgarywatch.ca/ads-webinar. Reply "stop" and you will not hear from us again.\n${WEBINAR.mailingAddress}`;

/** Paragraph strings may carry <a>/<strong>; text drops the tags. */
const toText = (p: string) => p.replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g, '$2 ($1)').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');

function mail(to: string, subject: string, paragraphs: string[], button?: { label: string; href: string }, sendAt?: string): WebinarEmail {
  const text = paragraphs.map(toText).join('\n\n') + (button ? `\n\n${button.label}: ${button.href}` : '') + textFooter;
  return { to, subject, text, html: shell(paragraphs, button), sendAt };
}

export function confirmationEmail(s: Pick<WebinarSignup, 'name' | 'email' | 'business' | 'question'>): WebinarEmail {
  const q = s.question
    ? `You asked: "${esc(s.question)}". I've added it to my list, so I'll cover it live or answer it right after.`
    : `If there's one thing you want answered live, just reply to this email and I'll fit it in.`;
  return mail(s.email, `You're in: free ads webinar, ${WEBINAR.whenShort}`, [
    `Hi ${esc(first(s.name))},`,
    `Thanks for signing up${s.business ? ` for ${esc(s.business)}` : ''}. You have a seat at <strong>${esc(WEBINAR.title)}</strong>, ${esc(WEBINAR.whenLabel)}, ${esc(WEBINAR.where)}.`,
    `In one hour I'll set up ads live in a real Calgary business's ad account: picking the goal and budget, building a Google Search campaign, a Facebook and Instagram ad, and the tracking that tells you what's working. You'll leave with a launch checklist you can use on your own business.`,
    q,
    `Your join link is <a href="${WEBINAR.liveUrl}">${WEBINAR.liveUrl.replace('https://', '')}</a>. I'll send a reminder the day before and again an hour before. <a href="${esc(googleCalendarUrl())}">Add it to Google Calendar</a>.`,
    `Know another Calgary owner who'd get something out of this? Forward this email, or send them <a href="${WEBINAR.pageUrl}?via=friend">${WEBINAR.pageUrl.replace('https://', '')}</a>. It's free for them too.`,
    `See you there,<br>Aldo Ortiz<br>Arctos Launchpad and CalgaryWatch`,
  ], { label: 'Save the join link', href: WEBINAR.liveUrl });
}

export function reminderDayBefore(s: Pick<WebinarSignup, 'name' | 'email'>): WebinarEmail {
  const sendAt = new Date(Date.parse(WEBINAR.start) - 24 * 3_600_000).toISOString();
  return mail(s.email, `Tomorrow at noon: setting up ads live`, [
    `Hi ${esc(first(s.name))},`,
    `Quick reminder: the free ads webinar is tomorrow, ${esc(WEBINAR.whenLabel)}.`,
    `To get the most out of it, have your Google and Meta (Facebook) logins handy if you have them, and think of the one service or product you'd most like more customers for. We'll use that as your example while I build mine.`,
    `Join here: <a href="${WEBINAR.liveUrl}">${WEBINAR.liveUrl.replace('https://', '')}</a>`,
    `Something came up? No problem. The session isn't recorded, but reply to this email and I'll set up a short one on one call to walk you through the basics for your business.`,
    `Aldo`,
  ], { label: 'Join link', href: WEBINAR.liveUrl }, sendAt);
}

export function reminderHourBefore(s: Pick<WebinarSignup, 'name' | 'email'>): WebinarEmail {
  const sendAt = new Date(Date.parse(WEBINAR.start) - 60 * 60_000).toISOString();
  return mail(s.email, `Starting in one hour: free ads webinar`, [
    `Hi ${esc(first(s.name))},`,
    `We start in an hour, at noon Calgary time. The room opens 15 minutes early.`,
    `<a href="${WEBINAR.liveUrl}">Join the webinar</a>`,
    `Aldo`,
  ], { label: 'Join now', href: WEBINAR.liveUrl }, sendAt);
}

/**
 * The day-after note: a one on one rundown offer (the session is not recorded), then one paid next step.
 * No promised results; ad spend is always paid by the business to Google/Meta.
 */
export function followupEmail(s: Pick<WebinarSignup, 'name' | 'email' | 'business' | 'budget'>): WebinarEmail {
  const sendAt = new Date(Date.parse(WEBINAR.end) + 22 * 3_600_000).toISOString();
  const fresh = s.budget === 'Not spending on ads yet' || s.budget === 'Not sure yet';
  return mail(s.email, `After the ads session: a one on one rundown`, [
    `Hi ${esc(first(s.name))},`,
    `Thanks for signing up for yesterday's ads session. We didn't record it, so whether you watched live or not, I'd be glad to meet one on one and give you a basic rundown for your business, so you can see if ads are a good fit. We don't take on every business, so that call is where we find out if yours would actually benefit.`,
    fresh
      ? `If you'd rather not build your first campaign alone, we can do it with you. <strong>Ads Launch, $349 one time:</strong> we set up one Google Search or Facebook and Instagram campaign in your own account, connect the tracking so you can see calls and enquiries, and check it with you two weeks in. Your ad budget stays yours and is paid straight to Google or Meta.`
      : `Since you're already running ads, the quickest win is usually a second pair of eyes. <strong>Ads Tune-up, $349 one time:</strong> we go through your current campaigns, fix targeting, keywords and tracking, and walk you through what changed. Your ad budget stays yours and is paid straight to Google or Meta.`,
    `If you want us to keep an eye on it after that, monthly care is $99 a month: we check it weekly, adjust, and send you a short plain-English note. Cancel any time.`,
    `Attendees who book before January 15 get the setup for $299. Just reply "ads" and tell me a good time to talk${s.business ? ` about ${esc(s.business)}` : ''}.`,
    `Aldo Ortiz<br>Arctos Launchpad`,
    `P.S. If the ads are the easy part and it's the posts, newsletter and website updates that keep slipping, our Online Assistant plan handles those for you from $199 a month (you approve everything, month to month). Just reply "assistant".`,
  ], undefined, sendAt);
}

export function adminAlertEmail(rows: WebinarSignup[], to: string[], total: number): { to: string[]; subject: string; text: string; html: string } {
  const line = (r: WebinarSignup) =>
    `${r.name} · ${r.business} · ${r.email}${r.website ? ` · ${r.website}` : ''}\n  ${r.industry} · ${r.budget} · ads: ${r.adUse.join(', ')}${r.question ? `\n  Q: ${r.question}` : ''}${r.via ? `\n  via ${r.via}` : ''}`;
  const text = `${rows.length} new sign-up${rows.length === 1 ? '' : 's'} for the ads webinar (${total} total).\n\n${rows.map(line).join('\n\n')}\n\nAll sign-ups: https://calgarywatch.ca/admin?section=partners (Webinar sign-ups).`;
  return {
    to,
    subject: `Ads webinar: ${rows.length} new sign-up${rows.length === 1 ? '' : 's'} (${total} total)`,
    text,
    html: `<pre style="font:14px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap">${esc(text)}</pre>`,
  };
}
