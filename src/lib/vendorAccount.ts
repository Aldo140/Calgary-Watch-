/**
 * Vendor accounts: anyone who applies to sell at a market gets a free vendor
 * account. Their business details are saved once (vendor_profiles/{uid},
 * private to them) so every later application is prefilled, and the vendor
 * desk at /vendor finds upcoming market days that fit the dates they're free.
 *
 * Also the emails scripts/markets/notify-vendor-applications.ts sends for each
 * new application: a confirmation to the vendor and an alert to CalgaryWatch.
 *
 * Pure, so the rules are tested without Firestore or Resend.
 */
import { subjectLine } from './emailSubject';
import type { Market, MarketOccurrence } from '../types/discovery';
import { MARKET_TYPES, dayKey, isIndoor } from './marketDays';
import { VENDOR_CATEGORIES, type ApplicationDraft, type VendorApplication } from './markets';
import { noticeDate, noticeStamp } from './claimApprovalEmail';
import type { NoticeSpec, Rich } from '../../scripts/digest/paper/notices';

export const VENDOR_PROFILES = 'vendor_profiles';
export const VENDOR_DESK_PATH = '/vendor';

/** Field limits, the same numbers firestore.rules enforces on vendor_profiles. */
export const PROFILE_LIMITS = {
  businessName: 120, category: 60, description: 1200, website: 300, instagram: 80, contactName: 80, email: 160, phone: 40,
} as const;
export const PROFILE_FIELDS = ['businessName', 'category', 'description', 'website', 'instagram', 'contactName', 'email', 'phone', 'updatedAt'] as const;

export interface VendorProfile {
  businessName: string;
  category: string;
  description: string;
  website: string;
  instagram: string;
  contactName: string;
  email: string;
  phone: string;
  updatedAt: number;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

/** A tidy profile from whatever the form held: trimmed, capped, @ taken off the handle, email lower-cased. */
export function cleanProfile(p: Omit<VendorProfile, 'updatedAt'>, now: number): VendorProfile {
  const L = PROFILE_LIMITS;
  return {
    businessName: p.businessName.trim().slice(0, L.businessName),
    category: (VENDOR_CATEGORIES as readonly string[]).includes(p.category) ? p.category : '',
    description: p.description.trim().slice(0, L.description),
    website: p.website.trim().slice(0, L.website),
    instagram: p.instagram.trim().replace(/^@/, '').slice(0, L.instagram),
    contactName: p.contactName.trim().slice(0, L.contactName),
    email: p.email.trim().toLowerCase().slice(0, L.email),
    phone: p.phone.trim().slice(0, L.phone),
    updatedAt: now,
  };
}

/** What's wrong with a profile, in words for the vendor; '' when it can be saved. Mirrors firestore.rules. */
export function vendorProfileProblem(p: Partial<VendorProfile>): string {
  const keys = Object.keys(p);
  if (keys.some((k) => !(PROFILE_FIELDS as readonly string[]).includes(k))) return 'That profile has a field we don’t keep.';
  for (const k of PROFILE_FIELDS) {
    if (k === 'updatedAt') { if (typeof p.updatedAt !== 'number') return 'That profile is missing its date.'; continue; }
    const v = p[k];
    if (typeof v !== 'string') return 'That profile is missing a field.';
    if (v.length > PROFILE_LIMITS[k]) return `Keep ${LABELS[k]} under ${PROFILE_LIMITS[k]} characters.`;
  }
  if (p.businessName!.trim().length < 2) return 'Add your business name.';
  if (p.category && !(VENDOR_CATEGORIES as readonly string[]).includes(p.category)) return 'Choose what you sell from the list.';
  if (p.email && !EMAIL.test(p.email)) return 'That email doesn’t look right.';
  return '';
}

const LABELS: Record<Exclude<typeof PROFILE_FIELDS[number], 'updatedAt'>, string> = {
  businessName: 'the business name', category: 'the category', description: 'what you sell', website: 'the website', instagram: 'the Instagram handle',
  contactName: 'your name', email: 'the email', phone: 'the phone number',
};

export function profileFromDraft(d: ApplicationDraft, now: number): VendorProfile {
  return cleanProfile(d, now);
}

/** An application form prefilled from a saved profile. The dates and the consent tick are always asked fresh. */
export function draftFromProfile(p: Partial<VendorProfile> | null | undefined, fallback: { name?: string | null; email?: string | null } = {}): ApplicationDraft {
  return {
    businessName: p?.businessName ?? '', category: p?.category ?? '', description: p?.description ?? '', website: p?.website ?? '', instagram: p?.instagram ?? '',
    contactName: p?.contactName || fallback.name || '', email: p?.email || fallback.email || '', phone: p?.phone ?? '', availability: '', agree: false,
  };
}

// ---------------------------------------------------------------------------
// Find markets: upcoming market days that fit the dates a vendor is free.

/** Calgary calendar day ("2027-01-09") of an instant. */
export function calgaryDay(iso: string | number | Date): string {
  return dayKey.format(new Date(iso));
}
/** 0 Sunday … 6 Saturday, for a Calgary day key. */
export const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const monthEnd = (day: string) => {
  const [y, m] = day.split('-').map(Number);
  return `${day.slice(0, 7)}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
};

export type DatePreset = 'weekends-this-month' | 'weekends-next-month' | 'next-30' | 'next-90' | 'custom';
export const DATE_PRESETS: { id: DatePreset; label: string }[] = [
  { id: 'weekends-this-month', label: 'Weekends this month' },
  { id: 'weekends-next-month', label: 'Weekends next month' },
  { id: 'next-30', label: 'Next 30 days' },
  { id: 'next-90', label: 'Next 3 months' },
  { id: 'custom', label: 'Pick dates' },
];

export interface MarketFitFilter {
  /** First and last Calgary day, inclusive ("2027-01-01"). */
  from: string;
  to: string;
  /** Weekdays the vendor can do (0 Sunday … 6 Saturday). Empty means any day. */
  days: number[];
  /** An id from MARKET_TYPES, or '' for every market. */
  type: string;
  indoorOnly: boolean;
  /** The vendor's category, to put markets that suit it first. */
  category: string;
}

/** The window and weekdays a preset stands for, from today in Calgary. */
export function presetRange(preset: Exclude<DatePreset, 'custom'>, now: Date): Pick<MarketFitFilter, 'from' | 'to' | 'days'> {
  const today = calgaryDay(now);
  if (preset === 'weekends-this-month') return { from: today, to: monthEnd(today), days: [0, 6] };
  if (preset === 'weekends-next-month') {
    const first = addDays(monthEnd(today), 1);
    return { from: first, to: monthEnd(first), days: [0, 6] };
  }
  return { from: today, to: addDays(today, preset === 'next-30' ? 29 : 89), days: [] };
}

const FOOD = new Set(['Produce', 'Baked goods', 'Meat and fish', 'Dairy and eggs', 'Prepared food', 'Drinks']);
const MAKER = new Set(['Crafts and makers', 'Health and beauty', 'Flowers and plants']);

/**
 * Whether a market's own description suits what a vendor sells: food sellers
 * at farmers' and public markets, makers at makers' and holiday markets. A hint
 * for ordering, never a promise the market has room.
 */
export function suitsCategory(market: Pick<Market, 'tags' | 'amenities' | 'categories'>, category: string): boolean {
  const text = [...market.tags, ...market.amenities, ...market.categories].join(' ').toLowerCase();
  if (FOOD.has(category)) return /farmers|public market|food/.test(text);
  if (MAKER.has(category)) return /makers|artisan|artists|craft|holiday|christmas|arts/.test(text);
  return false;
}

export interface MarketDayFit {
  market: Market;
  occurrence: MarketOccurrence;
  day: string;
  suits: boolean;
}

/**
 * Upcoming, not-cancelled market days inside the filter, soonest first, with
 * the markets that suit the vendor's category ahead on the same day.
 */
export function marketDaysFor(markets: readonly Market[], occurrences: readonly MarketOccurrence[], f: MarketFitFilter, now: Date): MarketDayFit[] {
  const type = f.type ? MARKET_TYPES.find((t) => t.id === f.type) : undefined;
  const byId = new Map(markets.filter((m) => (!type || type.test(m)) && (!f.indoorOnly || isIndoor(m))).map((m) => [m.id, m]));
  const days = new Set(f.days);
  const out: MarketDayFit[] = [];
  for (const o of occurrences) {
    const market = byId.get(o.marketId);
    if (!market || o.cancelled || Date.parse(o.end) <= now.getTime()) continue;
    const day = calgaryDay(o.start);
    if (day < f.from || day > f.to) continue;
    if (days.size && !days.has(weekdayOf(day))) continue;
    out.push({ market, occurrence: o, day, suits: !!f.category && suitsCategory(market, f.category) });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || Number(b.suits) - Number(a.suits) || Date.parse(a.occurrence.start) - Date.parse(b.occurrence.start));
}

/** Markets that pass the type filters but hold no dates in the window: still worth an application. */
export function marketsWithoutDays(markets: readonly Market[], fits: readonly MarketDayFit[], f: Pick<MarketFitFilter, 'type' | 'indoorOnly'>): Market[] {
  const type = f.type ? MARKET_TYPES.find((t) => t.id === f.type) : undefined;
  const has = new Set(fits.map((x) => x.market.id));
  return markets.filter((m) => !has.has(m.id) && (!type || type.test(m)) && (!f.indoorOnly || isIndoor(m))).sort((a, b) => a.title.localeCompare(b.title));
}

// ---------------------------------------------------------------------------
// Emails for new applications (sent hourly by scripts/markets/notify-vendor-applications.ts).

/**
 * Applications made before this went live are never mailed: the seven sent
 * before vendor accounts existed would otherwise get a confirmation weeks late.
 */
export const VENDOR_MAIL_START = Date.parse('2027-01-01T06:00:00Z');
/** Past this age an application is history, not news: never mailed. */
export const VENDOR_MAIL_LOOKBACK_MS = 14 * 86_400_000;

export type ApplicationMailState = Pick<VendorApplication, 'createdAt'> & { confirmationSentAt?: number; confirmationStatus?: string; adminAlertedAt?: number; adminAlertStatus?: string };

export function needsConfirmation(a: ApplicationMailState, now: number): boolean {
  return a.createdAt >= VENDOR_MAIL_START && now - a.createdAt <= VENDOR_MAIL_LOOKBACK_MS && !a.confirmationSentAt && !a.confirmationStatus;
}
export function needsAdminAlert(a: ApplicationMailState, now: number): boolean {
  return a.createdAt >= VENDOR_MAIL_START && now - a.createdAt <= VENDOR_MAIL_LOOKBACK_MS && !a.adminAlertedAt && !a.adminAlertStatus;
}

const SITE = 'https://calgarywatch.ca';
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export interface ApplicationContext {
  /** Someone runs the market's CalgaryWatch page (an approved claim), so it reaches them in Market HQ. */
  hasOrganizer: boolean;
  /** The market's own page, for the vendor to apply there too. */
  marketUrl?: string;
  marketPath?: string;
}

/**
 * The confirmation a vendor gets for an application: a notice-register receipt
 * (NoticeSpec, rendered by scripts/digest/paper/notices.ts with the
 * vendor-receipt cover). Short, plain, no promises about the outcome. The
 * reference is the application's document id, so a reply can be matched.
 */
export function vendorConfirmationEmail(
  a: Pick<VendorApplication, 'contactName' | 'businessName' | 'marketTitle'> & Partial<Pick<VendorApplication, 'email' | 'availability' | 'createdAt'>>,
  ctx: ApplicationContext,
  opts: { reference?: string; now?: number } = {},
): { subject: string; spec: NoticeSpec } {
  const first = a.contactName.trim().split(/\s+/)[0] || 'there';
  const next: Rich = ctx.hasOrganizer
    ? `Thanks, ${first}. ${a.marketTitle}’s organizer reviews applications on CalgaryWatch and will reply to this address. If you’re approved, ${a.businessName} shows up in their lineup so shoppers know you’ll be there.`
    : [
      `Thanks, ${first}. ${a.marketTitle}’s organizer doesn’t run their CalgaryWatch page yet, so we’ll pass your application on to them ourselves.`,
      ...(ctx.marketUrl ? [' To be safe, it’s worth applying through their own site too: ', { a: ctx.marketUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''), href: ctx.marketUrl }, '.'] : []),
    ];
  const dates = (a.availability ?? '').replace(/\s+/g, ' ').trim();
  const subject = subjectLine(`We got your application for ${a.marketTitle}`);
  const spec: NoticeSpec = {
    kind: 'vendor',
    subject,
    preheader: `${a.businessName} for ${a.marketTitle}. Your free vendor account is set up too.`,
    desk: 'For vendors',
    date: noticeDate(opts.now ?? Date.now()),
    status: 'received',
    stamp: typeof a.createdAt === 'number' ? noticeStamp(a.createdAt) : undefined,
    title: `We’ve got your application for ${a.marketTitle}.`,
    body: [next],
    pairs: [
      ['Business', a.businessName],
      ['Market', a.marketTitle],
      ...(dates ? [['Your dates', dates.length > 140 ? `${dates.slice(0, 139)}…` : dates] as [string, string]] : []),
      ...(opts.reference ? [['Reference', [{ mono: opts.reference }]] as [string, Rich]] : []),
    ],
    monoKeys: ['Reference'],
    blocks: [
      {
        type: 'track', label: 'Where it stands', cells: ctx.hasOrganizer
          ? [{ state: 'Done', text: 'Sent to us' }, { state: 'Now', text: 'With the organizer' }, { state: 'Next', text: 'Their reply' }]
          : [{ state: 'Done', text: 'Sent to us' }, { state: 'Now', text: 'We pass it on' }, { state: 'Next', text: 'Their reply' }],
      },
      { type: 'para', text: 'Your free vendor account is set up too. Your details are saved, so you can find other upcoming market days that fit your dates and apply with one tap.' },
    ],
    cta: { label: 'Open your vendor account', href: `${SITE}${VENDOR_DESK_PATH}` },
    smallPrint: opts.reference ? ['Writing about another application? Quote its reference so we find it fast.'] : undefined,
    footer: {
      why: `This is a service email about your vendor application for ${a.marketTitle}. You get it whether or not you're on any of our lists.`,
      links: 'service',
      recipient: a.email,
    },
  };
  return { subject, spec };
}

export type AlertRow = Pick<VendorApplication, 'marketTitle' | 'businessName' | 'category' | 'description' | 'contactName' | 'email' | 'phone' | 'website' | 'instagram' | 'availability' | 'createdAt'> & ApplicationContext;

/** One email to CalgaryWatch per run, listing every new application. Unclaimed markets are called out: nobody else sees those. */
export function vendorAdminAlertEmail(rows: readonly AlertRow[]): { subject: string; text: string; html: string } {
  const orphan = rows.filter((r) => !r.hasOrganizer).length;
  const subject = subjectLine(`[CalgaryWatch] ${rows.length} new vendor application${rows.length === 1 ? '' : 's'}${rows.length === 1 ? `: ${rows[0].businessName} for ${rows[0].marketTitle}` : ''}${orphan ? ` (${orphan} with no organizer)` : ''}`);
  const block = (r: AlertRow) => [
    `${r.businessName} → ${r.marketTitle}`,
    r.hasOrganizer ? 'Organizer runs this market on CalgaryWatch: they see it in Market HQ.' : 'NO ORGANIZER on CalgaryWatch: nobody else sees this. Forward it to the market, or invite them to claim.',
    `${r.category || 'No category'} · ${r.description.slice(0, 300)}`,
    `${r.contactName} · ${r.email}${r.phone ? ` · ${r.phone}` : ''}`,
    ...(r.website || r.instagram ? [[r.website, r.instagram ? `@${r.instagram}` : ''].filter(Boolean).join(' · ')] : []),
    ...(r.availability ? [`Dates: ${r.availability.slice(0, 300)}`] : []),
    ...(r.marketUrl ? [`Market's site: ${r.marketUrl}`] : []),
    ...(r.marketPath ? [`${SITE}${r.marketPath}`] : []),
  ];
  const text = [...rows.flatMap((r) => [...block(r), '']), `The vendor got a confirmation email. Review in /admin: ${SITE}/admin`].join('\n');
  const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#14213d">${rows.map((r) => {
    const [head, ...rest] = block(r);
    return `<div style="margin:0 0 18px;padding:12px 14px;border-left:4px solid ${r.hasOrganizer ? '#1554d1' : '#d8433f'};background:#f6f7fb"><strong>${esc(head)}</strong><br>${rest.map(esc).join('<br>')}</div>`;
  }).join('')}<p>The vendor got a confirmation email. <a href="${SITE}/admin">Review in /admin</a></p></div>`;
  return { subject, text, html };
}
