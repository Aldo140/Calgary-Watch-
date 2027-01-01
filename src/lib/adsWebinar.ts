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

import { calgaryDateTimeFormat } from './calgaryTz';
import { noticeDate, noticeTime } from './claimApprovalEmail';
import type { NoticeBlock, NoticeSpec, Rich } from '../../scripts/digest/paper/notices';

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
//
// Each email is a notice-register NoticeSpec (plain data; this module is also
// in the web bundle, so the kit is a type-only import). scripts/webinar/send-emails.ts
// renders it with scripts/digest/paper/notices.ts: webinar cover, calendar ticket,
// desk seal, all as inline cid attachments; the confirmation also carries the
// .ics file for Apple and Outlook calendars.

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const first = (name: string) => clean(name, 80).split(' ')[0] || 'there';

/** Sender identity for the footer (CASL): the webinar is run by Arctos Launchpad with CalgaryWatch. */
export const WEBINAR_BRANDING = {
  senderName: 'Arctos Launchpad and CalgaryWatch',
  mailingAddress: WEBINAR.mailingAddress,
  supportEmail: 'aldo@calgarywatch.ca',
  origin: 'https://calgarywatch.ca',
} as const;

export type WebinarEmail = { to: string; subject: string; spec: NoticeSpec; sendAt?: string; /** Attach icsFile() (the confirmation). */ ics?: boolean };

const startMs = () => Date.parse(WEBINAR.start);
const part = (opts: Intl.DateTimeFormatOptions) => calgaryDateTimeFormat('en-CA', opts).format(startMs()).replace(/\.$/, '');
/** "noon", or "2:30 pm". */
const startWord = () => { const t = noticeTime(startMs()); return t === '12:00 pm' ? 'noon' : t; };
const liveBare = WEBINAR.liveUrl.replace('https://', '');

/** The session ticket every email but the follow-up carries. */
function session(links: boolean): NoticeBlock[] {
  const when = (WEBINAR.whenLabel.split(' · ')[1] ?? WEBINAR.whenLabel).replace(/\s*\((Calgary time)\)/, ', $1');
  return [
    {
      type: 'calendar', weekday: part({ weekday: 'short' }), day: part({ day: 'numeric' }), month: part({ month: 'short' }),
      title: WEBINAR.title, when, where: `${WEBINAR.where} · with ${WEBINAR.host}`,
      links: links ? [{ label: 'Add to Google Calendar', href: googleCalendarUrl() }] : undefined,
      linkNote: links ? 'open the attached .ics for Apple or Outlook' : undefined,
    },
  ];
}

function spec(s: Pick<WebinarSignup, 'email'>, o: Omit<NoticeSpec, 'kind' | 'desk' | 'date' | 'footer' | 'signoff' | 'textSignature'>, sendAt?: string): NoticeSpec {
  return {
    kind: 'webinar',
    desk: 'Advertising',
    date: noticeDate(sendAt ? Date.parse(sendAt) : Date.now()),
    ...o,
    signoff: { head: 'Questions? Just reply.', body: 'A real person reads every reply, usually within a working day.', sig: 'Aldo Ortiz, Arctos Launchpad' },
    textSignature: ['Aldo Ortiz', 'Arctos Launchpad and CalgaryWatch'],
    footer: {
      why: `You are getting this because you signed up at calgarywatch.ca/ads-webinar for ${WEBINAR.title}, a free live session. Reply "stop" and you will not hear from us again.`,
      links: 'privacy',
      recipient: s.email,
    },
  };
}

export function confirmationEmail(s: Pick<WebinarSignup, 'name' | 'email' | 'business' | 'question'>): WebinarEmail {
  const subject = `You're in: free ads webinar, ${WEBINAR.whenShort}`;
  const day = part({ weekday: 'long' });
  return {
    to: s.email, subject, ics: true,
    spec: spec(s, {
      subject,
      preheader: `${WEBINAR.whenLabel}, ${WEBINAR.where}. Add it to your calendar.`,
      status: 'received',
      stamp: 'Your seat is saved',
      title: `You’re in. ${day} at ${startWord()}, we set up ads live.`,
      body: [`Thanks for signing up${s.business ? ` for ${s.business}` : ''}, ${first(s.name)}. One hour, a real Calgary business’s ad account, and a launch checklist you can use on your own.`],
      blocks: [
        ...session(true),
        s.question
          ? { type: 'kv', pairs: [['You asked', [{ b: `“${s.question}”` }, ' I’ll cover it live or answer it right after.']]] }
          : { type: 'para', text: 'If there’s one thing you want answered live, just reply to this email and I’ll fit it in.' },
      ],
      cta: { label: 'Save the join link', href: WEBINAR.liveUrl },
      ctaNote: [['Reminders come the day before and an hour before. Join link: ', { a: liveBare, href: WEBINAR.liveUrl }]],
    }),
  };
}

export function reminderDayBefore(s: Pick<WebinarSignup, 'name' | 'email'>): WebinarEmail {
  const sendAt = new Date(startMs() - 24 * 3_600_000).toISOString();
  const subject = `Tomorrow at ${startWord()}: setting up ads live`;
  return {
    to: s.email, subject, sendAt,
    spec: spec(s, {
      subject,
      preheader: 'Have your logins handy and pick one thing to sell.',
      status: 'reminder',
      stamp: `Tomorrow · ${noticeDate(startMs())}`,
      title: `Tomorrow at ${startWord()}, we set up ads live.`,
      blocks: [
        ...session(false),
        { type: 'heading', text: 'To get the most out of it', level: 3 },
        {
          type: 'steps', steps: [
            { title: 'Have your logins handy', body: 'Google and Meta (Facebook), if you have them.' },
            { title: 'Pick one thing to sell', body: 'The one service or product you’d most like more customers for. We’ll use it as your example while I build mine.' },
          ],
        },
      ],
      cta: { label: 'Open the join link', href: WEBINAR.liveUrl },
      smallPrint: ['Something came up? The session isn’t recorded, but reply to this email and I’ll set up a short one on one call to walk you through the basics for your business.'],
    }, sendAt),
  };
}

export function reminderHourBefore(s: Pick<WebinarSignup, 'name' | 'email'>): WebinarEmail {
  const sendAt = new Date(startMs() - 60 * 60_000).toISOString();
  const subject = 'Starting in one hour: free ads webinar';
  const opens = noticeTime(startMs() - WEBINAR.doorsOpenMs);
  return {
    to: s.email, subject, sendAt,
    spec: spec(s, {
      subject,
      preheader: `The room opens at ${opens}, Calgary time.`,
      status: 'reminder',
      stamp: 'Starts in one hour',
      title: `We start at ${startWord()}. The room opens at ${opens.replace(/ [ap]m$/, '')}.`,
      blocks: session(false),
      cta: { label: 'Join now', href: WEBINAR.liveUrl },
      ctaNote: [['Join link: ', { a: liveBare, href: WEBINAR.liveUrl }, ...(/Google Meet/.test(WEBINAR.where) ? ['. Google Meet opens in your browser; no download needed.'] : [])]],
    }, sendAt),
  };
}

/**
 * The day-after note: a one on one rundown offer (the session is not recorded), then one paid next step.
 * No promised results; ad spend is always paid by the business to Google/Meta.
 * Status "Follow-up", not "Replay": there is no recording to link.
 */
export function followupEmail(s: Pick<WebinarSignup, 'name' | 'email' | 'business' | 'budget'>): WebinarEmail {
  const sendAt = new Date(Date.parse(WEBINAR.end) + 22 * 3_600_000).toISOString();
  const fresh = s.budget === 'Not spending on ads yet' || s.budget === 'Not sure yet';
  const subject = 'After the ads session: a one on one rundown';
  const offer: [string, Rich] = fresh
    ? ['Ads Launch', [{ b: '$349 one time.' }, ' We set up one Google Search or Facebook and Instagram campaign in your own account, connect the tracking, and check it with you two weeks in.']]
    : ['Ads Tune-up', [{ b: '$349 one time.' }, ' We go through your current campaigns, fix targeting, keywords and tracking, and walk you through what changed.']];
  return {
    to: s.email, subject, sendAt,
    spec: spec(s, {
      subject,
      preheader: 'A basic rundown for your business, so you can see if ads are a good fit.',
      status: 'follow-up',
      stamp: noticeDate(Date.parse(sendAt)),
      title: 'We didn’t record it, so let’s do a one on one rundown.',
      body: [`Thanks for signing up for yesterday’s session, ${first(s.name)}. Whether you watched live or not, I’d be glad to meet and give you a basic rundown for your business, so you can see if ads are a good fit.`],
      pairs: [
        offer,
        ['Monthly care', [{ b: '$99 a month.' }, ' Checked weekly and adjusted, with a short plain-English note. Cancel any time.']],
        ['If you attended', [{ b: '$299 setup' }, ' when you book before January 15.']],
      ],
      cta: { label: 'Reply “ads” to book a time', href: `mailto:${WEBINAR_BRANDING.supportEmail}?subject=ads`, ariaLabel: `Reply “ads” to book a time${s.business ? ` to talk about ${s.business}` : ''}` },
      smallPrint: [
        'Your ad budget is always yours, paid straight to Google or Meta. We don’t take on every business; the call is where we find out.',
        'P.S. If the ads are the easy part and it’s the posts, newsletter and website updates that keep slipping, our Online Assistant plan handles those for you from $199 a month (you approve everything, month to month). Just reply “assistant”.',
      ],
    }, sendAt),
  };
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
