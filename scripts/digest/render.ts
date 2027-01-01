/**
 * Calgary Watch: the weekly emails (Monday brief, welcome, Thursday picks,
 * "Your week"), set as one paper with two sections.
 *
 * ── The design (emailv4/DIRECTION.md, approved by Aldo) ────────────────────
 * What a reader signed up for decides which section of the paper lands in
 * their inbox. The Monday brief is the paper of record: cool paper, condensed
 * headlines, ink and navy, the envelope cover, no yellow slabs or photos.
 * Thursday picks are the weekend section: warm paper, the yellow flag, a night
 * cover carrying the headline, tickets. "Your week" is the whole paper,
 * folded in the middle. The register is a rendering input only: it never
 * changes which facts are shown, only how they are set.
 *
 * Everything is composed from the shared kit in ./paper (table HTML, inline
 * styles, one <style> block for dark mode, forced colours, mobile and 200%
 * zoom). Images are only ever inline `cid:` parts: `digestImages(html)` in
 * art.ts returns exactly the parts the HTML references.
 *
 * ── Honesty ────────────────────────────────────────────────────────────────
 * Every number printed comes from a real field (summary counts, day buckets,
 * measured distances, pick titles and times, the reader's own settings). A
 * module whose field is missing is left out; nothing falls back to an
 * estimate. 311/open-data rows are pinned at the community centre, so they
 * never get a metre distance, only "in your community".
 *
 * Every message is rendered twice, HTML and plain text, in the same order
 * (A11Y.md plain-text spec): 72-column lines, `Label: URL` links, units in
 * words, Title Case headings, no ASCII rules.
 */

import {
  DIGEST_CATEGORY_LABEL,
  digestSubject,
  displayAreaName,
  type DigestSummary,
  type ScoredIncident,
} from '../../src/lib/digest.js';
import {
  CONTRIBUTION_STYLE_COPY,
  contributionAppliesToScope,
  digestBodyPlainText,
  parseDigestBody,
  type DigestContribution,
  type DigestInlineToken,
} from '../../src/lib/digestPlanner.js';
import type { IncidentCategory } from '../../src/types/index.js';
import { englishList, eventsEmailMode, eventsIntro, eventsSubject } from '../../src/lib/eventsDigest.js';
import { interestLabel, pickDistance, type EventInterestId, type EventPicks, type PickItem } from '../../src/lib/eventPicks.js';
import { calgaryDateTimeFormat } from '../../src/lib/calgaryTz.js';
import { digestAngles, glanceWeekDays, weekDays, type DayCount } from '../../src/lib/digestInsights.js';
import { sunTimes } from '../../src/lib/sky.js';
import * as paper from './paper/index.js';
import { newLookRow, newLookText } from './newLook.js';
import type { PickFacts, WeatherData } from './paper/weather.js';
import { dressWarmIndex, weekendDays as forecastWeekend, WEEKDAY_LONG } from './paper/weather.js';
import { FORECAST_CREDIT, LICENCE_CREDIT, injectPlannerWeather, plannerDates, renderWeather, renderWeatherText, withWeatherCss } from './paper/weatherRender.js';
import {
  areaBars, blockLink, cornerCard, editorNote, glanceLabel, para, picksByDay, quietRunChip, usualRange, worthKnowing,
  type CornerChip,
} from './paper/digest.js';
import {
  combinedHeadline,
  combinedLead,
  combinedSubject,
  combinedSubline,
  COMBINED_FALLBACK,
  COMBINED_GOING_ONLY,
  COMBINED_HELLO,
  COMBINED_REASON,
  conditionsSentence,
  conditionsWord,
  leadParagraph,
  locationPrompt,
  longDayName,
  mondayDeck,
  mondayHeadline,
  picksDeck,
  quietRun,
  quietRunLabel,
  salutation,
  spell,
  spellCap,
  thursdayHeadline,
  usualSentence,
  WELCOME,
} from './copy.js';

// ── Shared tokens for other senders (alerts/render.ts reads these) ─────────
//
// PAGE here and PLATE in scripts/prepare-email-art.ts are both #06162F,
// exactly (a test asserts they agree): the legacy alert letterhead is plated
// on it. The paper emails use the kit tokens in ./paper/tokens.ts instead.
const C = {
  /** CalgaryWatch Live navy. Must equal PLATE in scripts/prepare-email-art.ts. */
  page: '#06162F',
  card: '#0E2242',
  rail: '#15305A',
  line: '#22406C',
  edge: '#2E5287',
  ink: '#F2EFE8',
  body: '#C9D6E4',
  soft: '#9DB2C9',
  bow: '#87DCE8',
  gold: '#FFDF4F',
  button: '#FFDF4F',
  buttonInk: '#06162F',
  blue: '#1554D1',
  coral: '#FF5A4E',
  paper: '#F2EFE8',
  white: '#FFFFFF',
} as const;

/** Shared with the alert email so every message reads as one product. */
export const EMAIL_TOKENS = C;
export const DISPLAY = "'Bricolage Grotesque','Helvetica Neue',Helvetica,Arial,sans-serif";
export const MONO = "'IBM Plex Mono','SF Mono',SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";
export const BODY = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,Helvetica,sans-serif";

export interface DigestBranding {
  /**
   * CASL requires a physical mailing address in every commercial message.
   * There is no default and no placeholder — see `assertBrandingComplete`.
   */
  mailingAddress: string;
  senderName: string;
  origin: string;
  supportEmail: string;
}

/**
 * Refuses to build an email that would be unlawful to send.
 *
 * Canada's Anti-Spam Legislation requires the sender to be identified, to give
 * a physical mailing address, and to offer a working unsubscribe. A missing or
 * placeholder address is a hard failure at render time, before a single
 * message is handed to the provider. (The kit footer repeats this check.)
 */
export function assertBrandingComplete(branding: DigestBranding): void {
  const missing: string[] = [];
  if (!branding.mailingAddress.trim()) missing.push('DIGEST_MAILING_ADDRESS');
  if (!branding.senderName.trim()) missing.push('DIGEST_SENDER_NAME');
  if (!branding.supportEmail.trim()) missing.push('DIGEST_SUPPORT_EMAIL');
  if (missing.length > 0) {
    throw new Error(
      `Refusing to send: CASL requires sender identification and a physical mailing `
      + `address in every commercial email. Missing: ${missing.join(', ')}.`,
    );
  }
  if (/YOUR_|EXAMPLE|TODO|CHANGEME/i.test(branding.mailingAddress)) {
    throw new Error(
      `Refusing to send: DIGEST_MAILING_ADDRESS is still a placeholder `
      + `(${JSON.stringify(branding.mailingAddress)}). CASL requires a real address.`,
    );
  }
}

/** Anything interpolated into HTML goes through here. Titles are user input. */
export function escapeHtml(value: string): string {
  return paper.esc(value);
}

// ── Dates, times and small facts ────────────────────────────────────────────

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function fmt(timestamp: number, opts: Intl.DateTimeFormatOptions): string {
  return calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', ...opts }).format(new Date(timestamp));
}

/** "7:30 pm", "8 pm". */
export function clock(t: number): string {
  const hour = Number(fmt(t, { hour: 'numeric', hour12: false })) % 24;
  const minute = Number(fmt(t, { minute: 'numeric' }));
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}${minute ? `:${String(minute).padStart(2, '0')}` : ''} ${hour < 12 ? 'am' : 'pm'}`;
}
/** "Monday, January 11" */
const longDate = (t: number) => fmt(t, { weekday: 'long', month: 'long', day: 'numeric' });
/** "January 11" */
const monthDay = (t: number) => fmt(t, { month: 'long', day: 'numeric' });
/** "Mon, Jan 4" */
const shortDate = (t: number) => fmt(t, { weekday: 'short', month: 'short', day: 'numeric' }).replace(/\./g, '');
/** "Jan 4" */
const shortMonthDay = (t: number) => fmt(t, { month: 'short', day: 'numeric' }).replace(/\./g, '');
/** "Sat" */
const weekdayShort = (t: number) => fmt(t, { weekday: 'short' }).replace(/\./g, '').slice(0, 3);
/** "August 2026" */
const monthYear = (t: number) => fmt(t, { month: 'long', year: 'numeric' });
/** 0-11 in Calgary time: picks the envelope grade. */
const calMonth = (t: number) => Number(fmt(t, { month: 'numeric' })) - 1;
const dateKey = (t: number) => fmt(t, { year: 'numeric', month: '2-digit', day: '2-digit' });

/** Whole Calgary calendar days from `a` to `b`. */
function daysBetween(a: number, b: number): number {
  const d = (t: number) => Date.parse(`${dateKey(t)}T12:00:00Z`);
  return Math.round((d(b) - d(a)) / DAY);
}

function nextWeekday(from: number, weekday: 'Mon' | 'Thu'): number {
  for (let i = 1; i <= 7; i += 1) {
    const t = from + i * DAY;
    if (weekdayShort(t) === weekday) return t;
  }
  return from + 7 * DAY;
}

/** Sunset and daylight for the cover caption, from sky.ts maths (no fetch). */
function skyCaption(at: number): { lead: string; rest?: string } | undefined {
  const today = sunTimes(new Date(at));
  if (!today) return undefined;
  const lastWeek = sunTimes(new Date(at - 7 * DAY));
  const mins = Math.round((today.set - today.rise) / 60_000);
  const daylight = `${Math.floor(mins / 60)} h ${mins % 60} min of daylight`;
  let change = '';
  if (lastWeek) {
    const diff = mins - Math.round((lastWeek.set - lastWeek.rise) / 60_000);
    if (diff !== 0) change = `, ${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'minute' : 'minutes'} ${diff > 0 ? 'more' : 'less'} than last ${longDayName(weekdayShort(at))}`;
  }
  return { lead: `Sunset tonight ${clock(today.set)}.`, rest: `${daylight}${change}.` };
}

const sunsetOn = (t: number): string | null => {
  const s = sunTimes(new Date(t));
  return s ? clock(s.set) : null;
};

const HONORIFIC = /^(dr|mr|mrs|ms|mx|prof|rev)\.?$/i;
/**
 * The name the greeting uses. Never an email address, never a lone initial,
 * and never a trailing full stop the greeting would double ("Dr..").
 * "Dr. Smith" stays "Dr. Smith" (QA round 2).
 */
function firstName(displayName: string | undefined): string {
  const words = (displayName ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length || words.some((w) => w.includes('@'))) return 'neighbour';
  const name = HONORIFIC.test(words[0]) && words[1] ? `${words[0].replace(/\.?$/, '.')} ${words[1]}` : words[0];
  const clean = name.replace(/[.,;:!]+$/, '');
  return clean.replace(/\./g, '').length >= 2 && clean.length <= 30 ? clean : 'neighbour';
}

/** "2026-W33" → "No. 33": the edition number. */
function issueNo(weekKey: string): string | undefined {
  const m = weekKey.match(/W(\d{1,2})$/);
  return m ? `No. ${Number(m[1])}` : undefined;
}

const areaOf = (summary: DigestSummary): string =>
  summary.scope !== 'city' && summary.areaName && summary.areaName !== 'your area' ? displayAreaName(summary.areaName) : '';

const maybeMask = (email?: string) => (email && email.includes('@') ? paper.maskEmail(email) : undefined);

// ── Reports ─────────────────────────────────────────────────────────────────

/** 311 / open-data rows sit at the community centre: never a metre distance for them. */
const CENTROID_SOURCES = new Set(['calgary_open_data', 'calgary_infrastructure', 'calgary_water_main_breaks']);
export const isCentroid = (item: ScoredIncident): boolean => CENTROID_SOURCES.has(String(item.incident.source_type ?? ''));
const measured = (item: ScoredIncident): number | null => (item.distanceM !== null && !isCentroid(item) ? item.distanceM : null);

function sourceLabel(item: ScoredIncident): string {
  const { incident } = item;
  if (incident.data_source === 'community') return 'A neighbour';
  return incident.source_name?.trim() || 'City of Calgary';
}

function partOfDay(t: number): string {
  const h = Number(fmt(t, { hour: 'numeric', hour12: false })) % 24;
  if (h < 5) return 'overnight';
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  if (h < 21) return 'evening';
  return 'night';
}

/** "A neighbour · 3 saw it too · came in Sat night" */
function reportMeta(item: ScoredIncident, withArea = false): string {
  const bits = [sourceLabel(item)];
  if (withArea && item.incident.neighborhood) bits.unshift(displayAreaName(item.incident.neighborhood));
  if (item.corroborations && item.corroborations > 0) bits.push(`${item.corroborations} ${item.corroborations === 1 ? 'neighbour' : 'neighbours'} saw it too`);
  const t = item.incident.timestamp;
  bits.push(item.contextOnly ? `came in ${shortMonthDay(t)}, before this week` : `came in ${weekdayShort(t)} ${partOfDay(t)}`);
  return bits.join(' · ');
}

const CATEGORY_WORD: Record<IncidentCategory, string> = { crime: 'Crime', traffic: 'Road', infrastructure: 'City', weather: 'Weather', emergency: 'Emergency' };
function categoryWord(item: ScoredIncident): string {
  const c = item.incident.category;
  if (c === 'infrastructure' && (item.incident.source_type === 'calgary_water_main_breaks' || /water/i.test(item.incident.title))) return 'Water';
  return CATEGORY_WORD[c] ?? 'Report';
}

const mapHref = (origin: string, item: ScoredIncident) => `${origin}/map?i=${encodeURIComponent(item.incident.id)}`;

function reportRowOptions(item: ScoredIncident, origin: string, summary: DigestSummary): paper.ReportRowOptions {
  const metres = summary.scope === 'home' ? measured(item) : null;
  const community = metres == null
    ? (summary.scope === 'home' ? 'In your community' : summary.scope === 'city' ? undefined : undefined)
    : undefined;
  return {
    category: item.incident.category as paper.CategoryKey,
    categoryLabel: categoryWord(item),
    title: item.incident.title,
    href: mapHref(origin, item),
    meta: reportMeta(item, summary.scope === 'city'),
    ...(metres != null ? { metres } : community ? { community } : {}),
  };
}

/** The measured week as Calgary days, a partial edge day with nothing in it dropped (7 columns, honestly). */
export function glanceDays(summary: DigestSummary): DayCount[] {
  return glanceWeekDays(summary);
}

function heatLevels(days: DayCount[]): (0 | 1 | 2 | 3)[] {
  const max = Math.max(0, ...days.map((d) => d.count));
  return days.map((d) => {
    if (!d.count) return 0;
    if (max >= 3 && d.count >= max * 0.85) return 3;
    if (max >= 2 && d.count >= max * 0.5) return 2;
    return 1;
  });
}

function rangeLabel(days: DayCount[]): string {
  if (!days.length) return '';
  return `${shortDate(days[0].start)} to ${shortDate(days[days.length - 1].start)}`;
}

/** "1 km" style figure for the quiet tile, parsed from the ring label. */
function ringFigure(ringLabel: string): { figure: string; unit?: string } | null {
  const m = /within (\d+(?:\.\d+)?) ?(km|m)\b/.exec(ringLabel);
  if (m) return { figure: m[1], unit: m[2] };
  return null;
}

const hasBaseline = (s: DigestSummary) => !s.widenedToCity && !(s.previousTotal === 0 && s.total === 0);
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

/** Distinct sources, officials first, neighbours last: "Calgary Police Service, 511 Alberta and your neighbours". */
function sourcesLine(items: ScoredIncident[]): string {
  const official = new Set<string>();
  let neighbours = false;
  for (const item of items) {
    if (item.incident.data_source === 'community') neighbours = true;
    else official.add(item.incident.source_name?.trim() || 'City of Calgary');
  }
  const all = [...official].slice(0, 3);
  if (neighbours) all.push('your neighbours');
  if (!all.length) return '';
  return all.length === 1 ? all[0] : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`;
}

// ── Editor's note (weekly_email_plans) ──────────────────────────────────────

function safeHref(url: string): string | null {
  try { paper.href(url); return url; } catch { return null; }
}

function noteInline(tokens: DigestInlineToken[]): string {
  return tokens.map((token) => {
    if (token.type === 'strong') return `<strong style="font-weight:800">${escapeHtml(token.text)}</strong>`;
    if (token.type === 'link') {
      const url = safeHref(token.url);
      return url ? `<a href="${paper.href(url)}" class="cw-lnk" style="color:#1554D1;font-weight:800;text-decoration:underline">${escapeHtml(token.text)}</a>` : escapeHtml(token.text);
    }
    return escapeHtml(token.text).replace(/\n/g, '<br>');
  }).join('');
}

function noteContent(body: string): string {
  return parseDigestBody(body).map((block) => {
    if (block.type === 'heading') return `<p class="cw-navy" style="margin:16px 0 0;font:800 18px/24px ${paper.FONT.display};color:#13213B">${noteInline(block.content)}</p>`;
    if (block.type === 'quote') return `<p class="cw-body" style="margin:14px 0 0;padding-left:14px;font:italic 400 17px/26px ${paper.FONT.body};color:#34425A">${noteInline(block.content)}</p>`;
    if (block.type === 'list') return `<ul style="margin:12px 0 0;padding-left:20px">${block.items.map((item) => `<li class="cw-body" style="margin:0 0 6px;color:#34425A">${noteInline(item)}</li>`).join('')}</ul>`;
    return `<p class="cw-body" style="margin:12px 0 0;color:#34425A">${noteInline(block.content)}</p>`;
  }).join('');
}

function noteRow(register: paper.Register, contribution: DigestContribution | undefined): string {
  if (!contribution?.body.trim()) return '';
  const copy = CONTRIBUTION_STYLE_COPY[contribution.style];
  const cta = contribution.ctaLabel?.trim() && contribution.ctaUrl?.trim() && safeHref(contribution.ctaUrl.trim())
    ? { label: contribution.ctaLabel.trim(), href: contribution.ctaUrl.trim() } : undefined;
  return paper.sectionRow({
    register, top: 28,
    inner: editorNote({
      register, style: contribution.style, label: copy.emailLabel,
      title: contribution.headline.trim() || copy.label,
      content: paper.raw(noteContent(contribution.body)),
      byline: contribution.byline?.trim() || undefined, cta,
    }),
  });
}

function noteText(contribution: DigestContribution | undefined): string[] {
  if (!contribution?.body.trim()) return [];
  const copy = CONTRIBUTION_STYLE_COPY[contribution.style];
  return [
    copy.emailLabel,
    contribution.headline.trim() || copy.label,
    '',
    paper.wrapText(digestBodyPlainText(contribution.body.trim())),
    ...(contribution.byline?.trim() ? ['', contribution.byline.trim()] : []),
    ...(contribution.ctaLabel?.trim() && contribution.ctaUrl?.trim() ? ['', paper.textLinkLine(contribution.ctaLabel.trim(), contribution.ctaUrl.trim())] : []),
    '',
  ];
}

// ── The Monday record: shared blocks ────────────────────────────────────────

export interface DigestOptions {
  summary: DigestSummary;
  displayName?: string;
  unsubscribeUrl: string;
  branding: DigestBranding;
  contribution?: DigestContribution;
  /** The one-time "new year, new look" hello (newLook.ts); the sender sets it from the week key. */
  newLook?: boolean;
  /** Fetched once per run (paper/weather.ts); undefined or a failed fetch = no weather, the email as before. */
  weather?: WeatherData | null;
  adminPreview?: boolean;
  /** Not on the Thursday list: offer it once. */
  offerThursday?: boolean;
  /** Topics the reader limited their Monday email to; empty = everything. */
  categories?: readonly IncidentCategory[];
  /** Reports per week for the three weeks before this one (oldest first), same ring. Omit when unknown. */
  usual?: readonly number[];
  /** `weeklyDigestOptInAt`: "Reading the Monday brief since August 2026". */
  readerSince?: number | null;
  /** The recipient address, shown masked in the footer ("Sent to v•••@…"). */
  recipient?: string;
}

interface Facts {
  days: DayCount[];
  closest: ScoredIncident | null;
  walkMin: number | null;
}

function factsFor(summary: DigestSummary): Facts {
  const days = glanceDays(summary);
  const closest = summary.scope === 'home'
    ? summary.highlights.filter((i) => !i.contextOnly && measured(i) != null).sort((a, b) => measured(a)! - measured(b)!)[0] ?? null
    : summary.scope === 'community' ? orderedHighlights(summary).find((i) => !i.contextOnly) ?? null : null;
  const walkMin = closest && measured(closest) != null ? Math.max(1, Math.round(measured(closest)! / 80)) : null;
  return { days, closest, walkMin };
}

function editionWord(summary: DigestSummary): string {
  if (summary.scope === 'city') return 'Calgary edition';
  const area = areaOf(summary);
  return area ? `${area} edition` : 'Home edition';
}

function recordMasthead(summary: DigestSummary, o: { chip: string; issue?: string; ears?: { left?: paper.Ear; right?: paper.Ear }; register: 'safety' | 'both'; tabs?: paper.Tab[] }): string {
  return paper.masthead({
    register: o.register, date: longDate(summary.until), edition: editionWord(summary),
    issue: o.issue, chip: o.chip, ears: o.ears, tabs: o.tabs,
  });
}

function leftEar(summary: DigestSummary, facts: Facts): paper.Ear {
  if (summary.quiet && summary.scope !== 'city') {
    const run = quietRun(facts.days).length;
    return { figure: String(run), label: run === 1 ? 'calm day' : 'calm days in a row' };
  }
  const label = summary.scope === 'city' ? 'reports city-wide' : summary.scope === 'community' ? `reports in ${areaOf(summary) || 'your area'}` : 'reports near home this week';
  return { figure: String(summary.total), label };
}

function glanceTiles(register: paper.Register, summary: DigestSummary, facts: Facts): paper.StatTile[] {
  const tiles: paper.StatTile[] = [];
  const where = summary.scope === 'city' ? 'reports across Calgary' : summary.scope === 'community' ? `reports in ${areaOf(summary) || 'your area'}` : 'reports near home';
  if (summary.quiet && summary.scope !== 'city') {
    tiles.push({ figure: String(quietRun(facts.days).length), label: `days with nothing ${summary.scope === 'community' ? `in ${areaOf(summary) || 'your area'}` : 'near home'}`, tone: 'navy' });
  } else {
    tiles.push({ figure: String(summary.total), label: where, tone: 'navy' });
  }
  if (hasBaseline(summary)) tiles.push({ figure: signed(summary.delta), label: 'on last week', tone: 'card' });
  const m = facts.closest ? measured(facts.closest) : null;
  if (summary.scope === 'home' && m != null && !summary.quiet) {
    const parts = paper.distanceParts(m).short.split(' ');
    tiles.push({ figure: parts[0], unit: parts[1], label: 'to the closest one', tone: 'tint' });
  } else if (summary.quiet && summary.scope === 'home') {
    const ring = ringFigure(summary.ringLabel);
    if (ring) tiles.push({ figure: ring.figure, unit: ring.unit, label: 'watched around home', tone: 'tint' });
  } else if (!summary.quiet) {
    const max = Math.max(0, ...facts.days.map((d) => d.count));
    const busiest = facts.days.filter((d) => d.count === max);
    if (max > 0 && busiest.length === 1) tiles.push({ figure: busiest[0].label, label: `the busiest day, with ${max}`, tone: 'tint' });
  }
  return tiles.slice(0, register === 'events' ? 3 : 3);
}

function usualBlock(summary: DigestSummary, usual: readonly number[] | undefined): string {
  if (!usual || usual.length !== 3 || usual.some((n) => !Number.isFinite(n) || n < 0)) return '';
  const low = Math.min(...usual);
  const high = Math.max(...usual);
  const city = summary.scope === 'city';
  return usualRange({
    title: `${city ? 'Calgary’s usual' : 'Your usual'}: ${low === high ? low : `${low} to ${high}`} a week`,
    sentence: usualSentence(summary.total, low, high, city),
    weeks: [
      { label: '3 wks ago', count: usual[0] },
      { label: '2 wks ago', count: usual[1] },
      { label: 'Last week', count: usual[2] },
      { label: 'This week', count: summary.total, current: true },
    ],
    low, high,
  });
}

function conditionsBlock(summary: DigestSummary, facts: Facts, usual?: readonly number[]): string {
  if (!facts.days.length) return '';
  const levels = heatLevels(facts.days);
  const where = summary.scope === 'city' ? 'across Calgary' : summary.scope === 'community' ? `in ${areaOf(summary) || 'your area'}` : 'near home';
  const chipLabel = quietRunLabel(facts.days);
  return paper.conditionsCard({
    label: `Conditions ${where} · past ${facts.days.length} days, not a forecast`,
    word: conditionsWord(summary, facts.days),
    sentence: conditionsSentence(summary, facts.days),
    days: facts.days.map((d, i) => ({ label: d.label, count: d.count, level: levels[i] })),
  }).replace(/<\/td><\/tr><\/table>$/, `${chipLabel ? quietRunChip(chipLabel) : ''}${usual ? usualBlock(summary, usual) : ''}</td></tr></table>`);
}

function glanceSection(register: paper.Register, summary: DigestSummary, facts: Facts, o: { title?: string; meta?: string; usual?: readonly number[]; id?: string; extra?: string; noTiles?: boolean }): string {
  const within = summary.scope === 'city' ? 'reports across the city' : summary.ringLabel.replace(/^within /, 'within ') + (summary.scope === 'home' ? ' of home' : '');
  const inner = paper.sectionHead({ register, title: o.title ?? (summary.scope === 'city' ? 'Calgary’s week at a glance' : 'The week at a glance'), meta: o.meta ?? `${rangeLabel(facts.days)} · ${within}` })
    + paper.spacer(18)
    // The city front page already prints these figures; do not set them twice.
    + (o.noTiles ? '' : paper.statTiles(register, glanceTiles(register, summary, facts)) + paper.spacer(14))
    + conditionsBlock(summary, facts, o.usual)
    + (o.extra ?? '');
  return paper.sectionRow({ register, id: o.id ?? 'glance', inner });
}

/**
 * The report rows in the order the section says they are in: this week's
 * first (home: nearest first, unmeasured last; community: newest first; city:
 * highlight order), then older context rows (shown so a quiet week still has
 * something to read), never mixed in. The HTML and the plain text both use
 * this, so they list the same reports in the same order (QA round 2).
 */
function orderedHighlights(summary: DigestSummary): ScoredIncident[] {
  const now = summary.highlights.filter((i) => !i.contextOnly);
  if (summary.scope === 'home') {
    now.sort((a, b) => (measured(a) ?? Infinity) - (measured(b) ?? Infinity));
  } else if (summary.scope === 'community') {
    now.sort((a, b) => b.incident.timestamp - a.incident.timestamp);
  }
  return [...now, ...summary.highlights.filter((i) => i.contextOnly)];
}

/** "3 more came in this week": this week's reports the rows do not show. */
function moreThanShown(summary: DigestSummary, shown: readonly ScoredIncident[]): number {
  return Math.max(0, summary.total - shown.filter((i) => !i.contextOnly).length);
}

function reportsSection(register: paper.Register, summary: DigestSummary, facts: Facts, origin: string, o: { max: number; id?: string; half?: 'front' | 'back'; title?: string }): string {
  const current = orderedHighlights(summary);
  if (!current.length) return '';
  const area = areaOf(summary);
  const range = rangeLabel(facts.days).replace(/^(\w+), /, '').replace(/ to \w+, /, ' to ');
  let head: string;
  let meta: string;
  if (summary.scope === 'home') {
    head = o.title ?? 'Closest to home';
    meta = `${spellCap(summary.total)} ${summary.total === 1 ? 'report' : 'reports'} came in ${summary.ringLabel} of home, ${range}. Nearest first.`;
  } else if (summary.scope === 'community') {
    head = o.title ?? `In ${area || 'your community'}`;
    // ringLabel is "in Beltline": no "came in in Beltline" (QA round 2).
    meta = `${spellCap(summary.total)} ${summary.total === 1 ? 'report' : 'reports'} ${/^in /.test(summary.ringLabel) ? summary.ringLabel : `came in ${summary.ringLabel}`}, ${range}. Newest first.`;
  } else {
    head = o.title ?? (summary.widenedToCity ? 'Elsewhere in Calgary' : 'Across Calgary');
    meta = `${summary.total} ${summary.total === 1 ? 'report' : 'reports'} came in across the city, ${range}.`;
  }
  if (summary.contextHighlightCount > 0 && summary.total === 0) meta = 'Nothing came in this week. These are the most recent nearby reports worth knowing.';
  let blocks = '';
  let rows = current.slice(0, o.max);
  const shownRows = rows;
  const featured = facts.closest && rows.includes(facts.closest) ? facts.closest : null;
  if (featured) {
    const m = measured(featured);
    blocks += paper.closestCard({
      category: featured.incident.category as paper.CategoryKey,
      categoryLabel: categoryWord(featured),
      title: featured.incident.title,
      href: mapHref(origin, featured),
      ...(summary.scope === 'home' && m != null ? { metres: m, walk: `About a ${Math.max(1, Math.round(m / 80))}-minute walk.` } : { community: area || undefined }),
      source: reportMeta(featured),
    }) + paper.spacer(16);
    rows = rows.filter((r) => r !== featured);
  }
  if (summary.scope === 'city' && summary.topAreas.length) {
    const shown = summary.topAreas.reduce((n, a) => n + a.count, 0);
    blocks += areaBars(summary.topAreas, {
      title: 'Where reports came in',
      intro: 'Busiest communities this week, by count.',
      foot: summary.total > shown ? `${summary.total - shown} more came in elsewhere in the city.` : undefined,
    }) + paper.spacer(16);
  }
  if (rows.length) blocks += paper.reportList(rows.map((r) => reportRowOptions(r, origin, summary)));
  const centroidShown = summary.scope === 'home' && [featured, ...rows].some((r) => r && isCentroid(r));
  if (centroidShown) blocks += para('City 311 reports are logged to the community centre, so we say “in your community” instead of a distance.', { muted: true, top: 14 });
  const more = moreThanShown(summary, shownRows);
  const moreLine = more > 0
    ? para(paper.raw(`${escapeHtml(`${more} more came in this week.`)} ${paper.textLink('See them all on the map', `${origin}/map`)}`), { muted: true, top: 14 })
    : '';
  return paper.sectionRow({
    register, half: o.half, top: 44, id: o.id,
    inner: paper.sectionHead({ register, title: head, meta, half: o.half }) + paper.spacer(16) + blocks + moreLine,
  });
}

function worthKnowingSection(register: paper.Register, summary: DigestSummary, facts: Facts): string {
  const angles = digestAngles(summary, 3).filter((a) => !(a.id === 'closest' && facts.closest));
  const lead = angles[0];
  if (!lead) return '';
  const tiles = lead.visual?.kind === 'segments'
    ? lead.visual.parts.slice(0, 4).map((p) => ({ figure: String(p.count), label: p.label, lit: p.count > 0 && (p.tone === 'gold' || p.tone === 'coral') }))
    : undefined;
  return paper.sectionRow({ register, top: 28, inner: worthKnowing({ headline: lead.headline, body: lead.body, tiles }) });
}

function topicsLabel(categories?: readonly IncidentCategory[]): string {
  const labels = (categories ?? []).map((c) => DIGEST_CATEGORY_LABEL[c]).filter(Boolean);
  if (!labels.length) return 'All categories';
  const list = labels.map((l, i) => (i ? l.toLowerCase() : l));
  return list.length === 1 ? `${list[0]} only` : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

function mondayChips(summary: DigestSummary, origin: string, categories?: readonly IncidentCategory[]): CornerChip[] {
  const area = areaOf(summary);
  const chips: CornerChip[] = [];
  if (summary.scope === 'city') chips.push({ label: 'Add your neighbourhood', href: `${origin}/plans#area`, tone: 'navy' });
  else chips.push({ label: summary.scope === 'home' ? `Home: ${area || 'saved'}` : `Area: ${area}`, href: `${origin}/plans#area`, tone: 'navy', ariaLabel: `${summary.scope === 'home' ? `Home: ${area || 'saved'}` : `Area: ${area}`}, change your area` });
  if (summary.scope === 'home') {
    const ring = summary.ringLabel.replace(/^within/, 'Within');
    chips.push({ label: ring, href: `${origin}/map?settings=alerts`, tone: 'white' });
  }
  chips.push({ label: topicsLabel(categories), href: `${origin}/map?settings=alerts`, tone: 'white', ariaLabel: `${topicsLabel(categories)}, change topics` });
  return chips;
}

function mondayCorner(register: paper.Register, summary: DigestSummary, o: DigestOptions, extraGroups: { title: string; sub?: string; chips: CornerChip[] }[] = [], facts: string[] = []): string {
  const { origin } = o.branding;
  const area = areaOf(summary);
  const lines = summary.scope === 'city' ? ['Calgary edition', 'Calgary, Alberta']
    : summary.scope === 'home' ? [area ? `At home in ${area}` : 'At home', 'Calgary, Alberta'] : [`In ${area}`, 'Calgary, Alberta'];
  const since = o.readerSince && o.readerSince > 1_000_000_000_000 ? [`Reading the Monday brief since ${monthYear(o.readerSince)}.`] : [];
  return cornerCard({
    register, name: firstName(o.displayName), lines,
    facts: [...since, ...facts],
    groups: [{ title: register === 'both' ? 'Monday brief' : 'What this brief is built from', sub: register === 'both' ? 'Safety near home, every Monday.' : 'Tap any one to change it.', chips: mondayChips(summary, origin, o.categories) }, ...extraGroups],
    link: { label: 'See all your settings', href: `${origin}/plans` },
    note: 'We never print your street address. Only you can see it, in your settings.',
  });
}

function thursdayOffer(register: paper.Register, summary: DigestSummary, origin: string): string {
  const area = areaOf(summary);
  const thu = nextWeekday(summary.until, 'Thu');
  return paper.sectionRow({
    register, top: 44,
    inner: paper.sectionHead({ register, title: 'The weekend section', meta: 'We also write a Thursday edition for the weekend ahead.' }) + paper.spacer(16)
      + paper.ticketRow({
        register, tone: 'navy', stub: { top: 'Thu', big: fmt(thu, { day: 'numeric' }), bottom: '8 am' },
        title: 'The weekend section, every Thursday',
        body: `Picks ${area ? `near ${area}` : 'across Calgary'} for the days ahead: live music, markets, free things, and one we’d go to ourselves.`,
        meta: 'One email a week · stop any time',
        action: { label: 'Add Thursdays', href: `${origin}/plans?email=thursday#emails`, ariaLabel: 'Add Thursdays: turn on Thursday picks' },
      }),
  });
}

function mondaySlip(summary: DigestSummary, o: { origin: string; unsubscribeUrl: string; thursdayOn: boolean; since?: number | null; folded?: boolean }): { since?: string; rows: paper.SlipRow[] } {
  const area = areaOf(summary);
  const desc = summary.scope === 'city' ? 'Mondays · all of Calgary, until you add your area'
    : summary.scope === 'home' ? `Mondays · ${area ? `${area}, ` : ''}${summary.ringLabel} of home` : `Mondays · ${area}`;
  return {
    since: o.since && o.since > 1_000_000_000_000 ? `Reader since ${monthYear(o.since)}` : undefined,
    rows: [
      { name: 'The Monday brief', on: true, desc, links: [{ label: summary.scope === 'city' ? 'Add your area' : 'Change', href: `${o.origin}/plans#emails`, ariaLabel: `${summary.scope === 'city' ? 'Add your area' : 'Change'} for the Monday brief` }, { label: 'Stop', href: o.unsubscribeUrl, ariaLabel: 'Stop the Monday brief' }] },
      o.thursdayOn
        ? { name: 'Thursday picks', on: true, desc: o.folded ? 'Folded into your Monday email from next week' : 'Thursdays · picks for what you like, near home first', links: [{ label: 'Change', href: `${o.origin}/plans#emails`, ariaLabel: 'Change Thursday picks' }] }
        : { name: 'Thursday picks', on: false, desc: 'Weekend plans picked for what you like, near home first.', links: [{ label: 'Turn on', href: `${o.origin}/plans?email=thursday#emails`, yellow: true, ariaLabel: 'Turn on Thursday picks' }] },
    ],
  };
}

const MONDAY_WHY = "You're getting the Monday brief because you turned it on at calgarywatch.ca. It's built from your saved area and public reports on the map, nothing else.";
const MONDAY_WHY_CITY = "You're getting the Monday brief because you turned it on at calgarywatch.ca. It covers all of Calgary because there's no saved area on your account yet.";
const ADMIN_WHY = 'Internal preview for CalgaryWatch administrators. This test was generated from the email planner and was not sent to subscribers.';

function mondayFooter(register: paper.Register, summary: DigestSummary, o: DigestOptions): string {
  const { origin } = o.branding;
  if (o.adminPreview) {
    return paper.footer({ register, branding: o.branding, why: ADMIN_WHY, links: [{ label: 'Open the email planner', href: `${origin}/admin`, yellow: true }] });
  }
  return paper.footer({
    register, branding: o.branding,
    why: summary.needsLocation ? MONDAY_WHY_CITY : MONDAY_WHY,
    links: paper.footerLinks({ origin, unsubscribeUrl: o.unsubscribeUrl }),
    recipient: maybeMask(o.recipient),
    slip: mondaySlip(summary, { origin, unsubscribeUrl: o.unsubscribeUrl, thursdayOn: !o.offerThursday, since: o.readerSince }),
  });
}

function bylineFor(summary: DigestSummary): { line1: string; line2: string } {
  const sources = sourcesLine(summary.items);
  const read = summary.quiet ? '1 min read' : '2 min read';
  return {
    line1: 'By your neighbours at CalgaryWatch',
    line2: summary.quiet ? `${read} · Checked against Calgary Police, 311 and 511 Alberta` : `${read}${sources ? ` · From ${sources}` : ''}`,
  };
}

function cityNotice(register: paper.Register, origin: string): string {
  return paper.sectionRow({
    register, top: 36,
    inner: paper.noticeCard({
      status: 'action', stamp: 'Calgary edition', level: 2,
      title: 'Add your neighbourhood and next Monday is yours.',
      body: locationPrompt({ needsLocation: true } as DigestSummary) ?? undefined,
      pairs: [['You get now', 'Calgary, by community'], ['With an area', 'Your neighbourhood first, with distances from home']],
      cta: { label: 'Add your neighbourhood', href: `${origin}/plans#area` },
      smallPrint: ['Just the community name is enough. We never print your address.'],
    }),
  });
}

// ── Weather (paper/weather.ts, fetched once per run by the sender) ──────────

/** A weather text block as lines; nothing at all when there is no weather. */
function weatherTextLines(block: string): string[] {
  return block ? block.split('\n') : [];
}

const WEEKEND_WEATHER_SOURCE = `Weather for Calgary, in °C. Lows are overnight. ${FORECAST_CREDIT} ${LICENCE_CREDIT}`;

/** What the weather rules need to know about a pick. All-day listings have no start time: no line. */
function pickFacts(i: PickItem): PickFacts | null {
  if (isAllDay(i)) return null;
  const start = Date.parse(i.start);
  return Number.isFinite(start) ? { start, tags: i.tags, outdoorMarket: i.kind === 'market' ? i.outdoorMarket === true : undefined } : null;
}

/** The per-pick weather line (Thursday tickets), '' when the rules say nothing. */
function pickWeather(weather: WeatherData | null | undefined, i: PickItem, o: { style?: 'pill' | 'line'; dress?: boolean; muted?: boolean } = {}): string {
  const facts = weather?.forecast ? pickFacts(i) : null;
  return facts ? renderWeather('events', weather, { slot: 'pick', pick: facts, style: o.style ?? 'line', dress: o.dress, muted: o.muted }) : '';
}

/** Plain-text twin of pickWeather, indented under the listing. */
function pickWeatherText(weather: WeatherData | null | undefined, i: PickItem, o: { style?: 'pill' | 'line'; dress?: boolean } = {}): string[] {
  const facts = weather?.forecast ? pickFacts(i) : null;
  const line = facts ? renderWeatherText('events', weather, { slot: 'pick', pick: facts, style: o.style ?? 'line', dress: o.dress }) : '';
  return line ? [paper.wrapText(`Weather: ${line.replace(/\s+/g, ' ').trim()}`, 70, '  ')] : [];
}

/** The Thursday planner with each day's forecast in its head, plus the source line. */
function plannerWithWeather(plannerHtml: string, weather: WeatherData | null | undefined, at: number): string {
  const withWx = injectPlannerWeather(plannerHtml, weather, plannerDates(weather, at));
  return withWx === plannerHtml ? plannerHtml : withWx + para(WEEKEND_WEATHER_SOURCE, { muted: true, top: 10 });
}

/** Thursday plain text: the weekend days the planner shows, one line each. */
function weekendWeatherText(weather: WeatherData | null | undefined, at: number, planner: boolean): string[] {
  if (!planner || !weather?.forecast) return [];
  const rows = forecastWeekend(weather.forecast, at)
    .map((d) => ({ d, line: renderWeatherText('events', weather, { slot: 'planner-day', date: d.date }) }))
    .filter((r) => r.line)
    .map((r) => paper.wrapText(`${WEEKDAY_LONG[r.d.weekday]}: ${r.line}`));
  return rows.length ? [paper.textHeading('Weekend Weather in Calgary'), ...rows, paper.wrapText(WEEKEND_WEATHER_SOURCE.replace('°C', 'degrees Celsius'))] : [];
}

// ── Monday brief ────────────────────────────────────────────────────────────

export function renderDigestHtml(options: DigestOptions): string {
  const { summary, branding } = options;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const register = paper.registerFor('digest');
  const facts = factsFor(summary);
  const contribution = contributionAppliesToScope(options.contribution, summary.scope) ? options.contribution : undefined;
  const name = firstName(options.displayName);
  const hl = mondayHeadline(summary, facts.days);
  const deck = mondayDeck(summary, { closestWalkMin: summary.scope === 'home' ? facts.walkMin : null });
  const city = summary.scope === 'city';
  const caption = skyCaption(summary.until);
  const coverKey = paper.coverFor('digest', { month: calMonth(summary.until), quiet: summary.quiet && !city, cityEdition: city })!;

  const top = city
    ? [
      paper.frontPage({
        headline: hl.text, highlight: hl.highlight,
        facts: glanceTiles(register, summary, facts).slice(0, 3).map((tile) => ({ figure: tile.unit ? `${tile.figure} ${tile.unit}` : tile.figure, label: tile.label })),
      }),
      paper.headline({ register, salutation: salutation(summary.until, name), deck, byline: bylineFor(summary) }),
    ]
    : [paper.headline({ register, salutation: salutation(summary.until, name), text: hl.text, highlight: hl.highlight, deck, byline: bylineFor(summary) })];

  const body = [
    recordMasthead(summary, { register: 'safety', chip: 'The Monday brief', issue: issueNo(summary.weekKey), ears: { left: leftEar(summary, facts), right: { figure: 'Free', label: 'one email a week' } } }),
    options.newLook ? newLookRow(register) : '',
    noteRow(register, contribution),
    ...top,
    paper.cover({ register: 'safety', cover: coverKey, caption }),
    glanceSection(register, summary, facts, { usual: options.usual, noTiles: city }),
    renderWeather('safety', options.weather, { slot: 'week', now: summary.until, quiet: summary.quiet }),
    reportsSection(register, summary, facts, origin, { max: 5 }),
    summary.quiet ? '' : worthKnowingSection(register, summary, facts),
    summary.needsLocation ? cityNotice(register, origin) : '',
    paper.sectionRow({ register, top: 44, inner: paper.sectionHead({ register, title: summary.scope === 'city' ? 'Make it yours' : 'Yours this week', meta: summary.scope === 'city' ? 'This week you got the Calgary edition, because we don’t know your part of town yet.' : 'Kept for you from your own settings.' }) + paper.spacer(16) + mondayCorner(register, summary, options) }),
    options.offerThursday ? thursdayOffer(register, summary, origin) : '',
    paper.ctaRow({ register, label: 'See your week on the map', href: `${origin}/map`, tone: 'record', top: 44, aside: paper.raw(`Something happened on your block? ${paper.textLink('Add a report', `${origin}/map`)}`) }),
    paper.signoff({ register, head: summary.quiet ? 'A quiet week. See you next Monday.' : 'See you next Monday.', body: `Next edition Monday, ${monthDay(nextWeekday(summary.until, 'Mon'))}. Hit reply, a real person reads it.` }),
    mondayFooter(register, summary, options),
  ];

  return withWeatherCss(paper.paperDocument({
    title: digestSubject(summary),
    preheader: contribution?.preheader?.trim() || `${hl.text} ${deck}`.slice(0, 140),
    register, body, fontsOrigin: origin,
  }));
}

// ── Plain text (A11Y.md spec) ───────────────────────────────────────────────

function reportText(item: ScoredIncident, summary: DigestSummary, origin: string): string[] {
  const m = summary.scope === 'home' ? measured(item) : null;
  const where = m != null ? `${paper.distanceWords(m)} from home` : summary.scope === 'home' ? 'in your community' : item.incident.neighborhood ? `in ${displayAreaName(item.incident.neighborhood)}` : '';
  const meta = reportMeta(item).replace(/ · /g, ', ');
  return [
    paper.textItem(`${item.incident.title}. ${categoryWord(item)}${where ? `, ${where}` : ''}. ${meta}.`),
    paper.textLinkLine('Map', mapHref(origin, item), '  '),
  ];
}

function glanceText(summary: DigestSummary, facts: Facts, usual?: readonly number[]): string[] {
  const lines: string[] = [];
  const where = summary.scope === 'city' ? 'across Calgary' : summary.scope === 'community' ? `in ${areaOf(summary) || 'your area'}` : 'near home';
  lines.push(paper.textItem(`${summary.total} ${summary.total === 1 ? 'report' : 'reports'} ${where}, ${rangeLabel(facts.days)}.`));
  if (hasBaseline(summary)) lines.push(paper.textItem(summary.delta === 0 ? 'The same as last week.' : `${Math.abs(summary.delta)} ${summary.delta > 0 ? 'more' : 'fewer'} than last week.`));
  const m = facts.closest ? measured(facts.closest) : null;
  if (summary.scope === 'home' && m != null) lines.push(paper.textItem(`The closest was ${paper.distanceWords(m)} from home.`));
  if (facts.days.length) {
    lines.push(paper.textItem(`Conditions: ${conditionsWord(summary, facts.days)}. ${conditionsSentence(summary, facts.days)}`));
    lines.push(paper.textItem(`By day: ${facts.days.map((d) => `${d.label} ${d.count}`).join(', ')}.`));
  }
  if (usual && usual.length === 3 && usual.every((n) => Number.isFinite(n) && n >= 0)) {
    const low = Math.min(...usual);
    const high = Math.max(...usual);
    lines.push(paper.textItem(`${summary.scope === 'city' ? 'Calgary’s usual' : 'Your usual'}: ${low} to ${high} a week. ${usualSentence(summary.total, low, high, summary.scope === 'city')}`));
  }
  return lines;
}

function reportsText(summary: DigestSummary, facts: Facts, origin: string, max: number, title?: string): string[] {
  if (!summary.highlights.length) return [];
  const head = title ?? (summary.scope === 'home' ? 'Closest to Home' : summary.scope === 'community' ? `In ${areaOf(summary) || 'Your Community'}` : summary.widenedToCity ? 'Elsewhere in Calgary' : 'Across Calgary');
  const lines = [paper.textHeading(head)];
  if (summary.scope === 'city' && summary.topAreas.length) {
    lines.push(paper.wrapText(`Where reports came in: ${summary.topAreas.map((a) => `${a.name} ${a.count}`).join(', ')}.`));
  }
  const rows = orderedHighlights(summary).slice(0, max);
  for (const row of rows) lines.push(...reportText(row, summary, origin));
  const more = moreThanShown(summary, rows);
  if (more > 0) lines.push('', `${more} more came in this week.`, paper.textLinkLine('See them all on the map', `${origin}/map`));
  return lines;
}

function footerText(o: { why: string; links: paper.FooterLink[]; branding: DigestBranding }): string[] {
  return [paper.textFooter({ why: o.why, links: o.links, branding: o.branding })];
}

export function renderDigestText(options: DigestOptions): string {
  const { summary, branding } = options;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const facts = factsFor(summary);
  const contribution = contributionAppliesToScope(options.contribution, summary.scope) ? options.contribution : undefined;
  const hl = mondayHeadline(summary, facts.days);
  const lines: string[] = [
    paper.textMasthead(['The Monday brief', longDate(summary.until), editionWord(summary)]),
    '',
    ...(options.newLook ? newLookText() : []),
    ...noteText(contribution),
    salutation(summary.until, firstName(options.displayName)),
    '',
    hl.text,
    paper.wrapText(mondayDeck(summary, { closestWalkMin: summary.scope === 'home' ? facts.walkMin : null })),
    paper.textHeading('The Week at a Glance'),
    ...glanceText(summary, facts, options.usual),
    ...weatherTextLines(renderWeatherText('safety', options.weather, { slot: 'week', now: summary.until, quiet: summary.quiet })),
    ...reportsText(summary, facts, origin, 5),
  ];
  const angle = summary.quiet ? undefined : digestAngles(summary, 3).filter((a) => !(a.id === 'closest' && facts.closest))[0];
  if (angle) lines.push(paper.textHeading('Worth Knowing'), angle.headline, paper.wrapText(angle.body));
  if (summary.needsLocation) lines.push(paper.textHeading('Add Your Neighbourhood'), paper.wrapText(locationPrompt(summary) ?? ''), paper.textLinkLine('Add your neighbourhood', `${origin}/plans#area`));
  lines.push(paper.textHeading('Your Settings'), paper.wrapText(`Built from: ${mondayChips(summary, origin, options.categories).map((c) => c.label).join(', ')}.`), paper.textLinkLine('See all your settings', `${origin}/plans`));
  if (options.offerThursday) {
    lines.push(paper.textHeading('The Weekend Section'), paper.wrapText('We also write a Thursday edition for the weekend ahead: live music, markets, free things, and one we’d go to ourselves.'), paper.textLinkLine('Add Thursdays', `${origin}/plans?email=thursday#emails`));
  }
  lines.push('', paper.textLinkLine('See your week on the map', `${origin}/map`), paper.textLinkLine('Something happened on your block? Add a report', `${origin}/map`));
  lines.push('', summary.quiet ? 'A quiet week. See you next Monday.' : 'See you next Monday.', paper.wrapText(`Next edition Monday, ${monthDay(nextWeekday(summary.until, 'Mon'))}. Hit reply, a real person reads it.`), 'The CalgaryWatch desk, Calgary');
  if (options.adminPreview) {
    lines.push('', paper.wrapText(ADMIN_WHY), paper.textLinkLine('Open the email planner', `${origin}/admin`));
    return paper.textDocument(lines);
  }
  lines.push(...footerText({ why: summary.needsLocation ? MONDAY_WHY_CITY : MONDAY_WHY, links: paper.footerLinks({ origin, unsubscribeUrl: options.unsubscribeUrl }), branding }));
  return paper.textDocument(lines);
}

// ── Welcome (first Monday email) ────────────────────────────────────────────

export type WelcomeOptions = Omit<DigestOptions, 'contribution' | 'adminPreview'>;

function welcomeRegister(o: WelcomeOptions): paper.Register {
  return paper.registerFor('welcome', { safety: true, events: !o.offerThursday });
}

function welcomeHeadline(summary: DigestSummary, register: paper.Register): { text: string; highlight: string } {
  const area = areaOf(summary);
  const place = summary.scope === 'city' ? 'Calgary’s' : area ? `${area}${/s$/i.test(area) ? '’' : '’s'}` : 'Your';
  const week = `${place} week`;
  return register === 'both'
    ? { text: `${week} lands every Monday, with your weekend folded in.`, highlight: week }
    : { text: `${week} lands here every Monday at 9.`, highlight: week };
}

function setupNotice(register: paper.Register, summary: DigestSummary, o: WelcomeOptions): string {
  const { origin } = o.branding;
  const area = areaOf(summary);
  const edit = (url: string, what: string) => paper.raw(`${escapeHtml(what)} ${paper.textLink('Edit', url, { ariaLabel: `Edit: ${what}` })}`);
  const areaValue = summary.needsLocation ? 'Not set yet, so your Mondays cover all of Calgary.'
    : summary.scope === 'home' ? `${area ? `${area}, ` : ''}${summary.ringLabel} of home` : area || 'Your community';
  const pairs: [string, paper.Text][] = register === 'both'
    ? [
      ['Near home', edit(`${origin}/plans#area`, `${areaValue} · ${topicsLabel(o.categories)}`)],
      // No picks in this first email (Thursday skips the week: coversEvents), so no "folded into this email" (QA round 2).
      ['Out and about', edit(`${origin}/plans#interests`, 'Picks for what you like, folded in from next Monday')],
      ['Arrives', 'Monday mornings, as one email'],
    ]
    : [
      ['Area', edit(`${origin}/plans#area`, areaValue)],
      ['Topics', edit(`${origin}/map?settings=alerts`, topicsLabel(o.categories))],
      ['Arrives', 'Monday mornings'],
      ['Thursday picks', paper.raw(`Not on. Weekend plans near you. ${paper.textLink('Add', `${origin}/plans?email=thursday#emails`, { ariaLabel: 'Add Thursday picks' })}`)],
    ];
  const place = summary.scope === 'city' ? 'all of Calgary' : area || 'your area';
  return paper.sectionRow({
    register, top: 36,
    inner: paper.noticeCard({
      status: 'received', stamp: 'Your first edition', level: 2,
      title: register === 'both' ? `One paper, two sections, set to ${place}.` : `Your Mondays start today, set to ${place}.`,
      body: `${register === 'both' ? 'Safety news near home up front, your picks after it.' : 'This is everything the brief is built from. Change any of it and next Monday follows.'} ${WELCOME.sources}`,
      pairs,
      smallPrint: ['We never print your address. Emails only ever say “home” or the community name.'],
    }),
  });
}

export function renderWelcomeHtml(options: WelcomeOptions): string {
  const { summary, branding } = options;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const register = welcomeRegister(options);
  const facts = factsFor(summary);
  const name = firstName(options.displayName);
  const hl = welcomeHeadline(summary, register);
  const caption = skyCaption(summary.until);
  // "Today in Calgary: high −2, mainly sunny." before the sunset, only from a real fetch (the sample below stays weather-free).
  const todayWeather = renderWeatherText(register === 'both' ? 'both' : 'safety', options.weather, { slot: 'caption', now: summary.until });
  const area = areaOf(summary);
  const coverKey = paper.coverFor('welcome', { month: calMonth(summary.until), lists: { safety: true, events: register === 'both' } })!;
  const masthead = register === 'both'
    ? recordMasthead(summary, { register: 'both', chip: 'Your week', issue: 'Your first edition' })
    : recordMasthead(summary, { register: 'safety', chip: 'The Monday brief', issue: 'Your first edition', ears: { left: { figure: 'No. 1', label: 'your first edition' }, right: { figure: 'Free', label: 'one email a week' } } });

  const body = [
    masthead,
    paper.headline({
      register, salutation: `Welcome, ${name}.`, text: hl.text, highlight: hl.highlight,
      deck: WELCOME.paragraphs.join(' '),
      byline: { line1: 'From your neighbours at CalgaryWatch', line2: WELCOME.reason },
    }),
    paper.cover({ register: register === 'both' ? 'both' : 'safety', cover: coverKey, caption: caption ? { lead: 'Your first edition.', rest: `It lands every Monday morning. ${todayWeather ? `${todayWeather} ` : ''}${caption.lead}` } : undefined }),
    setupNotice(register, summary, options),
    paper.sectionRow({ register, top: 36, inner: `<div class="cw-mut" style="font:700 15px/22px ${paper.FONT.body};color:#5D6678">${escapeHtml(WELCOME.sampleIntro)}</div>` }),
    glanceSection(register, summary, facts, {
      title: 'A week at a glance', top: undefined,
      meta: `Real numbers for ${summary.scope === 'city' ? 'Calgary' : area || 'your area'}, ${rangeLabel(facts.days)}.`,
      usual: options.usual,
    } as Parameters<typeof glanceSection>[3]),
    reportsSection(register, summary, facts, origin, { max: 3 }),
    options.offerThursday ? thursdayOffer(register, summary, origin) : '',
    paper.sectionRow({ register, top: 44, inner: paper.sectionHead({ register, title: 'Here’s what we know', meta: 'Everything your edition is built from, and nothing else. Wrong? Fix it in one tap.' }) + paper.spacer(16) + mondayCorner(register, summary, options, [], [`Your next Monday brief arrives ${monthDay(nextWeekday(summary.until, 'Mon'))}.`]) }),
    paper.ctaRow({ register, label: 'See your week on the map', href: `${origin}/map`, tone: 'record', top: 44, aside: paper.raw(`Something happened on your block? ${paper.textLink('Add a report', `${origin}/map`)}`) }),
    paper.signoff({ register, head: 'See you next Monday.', body: `Next edition Monday, ${monthDay(nextWeekday(summary.until, 'Mon'))}. ${WELCOME.ask}`, sig: WELCOME.signOff }),
    paper.footer({
      register, branding,
      why: summary.needsLocation ? MONDAY_WHY_CITY : MONDAY_WHY,
      links: paper.footerLinks({ origin, unsubscribeUrl: options.unsubscribeUrl }),
      recipient: maybeMask(options.recipient),
      slip: mondaySlip(summary, { origin, unsubscribeUrl: options.unsubscribeUrl, thursdayOn: !options.offerThursday, since: options.readerSince, folded: register === 'both' }),
    }),
  ];
  return paper.paperDocument({
    title: WELCOME.subject,
    preheader: `${hl.text} ${WELCOME.paragraphs[0]}`.slice(0, 140),
    register, body, fontsOrigin: origin,
  });
}

export function renderWelcomeText(options: WelcomeOptions): string {
  const { summary, branding } = options;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const register = welcomeRegister(options);
  const facts = factsFor(summary);
  const hl = welcomeHeadline(summary, register);
  const lines: string[] = [
    paper.textMasthead([register === 'both' ? 'Your week' : 'The Monday brief', longDate(summary.until), editionWord(summary), 'Your first edition']),
    '',
    `Welcome, ${firstName(options.displayName)}.`,
    '',
    hl.text,
    ...WELCOME.paragraphs.map((p) => paper.wrapText(p)),
    paper.wrapText(WELCOME.reason),
    paper.textHeading('Your Mondays Start Today'),
    paper.wrapText(WELCOME.sources),
    paper.textItem(`Area: ${summary.needsLocation ? 'not set yet, so your Mondays cover all of Calgary' : areaOf(summary) || 'your area'}`),
    paper.textItem(`Topics: ${topicsLabel(options.categories)}`),
    paper.textItem('Arrives: Monday mornings'),
    paper.textLinkLine('Change any of it', `${origin}/plans`),
    paper.textHeading('A Week at a Glance'),
    paper.wrapText(WELCOME.sampleIntro),
    ...glanceText(summary, facts, options.usual),
    ...reportsText(summary, facts, origin, 3),
  ];
  if (options.offerThursday) lines.push(paper.textHeading('The Weekend Section'), paper.wrapText('We also write a Thursday edition for the weekend ahead.'), paper.textLinkLine('Add Thursdays', `${origin}/plans?email=thursday#emails`));
  lines.push('', paper.textLinkLine('See your week on the map', `${origin}/map`), '', 'See you next Monday.', paper.wrapText(`Next edition Monday, ${monthDay(nextWeekday(summary.until, 'Mon'))}. ${WELCOME.ask}`), WELCOME.signOff);
  lines.push(...footerText({ why: summary.needsLocation ? MONDAY_WHY_CITY : MONDAY_WHY, links: paper.footerLinks({ origin, unsubscribeUrl: options.unsubscribeUrl }), branding }));
  return paper.textDocument(lines);
}

// ── Thursday picks (the weekend section) ────────────────────────────────────

export interface EventsEmailOptions {
  picks: EventPicks;
  /** "What else is on" when nothing matched; used only in fallback mode. */
  fallback?: EventPicks | null;
  interests: readonly EventInterestId[];
  area: string;
  displayName?: string;
  unsubscribeUrl: string;
  branding: DigestBranding;
  at: number;
  /** This reader's first Thursday email: opens with a short hello. */
  first?: boolean;
  /** The one-time "new year, new look" hello (newLook.ts); the sender sets it from the week key. */
  newLook?: boolean;
  /** Fetched once per run (paper/weather.ts); undefined or a failed fetch = no weather, the email as before. */
  weather?: WeatherData | null;
  /** Not on the Monday list: offer it once. */
  offerMonday?: boolean;
  /** `eventsDigestOptInAt`: "Getting Thursday picks since October 2026". */
  readerSince?: number | null;
  recipient?: string;
}

const EVENTS_REASON = "You're getting Thursday picks because you asked for them on your CalgaryWatch plans page. "
  + "They're chosen from your interests and saved area, nothing else. The Monday brief is a separate list.";
const FIRST_HELLO = 'Welcome to Thursday picks. Each week, up to eight things for the next ten days, chosen from the interests you picked and listings we’ve checked. Tap “I’m going” on any listing and it comes back here as a reminder.';
const FALLBACK_LINE = 'Nothing we’ve checked with an organizer matches your interests in the next ten days. Rather than send nothing, here’s what else is on.';
const GOING_ONLY_LINE = 'No new picks matched this week, but here’s your reminder.';
const NO_AREA_LINE = 'Tell us your neighbourhood and picks near home come first.';

export function eventsEmailContent(options: EventsEmailOptions) {
  const mode = eventsEmailMode(options.picks, options.fallback ?? null);
  const list = mode === 'fallback' ? options.fallback!.picks : options.picks.picks;
  const lead = mode === 'fallback' ? FALLBACK_LINE : mode === 'going-only' ? GOING_ONLY_LINE : eventsIntro(options.interests, options.area);
  return {
    mode,
    list,
    lead,
    listTitle: mode === 'fallback' ? 'Also on in Calgary' : 'Picked for you',
    subject: eventsSubject(options.picks, options.interests, { mode, first: options.first, fallbackCount: options.fallback?.picks.length }),
  };
}

const startOf = (i: PickItem) => Date.parse(i.start);
/**
 * No start time to print: a date-only listing, or one that starts at midnight
 * and runs all day (or has no usable end). A 00:00 to 02:00 midnight screening
 * keeps its time (QA round 2).
 */
const isAllDay = (i: PickItem) => {
  if (i.dateOnly) return true;
  if (fmt(startOf(i), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) !== '00:00') return false;
  const span = Date.parse(i.end) - Date.parse(i.start);
  return !Number.isFinite(span) || span <= 0 || span >= 20 * 3_600_000;
};
const whenClock = (i: PickItem) => (isAllDay(i) ? 'All day' : clock(startOf(i)));
/** A listing field cut to `max` characters at a word, with an ellipsis (listings are client-written and unbounded). */
function clip(text: string, max: number): string {
  const s = text.trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).trimEnd()}…`;
}
const TITLE_MAX = 120;
const venueOf = (i: PickItem) => clip(i.venue || i.organizer || (i.neighbourhood ? displayAreaName(i.neighbourhood) : '') || 'Calgary', 80);
const titleOf = (i: PickItem) => clip(i.title, TITLE_MAX);
/** Going stubs shown in full; the rest are counted and linked (QA round 2: the going list is uncapped, and each stub is ~1.8 KB). */
const GOING_SHOWN = { events: 4, combined: 3 } as const;

/** The Friday, Saturday and Sunday this email is about (the coming weekend, or the current one). */
function weekendDays(at: number): number[] {
  for (let i = 0; i < 7; i += 1) {
    const t = at + i * DAY;
    if (weekdayShort(t) === 'Fri') return [t, t + DAY, t + 2 * DAY];
    if (i === 0 && (weekdayShort(t) === 'Sat' || weekdayShort(t) === 'Sun')) {
      const back = weekdayShort(t) === 'Sat' ? 1 : 2;
      return [t - back * DAY, t - (back - 1) * DAY, t - (back - 2) * DAY];
    }
  }
  return [];
}

function reasonsFor(i: PickItem): string[] {
  const why = i.matched.filter((m) => m !== 'free').slice(0, 1).map((m) => `Because you like ${interestLabel(m).toLowerCase()}`);
  return why;
}

function pickMeta(i: PickItem, extra: string[] = []): paper.Text {
  const bits = [venueOf(i), pickDistance(i.distanceM), i.free ? 'Free' : null, ...extra].filter(Boolean) as string[];
  return bits.join(' · ');
}

function countdown(at: number, t: number): string {
  const d = daysBetween(at, t);
  if (d <= 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  return `In ${d} days`;
}

/** "And 5 more plans saved": the going stubs past the cap, as one link. '' when none are hidden. */
function goingMoreLink(hidden: number, origin: string): string {
  if (hidden <= 0) return '';
  return paper.spacer(12) + blockLink(`And ${hidden} more ${hidden === 1 ? 'plan' : 'plans'} saved. See all your plans`, `${origin}/plans`);
}

function heroTicket(i: PickItem, origin: string, weather = ''): string {
  const t = startOf(i);
  const metres = i.distanceM != null && i.distanceM >= 1000 ? i.distanceM : undefined;
  return paper.ticketHero({
    title: titleOf(i), venue: venueOf(i), metres, stamp: true,
    body: i.summary ? i.summary.slice(0, 220) : undefined,
    reasons: [...reasonsFor(i), ...(i.free ? ['Free'] : [])],
    verified: Boolean(i.verified),
    social: i.lineup?.summary || undefined,
    stub: { day: longDayName(weekdayShort(t)), when: isAllDay(i) ? `${monthDay(t)}, all day` : `${monthDay(t)}, ${clock(t)}`, weather: weather || undefined },
    rsvpHref: `${origin}${i.path}`,
    note: 'Opens the listing. Tap “I’m going” there and it comes back here as a reminder.',
  });
}

function goingTicket(i: PickItem, at: number, origin: string, register: paper.Register, weather = ''): string {
  const t = startOf(i);
  return paper.ticketRow({
    register, tone: 'yellow',
    stub: { big: countdown(at, t), bottom: `${weekdayShort(t)} ${whenClock(i)}` },
    title: titleOf(i),
    meta: `${longDate(t)}${isAllDay(i) ? '' : `, ${clock(t)}`} · ${venueOf(i)}`,
    weather: weather || undefined,
    action: { label: 'Directions and details', href: `${origin}${i.path}`, ariaLabel: `Directions and details for ${titleOf(i)}` },
  });
}

function pickTicket(i: PickItem, origin: string, register: paper.Register, o: { dated?: boolean; going?: boolean; weather?: string } = {}): string {
  const t = startOf(i);
  const stub = o.dated
    ? { top: weekdayShort(t), big: fmt(t, { day: 'numeric' }), bottom: whenClock(i) }
    : { big: whenClock(i), bottom: isAllDay(i) ? undefined : weekdayShort(t) };
  return paper.ticketRow({
    register, tone: o.going ? 'yellow' : o.dated ? 'yellow' : 'tint', stub,
    title: titleOf(i),
    body: i.summary ? i.summary.slice(0, 160) : undefined,
    meta: pickMeta(i, [...reasonsFor(i), ...(i.lineup?.summary ? [i.lineup.summary] : []), ...(o.going ? ['You’re going'] : [])]),
    weather: o.weather || undefined,
    action: o.going ? undefined : { label: 'I’m going', href: `${origin}${i.path}`, ariaLabel: `I’m going to ${titleOf(i)}: opens the listing` },
  });
}

function plannerFor(at: number, list: PickItem[], going: PickItem[]): paper.PlannerDay[] {
  const days = weekendDays(at);
  const out: paper.PlannerDay[] = [];
  const horizons = ['horizon-fri', 'horizon-sat', 'horizon-sun'] as const;
  days.forEach((d, idx) => {
    const key = dateKey(d);
    const goingIds = new Set(going.map((g) => g.key));
    const items = [...going, ...list.filter((p) => !goingIds.has(p.key))]
      .filter((p) => dateKey(startOf(p)) === key)
      .sort((a, b) => startOf(a) - startOf(b))
      .slice(0, 4);
    out.push({
      day: weekdayShort(d), date: shortMonthDay(d), sunset: sunsetOn(d + 12 * HOUR) ?? undefined, horizon: horizons[idx],
      entries: items.map((p) => ({ time: whenClock(p), title: p.title, note: p.free ? 'Free' : undefined, going: goingIds.has(p.key) })),
    });
  });
  return out.some((d) => d.entries.length) ? out : [];
}

function byDayGroups(items: PickItem[], at: number): { head: string; meta: string; items: PickItem[] }[] {
  const groups = new Map<string, PickItem[]>();
  for (const i of [...items].sort((a, b) => startOf(a) - startOf(b))) {
    const k = dateKey(startOf(i));
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }
  return [...groups.values()].map((group) => {
    const t = startOf(group[0]);
    const ahead = daysBetween(at, t);
    const head = ahead >= 7 ? `Next ${longDayName(weekdayShort(t))}` : ahead <= 0 ? 'Today' : longDayName(weekdayShort(t));
    const sunset = sunsetOn(t);
    return { head, meta: `${monthDay(t)}${sunset ? ` · Sunset ${sunset}` : ''}`, items: group };
  });
}

function eventsCorner(register: paper.Register, o: EventsEmailOptions): string {
  const { origin } = o.branding;
  const area = o.area && o.area !== 'home' ? displayAreaName(o.area) : '';
  const chips: CornerChip[] = [
    area ? { label: `Near ${area}`, href: `${origin}/plans#area`, tone: 'navy', ariaLabel: `Near ${area}, change your area` } : { label: 'Add your neighbourhood', href: `${origin}/plans#area`, tone: 'navy' },
    ...o.interests.slice(0, 4).map((i): CornerChip => ({ label: interestLabel(i), href: `${origin}/plans#interests`, tone: 'interest', ariaLabel: `${interestLabel(i)}, change interests` })),
    { label: 'Change interests', href: `${origin}/plans#interests`, tone: 'blue' },
  ];
  const since = o.readerSince && o.readerSince > 1_000_000_000_000 ? [`Getting Thursday picks since ${monthYear(o.readerSince)}.`] : [];
  return cornerCard({
    register, name: firstName(o.displayName),
    lines: [area ? `Out and about near ${area}` : 'Out and about in Calgary', 'Calgary, Alberta'],
    facts: since,
    groups: [{ title: 'What your picks are built from', sub: 'Tap any one to change it.', chips }],
  });
}

export function renderEventsHtml(options: EventsEmailOptions): string {
  const { picks, branding, at } = options;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const register = paper.registerFor(options.first ? 'events-welcome' : 'events');
  const c = eventsEmailContent(options);
  const area = options.area && options.area !== 'home' ? displayAreaName(options.area) : '';
  const weekend = new Set(weekendDays(at).map(dateKey));
  const weekendOnly = [...c.list, ...picks.going].every((p) => weekend.has(dateKey(startOf(p))));
  const hl = thursdayHeadline({ area, mode: c.mode, weekendOnly });
  const free = c.list.filter((i) => i.free).length;
  const deck = picksDeck({ count: c.list.length, free, interests: options.interests.map((i) => interestLabel(i)), area, mode: c.mode });
  const name = firstName(options.displayName);

  const hero = c.mode === 'picks' ? c.list[0] : undefined;
  const rest = c.list.filter((i) => i !== hero);
  const markets = rest.filter((i) => i.kind === 'market');
  const freeOnes = rest.filter((i) => i.kind !== 'market' && i.free);
  const dated = rest.filter((i) => i.kind !== 'market' && !i.free);
  const planner = plannerFor(at, c.list, picks.going);
  const weekendWord = weekendOnly ? 'this weekend' : 'coming up';

  // Weather on the tickets (paper/weather.ts): one line per qualifying pick,
  // the one "Dress warm" only ever on the hero. Nothing at all without a forecast.
  let ticketWeather = false;
  const wx = (i: PickItem, o: { style?: 'pill' | 'line'; dress?: boolean } = {}): string => {
    const html = pickWeather(options.weather, i, o);
    if (html) ticketWeather = true;
    return html;
  };
  const heroFacts = hero ? pickFacts(hero) : null;
  const heroDress = Boolean(heroFacts && dressWarmIndex(options.weather?.forecast, [{ ...heroFacts, hero: true }]) === 0);
  const plannerHtml = planner.length ? paper.weekendPlanner(planner) : '';
  const plannerWx = planner.length ? plannerWithWeather(plannerHtml, options.weather, at) : '';
  const plannerHasWeather = plannerWx !== plannerHtml;

  const sections: string[] = [];
  if (planner.length) {
    const chips = [
      { label: `${c.list.length} ${c.mode === 'fallback' ? (c.list.length === 1 ? 'thing on' : 'things on') : c.list.length === 1 ? 'pick for you' : 'picks for you'}` },
      ...(free ? [{ label: `${free} free` }] : []),
      ...(picks.going.length ? [{ label: `You’re going to ${picks.going.length}`, going: true }] : []),
    ];
    const sunsets = planner.map((d) => d.sunset).filter(Boolean);
    sections.push(paper.sectionRow({
      register, id: 'glance', top: 36,
      inner: paper.sectionHead({ register, title: 'Your weekend at a glance', meta: sunsets.length ? `Sunset ${sunsets[0]} on Friday${sunsets[2] ? `, ${sunsets[2]} on Sunday` : ''}.` : undefined })
        + paper.spacer(16) + paper.factChips(chips) + paper.spacer(10)
        + plannerWx,
    }));
  }
  if (options.first) {
    sections.push(paper.sectionRow({
      register, top: 36,
      inner: paper.noticeCard({
        status: 'received', stamp: 'Your first Thursday', level: 2, register,
        title: 'Tap I’m going and it comes back to you.', body: FIRST_HELLO,
        pairs: [['Picked for', options.interests.length ? options.interests.map((i) => interestLabel(i)).join(', ') : 'A bit of everything'], ['Arrives', 'Thursday mornings']],
        smallPrint: [paper.raw(paper.textLink('Tune your interests', `${origin}/plans#interests`))],
      }),
    }));
  }
  if (!options.area) {
    sections.push(paper.sectionRow({
      register, top: 36,
      inner: paper.noticeCard({
        status: 'action', stamp: 'Calgary edition', level: 2, register,
        title: NO_AREA_LINE, body: 'Just the community name is enough. We never print an address.',
        cta: { label: 'Add your neighbourhood', href: `${origin}/plans#area` },
      }),
    }));
  }
  if (hero) {
    sections.push(paper.sectionRow({
      register, top: 44,
      inner: paper.sectionHead({ register, title: 'Our pick of the week', meta: 'The one we’d go to, picked from what you told us you like.' }) + paper.spacer(16) + heroTicket(hero, origin, wx(hero, { style: 'pill', dress: heroDress })),
    }));
  }
  if (picks.going.length) {
    sections.push(paper.sectionRow({
      register, top: 44,
      inner: paper.sectionHead({ register, title: 'You’re going', meta: 'Saved when you tapped I’m going. Here are your stubs.' }) + paper.spacer(16)
        + picks.going.slice(0, GOING_SHOWN.events).map((g) => goingTicket(g, at, origin, register, wx(g))).join(paper.spacer(12))
        + goingMoreLink(picks.going.length - GOING_SHOWN.events, origin),
    }));
  }
  if (c.mode === 'fallback' && dated.length) {
    sections.push(paper.sectionRow({ register, top: 44, inner: paper.sectionHead({ register, title: 'Also on in Calgary', meta: FALLBACK_LINE }) }));
  }
  for (const g of byDayGroups(dated, at)) {
    sections.push(paper.sectionRow({
      register, top: 40,
      inner: paper.sectionHead({ register, title: g.head, meta: g.meta, level: 3 }).replace(/font:800 32px\/35px/, 'font:800 44px/46px') + paper.spacer(16)
        + g.items.map((i) => pickTicket(i, origin, register, { weather: wx(i) })).join(paper.spacer(12)),
    }));
  }
  if (markets.length) {
    sections.push(paper.sectionRow({
      register, top: 44,
      inner: paper.sectionHead({ register, title: weekendOnly ? 'Markets open this weekend' : 'Markets coming up' }) + paper.spacer(16)
        + markets.map((i) => pickTicket(i, origin, register, { weather: wx(i) })).join(paper.spacer(12)),
    }));
  }
  if (freeOnes.length) {
    sections.push(paper.sectionRow({
      register, top: 44,
      inner: paper.sectionHead({ register, title: `Free ${weekendWord}` }) + paper.spacer(16)
        + freeOnes.map((i) => paper.ticketRow({
          register, tone: 'tint', stub: { big: 'Free', bottom: `${weekdayShort(startOf(i))} ${whenClock(i)}` },
          title: titleOf(i), body: i.summary ? i.summary.slice(0, 160) : undefined, meta: pickMeta(i, reasonsFor(i)).toString().replace(/ · Free/, ''),
          weather: wx(i) || undefined,
          action: { label: 'I’m going', href: `${origin}${i.path}`, ariaLabel: `I’m going to ${titleOf(i)}: opens the listing` },
        })).join(paper.spacer(12)),
    }));
  }
  // The tickets carry weather but the planner did not (no weekend picks): credit the source once.
  if (ticketWeather && !plannerHasWeather) sections.push(paper.sectionRow({ register, top: 16, inner: para(WEEKEND_WEATHER_SOURCE, { muted: true, top: 0 }) }));
  if (c.mode === 'fallback') sections.push(paper.sectionRow({ register, top: 16, inner: blockLink('Everything on in Calgary', `${origin}/events`) }));
  sections.push(paper.sectionRow({ register, top: 44, inner: eventsCorner(register, options) }));
  if (options.offerMonday) {
    const mon = nextWeekday(at, 'Mon');
    sections.push(paper.sectionRow({
      register, top: 44,
      inner: paper.sectionHead({ register, title: 'The Monday brief', meta: 'We also write a short Monday edition about home.' }) + paper.spacer(16)
        + paper.ticketRow({
          register, tone: 'tint', stub: { top: 'Mon', big: fmt(mon, { day: 'numeric' }), bottom: '9 am' },
          title: 'What happened near home, every Monday',
          body: 'Public safety reports near home last week, closest first, in two minutes.',
          meta: 'One email a week · stop any time',
          action: { label: 'Add Mondays', href: `${origin}/plans?email=monday#emails`, ariaLabel: 'Add Mondays: turn on the Monday brief' },
        }),
    }));
  }

  const body = [
    paper.masthead({ register: 'events', date: longDate(at), place: area || 'Calgary', chip: options.first ? 'Your first Thursday picks' : 'Thursday picks' }),
    options.newLook ? newLookRow(register) : '',
    paper.cover({ register: 'events', cover: paper.coverFor(options.first ? 'events-welcome' : 'events', { month: calMonth(at) })!, headline: hl.text, highlight: hl.highlight, deck }),
    paper.headline({
      register,
      salutation: options.first ? `Welcome, ${name}. This is the weekend section.` : `Hi ${name}, the weekend’s nearly here.`,
      deck: c.lead,
      byline: { line1: 'Picked by your neighbours at CalgaryWatch', line2: options.interests.length ? `Chosen for ${englishList(options.interests.slice(0, 3).map((i) => interestLabel(i).toLowerCase()))}` : 'Chosen from listings we’ve checked' },
    }),
    ...sections,
    paper.ctaRow({ register, label: 'See all your plans', href: `${origin}/plans`, tone: 'weekend', top: 44 }),
    paper.signoff({ register, head: 'Have a good weekend.', body: `See you next Thursday, ${monthDay(nextWeekday(at, 'Thu'))}. Hit reply and tell us what you ended up going to, a real person reads it.` }),
    paper.footer({
      register, branding, why: EVENTS_REASON,
      links: paper.footerLinks({ origin, unsubscribeUrl: options.unsubscribeUrl }),
      recipient: maybeMask(options.recipient),
      slip: {
        since: options.readerSince && options.readerSince > 1_000_000_000_000 ? `Reader since ${monthYear(options.readerSince)}` : undefined,
        rows: [
          { name: 'Thursday picks', on: true, desc: `Thursdays · ${options.interests.length ? options.interests.slice(0, 3).map((i) => interestLabel(i).toLowerCase()).join(', ') : 'a bit of everything'}${area ? ` · near ${area} first` : ''}`, links: [{ label: 'Change', href: `${origin}/plans#emails`, ariaLabel: 'Change Thursday picks' }, { label: 'Stop', href: options.unsubscribeUrl, ariaLabel: 'Stop Thursday picks' }] },
          options.offerMonday
            ? { name: 'The Monday brief', on: false, desc: 'What was reported near home last week, in two minutes.', links: [{ label: 'Turn on', href: `${origin}/plans?email=monday#emails`, yellow: true, ariaLabel: 'Turn on the Monday brief' }] }
            : { name: 'The Monday brief', on: true, desc: 'Mondays · what was reported near home', links: [{ label: 'Change', href: `${origin}/plans#emails`, ariaLabel: 'Change the Monday brief' }] },
        ],
      },
    }),
  ];
  return withWeatherCss(paper.paperDocument({
    title: c.subject,
    preheader: options.first ? `Your first Thursday picks. ${deck}` : `${hl.text} ${deck}`.slice(0, 140),
    register, body, fontsOrigin: origin,
  }));
}

function pickText(i: PickItem, origin: string): string[] {
  const t = startOf(i);
  const when = isAllDay(i) ? `${longDayName(weekdayShort(t))}, all day` : `${longDayName(weekdayShort(t))} ${clock(t)}`;
  const where = [venueOf(i), i.distanceM != null ? pickDistance(i.distanceM)?.replace(/(\d+(?:\.\d+)?) km/, (_, n) => `${n} kilometres`).replace(/^In your area$/, 'in your area') : null, i.free ? 'Free' : null].filter(Boolean).join(', ');
  return [
    paper.textItem(`${when} · ${i.title} · ${where}${i.lineup?.summary ? ` · ${i.lineup.summary}` : ''}`),
    paper.textLinkLine('Details and I’m going', `${origin}${i.path}`, '  '),
  ];
}

export function renderEventsText(options: EventsEmailOptions): string {
  const { picks, branding, at } = options;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const c = eventsEmailContent(options);
  const area = options.area && options.area !== 'home' ? displayAreaName(options.area) : '';
  const weekend = new Set(weekendDays(at).map(dateKey));
  const weekendOnly = [...c.list, ...picks.going].every((p) => weekend.has(dateKey(startOf(p))));
  const hl = thursdayHeadline({ area, mode: c.mode, weekendOnly });
  const name = firstName(options.displayName);
  const lines: string[] = [
    paper.textMasthead([options.first ? 'Your first Thursday picks' : 'Thursday picks', longDate(at), area || 'Calgary', 'The weekend section']),
    '',
    ...(options.newLook ? newLookText() : []),
    hl.text,
    paper.wrapText(picksDeck({ count: c.list.length, free: c.list.filter((i) => i.free).length, interests: options.interests.map((i) => interestLabel(i)), area, mode: c.mode })),
    '',
    options.first ? `Welcome, ${name}. This is the weekend section.` : `Hi ${name}, the weekend’s nearly here.`,
    paper.wrapText(c.lead),
  ];
  if (options.first) lines.push('', paper.wrapText(FIRST_HELLO));
  if (!options.area) lines.push('', paper.wrapText(NO_AREA_LINE), paper.textLinkLine('Add your neighbourhood', `${origin}/plans#area`));
  const plannerText = weekendWeatherText(options.weather, at, plannerFor(at, c.list, picks.going).length > 0);
  lines.push(...plannerText);
  const heroItem = c.mode === 'picks' ? c.list[0] : undefined;
  const heroFacts = heroItem ? pickFacts(heroItem) : null;
  const heroDress = Boolean(heroFacts && dressWarmIndex(options.weather?.forecast, [{ ...heroFacts, hero: true }]) === 0);
  let ticketWeather = false;
  const withWx = (i: PickItem, o: { style?: 'pill' | 'line'; dress?: boolean } = {}): string[] => {
    const wxLines = pickWeatherText(options.weather, i, o);
    if (wxLines.length) ticketWeather = true;
    const [item, ...rest] = pickText(i, origin);
    return [item, ...wxLines, ...rest];
  };
  if (picks.going.length) {
    lines.push(paper.textHeading('You’re Going'));
    for (const g of picks.going) lines.push(...withWx(g));
  }
  if (c.list.length) {
    lines.push(paper.textHeading(c.mode === 'fallback' ? 'Also On in Calgary' : 'Picked for You'));
    for (const i of c.list) lines.push(...withWx(i, i === heroItem ? { style: 'pill', dress: heroDress } : {}));
  }
  if (ticketWeather && !plannerText.length) lines.push('', paper.wrapText(WEEKEND_WEATHER_SOURCE.replace('°C', 'degrees Celsius')));
  if (c.mode === 'fallback') lines.push('', paper.textLinkLine('Everything on in Calgary', `${origin}/events`));
  if (options.offerMonday) lines.push(paper.textHeading('The Monday Brief'), paper.wrapText('We also write a short Monday edition: what happened near home last week.'), paper.textLinkLine('Add Mondays', `${origin}/plans?email=monday#emails`));
  lines.push('', paper.textLinkLine('See all your plans', `${origin}/plans`), '', 'Have a good weekend.', paper.wrapText(`See you next Thursday, ${monthDay(nextWeekday(at, 'Thu'))}. Hit reply and tell us what you ended up going to, a real person reads it.`), 'The CalgaryWatch desk, Calgary');
  lines.push(...footerText({ why: EVENTS_REASON, links: paper.footerLinks({ origin, unsubscribeUrl: options.unsubscribeUrl }), branding }));
  return paper.textDocument(lines);
}

// ── "Your week": both lists, the whole paper folded in the middle ──────────

export interface CombinedEmailOptions {
  summary: DigestSummary;
  picks: EventPicks;
  fallback?: EventPicks | null;
  interests: readonly EventInterestId[];
  /** Neighbourhood for event ranking copy; "home" for address-only readers. */
  area: string;
  displayName?: string;
  branding: DigestBranding;
  contribution?: DigestContribution;
  /** The one-time "new year, new look" hello (newLook.ts); the sender sets it from the week key. */
  newLook?: boolean;
  /** Fetched once per run (paper/weather.ts); undefined or a failed fetch = no weather, the email as before. */
  weather?: WeatherData | null;
  categories?: readonly IncidentCategory[];
  /** First combined email: explain once that two emails became one. */
  firstCombined?: boolean;
  /** Stops both lists; this is the message's List-Unsubscribe too. */
  unsubscribeAllUrl: string;
  unsubscribeMondayUrl: string;
  unsubscribeEventsUrl: string;
  usual?: readonly number[];
  readerSince?: number | null;
  recipient?: string;
}

export function combinedEmailContent(options: CombinedEmailOptions) {
  const ev = eventsEmailContent({
    picks: options.picks, fallback: options.fallback, interests: options.interests, area: options.area,
    unsubscribeUrl: options.unsubscribeEventsUrl, branding: options.branding, at: options.summary.until,
  });
  const facts = {
    summary: options.summary,
    going: options.picks.going.map((g) => g.title),
    listed: ev.list.length,
    fallback: ev.mode === 'fallback',
  };
  const eventsLead = ev.mode === 'fallback' ? COMBINED_FALLBACK : ev.mode === 'going-only' ? COMBINED_GOING_ONLY : ev.lead;
  return {
    ...ev,
    eventsLead,
    subject: combinedSubject(facts),
    subline: combinedSubline(facts),
    lead: combinedLead(facts),
  };
}

function combinedFooterLinks(o: CombinedEmailOptions): paper.FooterLink[] {
  const links = paper.footerLinks({ origin: o.branding.origin, unsubscribeUrl: o.unsubscribeAllUrl, unsubscribeLabel: 'Unsubscribe from both' });
  return [...links, { label: 'Only stop safety reports', href: o.unsubscribeMondayUrl }, { label: 'Only stop event picks', href: o.unsubscribeEventsUrl }];
}

/**
 * What "Your week" can shed, in order, to stay under the Gmail clip
 * (QA round 2: weather plus a long going list pushed plausible Jan 4 weeks
 * past 100 KB, and a clipped email hides the footer's unsubscribe and
 * address). The first step is the full email; each later step drops the
 * least-read block first. The weekend forecast card repeats days 5 to 7 of the
 * week card; the extra picks are all behind "See all N picks".
 */
interface CombinedFit { weekendWeather: boolean; morePicks: number; reports: number; weekWeather: boolean }
const COMBINED_FITS: CombinedFit[] = [
  { weekendWeather: true, morePicks: 3, reports: 3, weekWeather: true },
  { weekendWeather: false, morePicks: 3, reports: 3, weekWeather: true },
  { weekendWeather: false, morePicks: 2, reports: 3, weekWeather: true },
  { weekendWeather: false, morePicks: 1, reports: 3, weekWeather: true },
  { weekendWeather: false, morePicks: 0, reports: 3, weekWeather: true },
  { weekendWeather: false, morePicks: 0, reports: 2, weekWeather: true },
  { weekendWeather: false, morePicks: 0, reports: 2, weekWeather: false },
];
/** Headroom under the clip for what the ESP adds (MIME wrapping is not counted by Gmail, but keep a margin). */
export const CLIP_TARGET_BYTES = paper.GMAIL_CLIP_BYTES - 1024;

/**
 * Send-time check (QA round 2): the renderers fit themselves under the clip,
 * so this only fires on data no fixture has seen. The email still goes (a
 * clipped email keeps its unsubscribe behind "View entire message"; a dropped
 * one reaches nobody), but the run log says so.
 */
export function warnIfClipped(tag: string, uid: string, html: string): void {
  const bytes = paper.htmlBytes(html);
  if (bytes >= paper.GMAIL_CLIP_BYTES) console.warn(`[${tag}] WARNING ${uid}: HTML is ${bytes} bytes, over the Gmail clip (${paper.GMAIL_CLIP_BYTES}); the footer will be behind "View entire message"`);
}

/** The first rendering in `steps` that fits the clip budget (the last one if none does). */
export function fitToClip<F>(steps: readonly F[], render: (fit: F) => string): string {
  let html = '';
  for (const step of steps) {
    html = render(step);
    if (paper.htmlBytes(html) < CLIP_TARGET_BYTES) return html;
  }
  return html;
}

export function renderCombinedHtml(options: CombinedEmailOptions): string {
  return fitToClip(COMBINED_FITS, (fit) => combinedHtml(options, fit));
}

function combinedHtml(options: CombinedEmailOptions, fit: CombinedFit): string {
  const { summary, picks, branding } = options;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const register = paper.registerFor('combined');
  const c = combinedEmailContent(options);
  const facts = factsFor(summary);
  const contribution = contributionAppliesToScope(options.contribution, summary.scope) ? options.contribution : undefined;
  const name = firstName(options.displayName);
  const hl = combinedHeadline(summary, c.list.length, picks.going.length);
  const caption = skyCaption(summary.until);
  const at = summary.until;

  // Looking ahead: picks per weekend day, the going day marked.
  const planner = plannerFor(at, c.list, picks.going);
  const ahead = planner.length
    ? glanceLabel('Looking ahead', `Your picks, ${shortDate(weekendDays(at)[0])} to ${shortDate(weekendDays(at)[2])}`)
      + picksByDay(planner.map((d) => ({ day: d.day, count: d.entries.length, going: d.entries.some((e) => e.going) })))
    : '';
  const tiles: paper.StatTile[] = [
    { figure: String(summary.total), label: summary.scope === 'city' ? 'reported in Calgary, past 7 days' : 'reported near home, past 7 days', tone: 'navy' },
    { figure: String(c.list.length), label: c.mode === 'fallback' ? 'things on this week' : 'picks for you this week', tone: 'card' },
    { figure: String(picks.going.length), label: picks.going.length === 1 ? `plan saved: ${weekdayShort(startOf(picks.going[0]))}, ${whenClock(picks.going[0])}` : picks.going.length ? 'plans saved' : 'plans saved so far', tone: 'tint' },
  ];
  const glance = paper.sectionRow({
    register, id: 'glance', top: 40,
    inner: paper.sectionHead({ register, title: 'Your week at a glance', meta: 'Near home last week, and the days ahead' }) + paper.spacer(18)
      + paper.statTiles(register, tiles)
      + glanceLabel('Looking back', `Reports ${summary.scope === 'city' ? 'across Calgary' : 'near home'}, ${rangeLabel(facts.days)}`)
      + conditionsBlock(summary, facts)
      + ahead,
  });

  const hero = c.mode === 'picks' ? c.list[0] : undefined;
  const more = c.list.filter((i) => i !== hero).slice(0, fit.morePicks);
  const back: string[] = [];
  // Fri to Sun forecast on its own night card, first thing in the back half
  // (days 5 to 7 of a Monday forecast, so it stays stamped). '' without a forecast.
  const weekendWx = fit.weekendWeather ? renderWeather('both', options.weather, { slot: 'weekend-row', now: at, labels: true, card: { title: 'The weekend ahead' } }) : '';
  if (weekendWx) back.push(paper.sectionRow({ register, half: 'back', top: 36, inner: weekendWx }));
  if (hero) back.push(paper.sectionRow({ register, half: 'back', top: 40, inner: paper.sectionHead({ register, half: 'back', title: 'Our pick of the week', meta: 'And more for the week, chosen from the things you told us you like.' }) + paper.spacer(16) + heroTicket(hero, origin) }));
  if (picks.going.length) back.push(paper.sectionRow({ register, half: 'back', top: 36, inner: paper.sectionHead({ register, half: 'back', title: 'You’re going', level: 3 }) + paper.spacer(14) + picks.going.slice(0, GOING_SHOWN.combined).map((g) => goingTicket(g, at, origin, 'events')).join(paper.spacer(12)) + goingMoreLink(picks.going.length - GOING_SHOWN.combined, origin) }));
  if (more.length) back.push(paper.sectionRow({ register, half: 'back', top: 24, inner: (c.mode === 'fallback' ? paper.sectionHead({ register, half: 'back', title: 'Also on in Calgary', level: 3 }) + paper.spacer(14) : '') + more.map((i) => pickTicket(i, origin, 'events', { dated: true })).join(paper.spacer(12)) }));
  const moreCount = c.list.length - (hero ? 1 : 0) - more.length;
  back.push(paper.sectionRow({ register, half: 'back', top: 12, inner: blockLink(c.mode === 'fallback' ? 'Everything on in Calgary' : moreCount > 0 ? `See all ${c.list.length} picks` : 'See everything on', `${origin}/${c.mode === 'fallback' ? 'events' : 'plans'}`) }));

  const thursdayChips: CornerChip[] = [
    ...options.interests.slice(0, 4).map((i): CornerChip => ({ label: interestLabel(i), href: `${origin}/plans#interests`, tone: 'interest', ariaLabel: `${interestLabel(i)}, change interests` })),
    { label: 'Change interests', href: `${origin}/plans#interests`, tone: 'blue' },
  ];

  const body = [
    recordMasthead(summary, {
      register: 'both', chip: 'Your week', issue: issueNo(summary.weekKey),
      ears: { left: { figure: String(summary.total), label: summary.scope === 'city' ? 'reports city-wide' : 'reports near home this week' }, right: { figure: String(c.list.length), label: c.mode === 'fallback' ? 'things on this week' : 'picks for the week' } },
      tabs: [{ label: 'Near home', href: '#near-home', shape: 'record' }, { label: 'Out and about', href: '#out-and-about', shape: 'weekend' }, { label: 'Your plans', href: '#your-plans', shape: 'plans' }],
    }),
    options.newLook ? newLookRow(register) : '',
    noteRow(register, contribution),
    paper.headline({ register, salutation: salutation(summary.until, name), text: hl.text, highlight: hl.highlight, deck: c.lead, byline: { line1: 'By your neighbours at CalgaryWatch', line2: '3 min read · Near home first, then out and about' } }),
    paper.cover({ register: 'both', cover: paper.coverFor('combined', { month: calMonth(at) })!, caption: caption ? { lead: caption.lead, rest: 'Safety news first, then your week, folded inside.' } : undefined }),
    options.firstCombined ? paper.sectionRow({ register, top: 32, inner: paper.noticeCard({ status: 'received', stamp: 'Your first Your week', level: 2, title: 'Two emails became one.', body: COMBINED_HELLO }) }) : '',
    glance,
    fit.weekWeather ? renderWeather('both', options.weather, { slot: 'week', now: summary.until }) : '',
    summary.highlights.length
      ? reportsSection(register, summary, facts, origin, { max: fit.reports, id: 'near-home', title: summary.scope === 'home' ? 'Near home' : undefined })
      : paper.sectionRow({ register, id: 'near-home', top: 40, inner: paper.sectionHead({ register, title: 'Near home', meta: leadParagraph(summary) }) }),
    paper.spacer(0) && paper.sectionRow({ register, top: 0, bottom: 40, inner: '' }),
    paper.fold({ deck: c.eventsLead, id: 'out-and-about' }),
    ...back,
    paper.sectionRow({
      register, half: 'back', top: 44, id: 'your-plans',
      inner: paper.sectionHead({ register, half: 'back', title: 'Yours, both halves', meta: 'Your plans, and the two lists this paper is built from.' }) + paper.spacer(16)
        + mondayCorner(register, summary, { summary, branding, unsubscribeUrl: options.unsubscribeMondayUrl, categories: options.categories, displayName: options.displayName, readerSince: options.readerSince }, [{ title: 'Thursday picks', sub: 'Things to do, folded into this email.', chips: thursdayChips }]),
    }),
    paper.ctaRow({ register, label: 'See your week on the map', href: `${origin}/map`, tone: 'record', top: 44, aside: paper.raw(`Tap “I’m going” on any event to get a reminder here next Monday. ${paper.textLink('See all your plans', `${origin}/plans`)}`) }),
    paper.signoff({ register, head: 'See you next Monday.', body: 'Have a good week in between. Hit reply, a real person reads it.' }),
    paper.footer({
      register, branding, why: COMBINED_REASON,
      links: combinedFooterLinks(options),
      recipient: maybeMask(options.recipient),
      slip: {
        since: options.readerSince && options.readerSince > 1_000_000_000_000 ? `Reader since ${monthYear(options.readerSince)}` : undefined,
        rows: [
          { name: 'The Monday brief', on: true, desc: mondaySlip(summary, { origin, unsubscribeUrl: options.unsubscribeMondayUrl, thursdayOn: true }).rows[0].desc, links: [{ label: 'Change', href: `${origin}/plans#emails`, ariaLabel: 'Change the Monday brief' }, { label: 'Stop', href: options.unsubscribeMondayUrl, ariaLabel: 'Stop the Monday brief' }] },
          { name: 'Thursday picks', on: true, desc: 'Folded into this email, so no separate Thursday one', links: [{ label: 'Change', href: `${origin}/plans#emails`, ariaLabel: 'Change Thursday picks' }, { label: 'Stop', href: options.unsubscribeEventsUrl, ariaLabel: 'Stop Thursday picks' }] },
        ],
      },
    }),
  ];
  return withWeatherCss(paper.paperDocument({
    title: c.subject,
    preheader: contribution?.preheader?.trim() || `${hl.text} ${c.lead}`.slice(0, 140),
    register, body, fontsOrigin: origin,
  }));
}

export function renderCombinedText(options: CombinedEmailOptions): string {
  const { summary, picks, branding } = options;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const c = combinedEmailContent(options);
  const facts = factsFor(summary);
  const contribution = contributionAppliesToScope(options.contribution, summary.scope) ? options.contribution : undefined;
  const hl = combinedHeadline(summary, c.list.length, picks.going.length);
  const lines: string[] = [
    paper.textMasthead(['Your week', longDate(summary.until), editionWord(summary)]),
    '',
    ...(options.newLook ? newLookText() : []),
    ...noteText(contribution),
    salutation(summary.until, firstName(options.displayName)),
    '',
    hl.text,
    paper.wrapText(c.lead),
  ];
  if (options.firstCombined) lines.push('', paper.wrapText(COMBINED_HELLO));
  lines.push(
    paper.textHeading('Your Week at a Glance'),
    paper.textItem(`${summary.total} reported ${summary.scope === 'city' ? 'in Calgary' : 'near home'}, past 7 days`),
    paper.textItem(`${c.list.length} ${c.mode === 'fallback' ? 'things on this week' : 'picks for you this week'}`),
    paper.textItem(`${picks.going.length} ${picks.going.length === 1 ? 'plan' : 'plans'} saved`),
  );
  if (facts.days.length) lines.push(paper.textItem(`Looking back: ${conditionsSentence(summary, facts.days)} By day: ${facts.days.map((d) => `${d.label} ${d.count}`).join(', ')}.`));
  lines.push(...weatherTextLines(renderWeatherText('both', options.weather, { slot: 'week', now: summary.until })));
  lines.push(...reportsText(summary, facts, origin, 3, 'Near Home'));
  if (!summary.highlights.length) lines.push(paper.textHeading('Near Home'), paper.wrapText(leadParagraph(summary)));
  lines.push(paper.textHeading('Out and About'), paper.wrapText(c.eventsLead));
  lines.push(...weatherTextLines(renderWeatherText('both', options.weather, { slot: 'weekend-row', now: summary.until, card: { title: 'The Weekend Ahead' } })));
  if (picks.going.length) {
    lines.push(paper.textHeading('You’re Going'));
    for (const g of picks.going) lines.push(...pickText(g, origin));
  }
  if (c.list.length) {
    lines.push(paper.textHeading(c.mode === 'fallback' ? 'Also On in Calgary' : 'Picked for You'));
    for (const i of c.list) lines.push(...pickText(i, origin));
  }
  if (c.mode === 'fallback') lines.push('', paper.textLinkLine('Everything on in Calgary', `${origin}/events`));
  lines.push('', paper.textLinkLine('See your week on the map', `${origin}/map`), paper.textLinkLine('See all your plans', `${origin}/plans`));
  lines.push('', 'See you next Monday.', paper.wrapText('Have a good week in between. Hit reply, a real person reads it.'), 'The CalgaryWatch desk, Calgary');
  lines.push(...footerText({ why: COMBINED_REASON, links: combinedFooterLinks(options), branding }));
  return paper.textDocument(lines);
}

/** For tests and previews: the helpers that decide what the glance shows. */
export const __test = { glanceDays, factsFor, sourcesLine, reportMeta, weekendDays, countdown, clock, spell };
