/**
 * The instant-alert email: "stop press" (emailv4 DIRECTION S9 + S10, approved
 * mockups emails/alerts/*). Rendered once for both the sender and the preview
 * so the two can never drift.
 *
 * Read in three seconds: the red band answers what (the headline), where and
 * how far (the time line), and what to do (the safety sentence with a tel:911
 * link). The panels below only back it up: where and how far set big, the
 * sources, why the reader got it, and other reports near them.
 *
 * Three variants, chosen from real data only:
 *   - home       a report in a place the reader watches;
 *   - held       it came in during the reader's quiet hours and is delivered
 *                on the first run after they end (selectAlerts drops it while
 *                quiet, the cursor does not move, so the next run picks it up);
 *                the band turns navy with "Resolved overnight" when a neighbour
 *                has already marked it resolved;
 *   - emergency  alertEmergencyAlways: siren roundel, the official wording
 *                quoted word for word with its source, never a distance.
 *
 * Honesty rules (emailv4 DATA.md, S9 NOTES): a distance is printed only when
 * the pin is a real spot and we know the point it is measured from; 0 counts
 * are hidden; "an official record lines up" never becomes "police verified";
 * nothing here invents a cross street, a status or an instruction from the
 * source. Images are kit marks sent as inline cid parts (paperImages).
 */

import type { Incident, IncidentCategory } from '../../src/types/index.js';
import { isCommunityFacingIncident } from '../../src/types/index.js';
import { zoneMatchesIncident, type AlertPreferences, type QuietHours, type WatchZone } from '../../src/lib/alerts.js';
import { distanceMetres } from '../../src/lib/digest.js';
import { calgaryDateTimeFormat, CALGARY_TZ } from '../../src/lib/calgaryTz.js';
import * as paper from '../digest/paper/index.js';
import type { InlineImage, OutgoingEmail } from '../digest/send.js';
import { validateImages } from '../digest/images.js';
import { NO_WEATHER, type WeatherWarning } from '../digest/paper/weather.js';
import { renderWeather, renderWeatherText, withWeatherCss } from '../digest/paper/weatherRender.js';

const { INK, NIGHT, FONT, CATEGORY, esc, t, raw, font, table, href, markImg, spacer } = paper;
const D = FONT.display;
const DC = FONT.condensed;

export type AlertVariant = 'home' | 'held' | 'held-resolved' | 'emergency';

export interface RenderedAlert {
  subject: string;
  html: string;
  text: string;
  /** Deep link to the alert settings, carried into List-Unsubscribe. */
  unsubscribeUrl: string;
  /** Inbox preview line. */
  preheader: string;
  /** Kit art the HTML references, as cid parts (put on OutgoingEmail.inline). */
  inline: InlineImage[];
  variant: AlertVariant;
}

export interface AlertRenderContext {
  /** CASL sender identity. The sender always passes it; without it the legal block is left out (preview only). */
  branding?: paper.Branding;
  /** Shown as "Sent to ..." in the footer. */
  recipient?: string;
  /** The reader's alert settings (zones, quiet hours, categories, emergencies). */
  prefs?: AlertPreferences;
  /** Geocoded home address, when known. Distances from home need it. */
  home?: { lat: number; lng: number } | null;
  /** Other recent reports in the reader's places ("Also near you"). Use pickNearby. */
  nearby?: Incident[];
  /** Origin serving /fonts/email (condensed headline face). */
  fontsOrigin?: string;
  /**
   * ECCC alerts for the City of Calgary zone, fetched once per run at send
   * time (paper/weather.ts). Only a warning or watch in effect prints, as one
   * "Also in effect" card; null, [] or advisories print nothing.
   */
  weatherWarnings?: WeatherWarning[] | null;
}

// ---------------------------------------------------------------------------
// Small pure helpers (exported for tests and the sender)
// ---------------------------------------------------------------------------

function escapeHtml(s: string): string {
  return esc(s);
}

/**
 * A subject line is a header, not HTML — escaping it would show `&amp;` to the
 * reader. What actually matters is that a report title cannot inject a newline
 * (header splitting) or run unboundedly long. Replace every control character
 * with a space, collapse whitespace, cap the length.
 */
export function sanitizeSubject(s: string): string {
  const clean = Array.from(s, (ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f ? ' ' : ch;
  })
    .join('')
    // Bidi overrides and invisible format characters (a title can carry U+202E to fake "gnp.exe").
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > 150 ? `${clean.slice(0, 147)}...` : clean;
}

/** One line of plain text from a data field: no control characters, collapsed spaces. */
function oneLine(s: string | undefined | null): string {
  return Array.from(s ?? '', (ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f ? ' ' : ch;
  }).join('').replace(/\s+/g, ' ').trim();
}

function formatter(tz: string | undefined, options: Intl.DateTimeFormatOptions): { format(d: Date | number): string } {
  if (!tz || tz === CALGARY_TZ) return calgaryDateTimeFormat('en-CA', options);
  try {
    return new Intl.DateTimeFormat('en-CA', { ...options, timeZone: tz });
  } catch {
    return calgaryDateTimeFormat('en-CA', options);
  }
}

/** "9:29 pm", "7:00 am" in the reader's zone (Calgary when unset). */
export function clockTime(ms: number, tz?: string): string {
  const s = formatter(tz, { hour: 'numeric', minute: '2-digit', hour12: true }).format(ms);
  return s.replace(/\s*a\.?\s?m\.?/i, ' am').replace(/\s*p\.?\s?m\.?/i, ' pm').replace(/\u202f|\u00a0/g, ' ').trim();
}

/** "Fri 9:41 pm" */
export function sendClock(ms: number, tz?: string): string {
  const day = formatter(tz, { weekday: 'short' }).format(ms).replace(/\.$/, '');
  return `${day} ${clockTime(ms, tz)}`;
}

/** An hour of the day as a reader says it: 22 → "10 pm", 7 → "7 am", 0 → "midnight", 12 → "noon". */
export function hourWords(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h === 0) return 'midnight';
  if (h === 12) return 'noon';
  return h < 12 ? `${h} am` : `${h - 12} pm`;
}

/** "12 minutes ago", "3 hours ago", "just now". Past only; a future stamp reads "just now". */
export function agoWords(ts: number, now: number): string {
  const mins = Math.max(0, Math.round((now - ts) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} ${mins === 1 ? 'minute' : 'minutes'} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

/** The reader's local hour at `ms` in an IANA zone, or null if the zone is unusable. */
function localHour(ms: number, tz: string): number | null {
  try {
    const v = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: false })
      .formatToParts(new Date(ms)).find((p) => p.type === 'hour')?.value;
    const n = Number(v);
    return Number.isFinite(n) ? n % 24 : null;
  } catch {
    return null;
  }
}

function inWindow(hour: number, q: QuietHours): boolean {
  if (q.startHour === q.endHour) return false;
  return q.startHour < q.endHour ? hour >= q.startHour && hour < q.endHour : hour >= q.startHour || hour < q.endHour;
}

/**
 * True when this alert was held by the reader's quiet hours: it came in inside
 * the window and is going out after it closed. Emergencies are never held.
 * Needs the reader's own timezone: without one the window was applied in UTC
 * and we cannot honestly say "held until 7 am".
 */
export function wasHeld(incident: Incident, prefs: AlertPreferences | undefined, now: number): boolean {
  if (!prefs?.quietHours || !prefs.timezone || incident.category === 'emergency') return false;
  const at = localHour(incident.timestamp, prefs.timezone);
  const nowHour = localHour(now, prefs.timezone);
  if (at == null || nowHour == null) return false;
  return inWindow(at, prefs.quietHours) && !inWindow(nowHour, prefs.quietHours);
}

/**
 * Whether the pin is a real spot we may measure from. Neighbours' own reports
 * are, unless pinned at a community anchor. Feed records mostly are not (311
 * places requests at the community centre; weather and emergency alerts cover
 * an area), except the point feeds below.
 */
export function pinIsExact(i: Incident): boolean {
  if (i.category === 'emergency') return false;
  if (i.location_precision === 'neighborhood') return false;
  if (!Number.isFinite(i.lat) || !Number.isFinite(i.lng)) return false;
  if (isCommunityFacingIncident(i)) return true;
  return i.source_type === '511_alberta_traffic' || i.source_type === 'calgary_water_main_breaks';
}

/** The first of the reader's places this report falls in. */
export function matchedZone(i: Incident, prefs?: AlertPreferences): WatchZone | undefined {
  return prefs?.zones.find((z) => zoneMatchesIncident(z, i));
}

interface Measure { metres: number; from: string; ringM?: number }

/**
 * Metres from the point the reader cares about: a coordinate zone's centre
 * (with its ring), or the geocoded home for a home-area match. Null whenever
 * either end is not a real point.
 */
export function measureFor(i: Incident, ctx: AlertRenderContext): Measure | null {
  if (!pinIsExact(i)) return null;
  const zone = matchedZone(i, ctx.prefs);
  if (zone && zone.lat != null && zone.lng != null && zone.radiusM > 0) {
    return { metres: distanceMetres({ lat: zone.lat, lng: zone.lng }, { lat: i.lat, lng: i.lng }), from: zone.label, ringM: zone.radiusM };
  }
  if (ctx.home && (!zone || zone.id === 'home')) {
    const ring = zone && zone.radiusM > 0 ? zone.radiusM : undefined;
    return { metres: distanceMetres(ctx.home, { lat: i.lat, lng: i.lng }), from: 'Home', ringM: ring };
  }
  return null;
}

/**
 * "Also near you": other recent reports in the reader's places, held to the
 * same bar as an alert (community-facing, allowed category, in a zone), not
 * already in this alert, from the last `windowMs`, nearest first when we can
 * measure, newest first otherwise. At most 3.
 */
export function pickNearby(input: {
  incidents: Incident[];
  alerts: Incident[];
  prefs: AlertPreferences;
  now: number;
  home?: { lat: number; lng: number } | null;
  windowMs?: number;
}): Incident[] {
  const windowMs = input.windowMs ?? NEARBY_WINDOW_MS;
  const taken = new Set(input.alerts.map((a) => a.id));
  const ctx: AlertRenderContext = { prefs: input.prefs, home: input.home };
  return input.incidents
    .filter((i) => !taken.has(i.id))
    .filter((i) => i.timestamp <= input.now && i.timestamp > input.now - windowMs)
    .filter((i) => i.category !== 'emergency' && isCommunityFacingIncident(i))
    .filter((i) => input.prefs.categories.length === 0 || input.prefs.categories.includes(i.category))
    .filter((i) => input.prefs.zones.some((z) => zoneMatchesIncident(z, i)))
    .map((i) => ({ i, m: measureFor(i, ctx)?.metres }))
    .sort((a, b) => (a.m ?? Infinity) - (b.m ?? Infinity) || b.i.timestamp - a.i.timestamp)
    .slice(0, 3)
    .map((x) => x.i);
}

/** The sender's incident load always reaches at least this far back. */
export const NEARBY_WINDOW_MS = 6 * 60 * 60 * 1000;

const TOPIC: Record<IncidentCategory, string> = {
  crime: 'Police and crime',
  traffic: 'Traffic and roads',
  infrastructure: 'Water and utilities',
  weather: 'Weather',
  emergency: 'Fire and emergencies',
};

/** What to do. Guidance, never a claim about the incident. */
function safetyLine(i: Incident, resolved: boolean): string {
  if (resolved) return 'A neighbour marked it resolved. Nothing to do. In danger right now? Call 911.';
  switch (i.category) {
    case 'emergency': return 'Follow official instructions. In danger right now? Call 911.';
    case 'crime': return 'Give the area room and follow any officers’ directions. In danger right now? Call 911.';
    case 'traffic': return 'Give the area room and expect delays. In danger right now? Call 911.';
    case 'infrastructure': return 'Avoid the area if you can. In danger right now? Call 911.';
    case 'weather': return 'Take care if you head out. In danger right now? Call 911.';
    default: return 'Follow official instructions. In danger right now? Call 911.';
  }
}

function sourceName(i: Incident): string {
  if (isCommunityFacingIncident(i)) return 'a neighbour';
  return oneLine(i.source_name) || 'an official feed';
}

function place(i: Incident): string {
  return oneLine(i.neighborhood) || 'Calgary';
}

function isHomeZone(z: WatchZone | undefined): boolean {
  return Boolean(z && (z.id === 'home' || z.label === 'Home'));
}

function possessive(label: string): string {
  return label === 'Home' ? 'home' : label;
}

function quietWords(q: QuietHours): string {
  return `${hourWords(q.startHour)} to ${hourWords(q.endHour)}`;
}

// ---------------------------------------------------------------------------
// HTML pieces (kit primitives, stop register)
// ---------------------------------------------------------------------------

function row(inner: string, pad = '12px 20px 0'): string {
  return `<tr><td class="cw-px" style="padding:${pad}">${inner}</td></tr>`;
}

function card(inner: string, options: { tint?: boolean; radius?: number; pad?: string; cls?: string } = {}): string {
  const bg = options.tint ? INK.tint : '#FFFFFF';
  const cls = options.tint ? 'cw-tint' : 'cw-card';
  return `${table({ bg, cls: `${cls}${options.cls ? ` ${options.cls}` : ''}`, style: `border-radius:${options.radius ?? 14}px;border:1px solid transparent` })}<tr><td class="cw-al-cp" style="padding:${options.pad ?? '24px 26px'}">${inner}</td></tr></table>`;
}

interface BandOptions {
  clock: string;
  chip: string;
  ago: paper.Text;
  headline: string;
  safety: string;
  emergency: boolean;
  resolved: boolean;
}

/** The band: lockup + clock (or siren), chip + time line, condensed h1, safety line, skyline foot. */
function band(o: BandOptions): string {
  const bg = o.resolved ? INK.navy : INK.red;
  const cls = o.resolved ? 'cw-band cw-al-navy' : 'cw-band cw-al-red';
  const chipInk = o.resolved ? INK.navy : INK.redInk;
  const safety = esc(o.safety).replace('Call 911', '<a href="tel:911" style="color:#FFFFFF;text-decoration:underline">Call 911</a>');
  const right = o.emergency
    ? `<td align="right" valign="middle" width="76" class="cw-al-siren" style="width:76px">${markImg('stop-siren', 72, { alt: '', cls: 'cw-al-sirenimg' })}</td>`
    : `<td align="right" valign="middle" class="cw-hide-m" style="${font(600, 15, 20)};color:#FFFFFF">${esc(o.clock)}</td>`;
  return `<tr><td class="cw-px" style="padding:20px 20px 0">${table({ bg, cls, style: 'border-radius:14px;border:1px solid transparent' })}`
    + `<tr><td class="cw-al-bp" style="padding:24px 32px 0">${table()}<tr><td valign="middle" style="font-size:0;line-height:0">${table({ width: 'auto' })}<tr>`
    + `<td valign="middle" width="48" style="width:48px">${markImg('stop-emblem-white', 38, { style: 'width:38px' })}</td>`
    + `<td valign="middle" class="cw-al-wm" style="${font(800, 23, '1', D)};letter-spacing:-0.8px;color:#FFFFFF">CalgaryWatch</td></tr></table></td>${right}</tr></table></td></tr>`
    + `<tr><td class="cw-al-bp" style="padding:22px 32px 0"><span class="cw-al-chip" style="display:inline-block;background:#FFFFFF;color:${chipInk};${font(800, 14, '1')};padding:8px 13px;border-radius:999px;vertical-align:middle;border:1px solid transparent">${esc(o.chip)}</span>`
    + `<span style="display:inline-block;vertical-align:middle;padding:6px 0 6px 10px;${font(700, 16, 20)};color:#FFFFFF">${t(o.ago)}</span></td></tr>`
    + `<tr><td class="cw-al-bp" style="padding:16px 32px 0"><h1 class="cw-xl-stop cw-al-hl" style="margin:0;${font(800, 48, 48, DC)};letter-spacing:-0.2px;color:#FFFFFF;mso-line-height-rule:exactly">${esc(o.headline)}</h1></td></tr>`
    + `<tr><td class="cw-al-bp" style="padding:16px 32px 6px"><p style="margin:0;${font(700, 19, 28)};color:#FFFFFF">${safety}</p></td></tr>`
    + `<tr><td style="padding:0;font-size:0;line-height:0;border-radius:0 0 14px 14px">${markImg('stop-band-skyline', 560, { style: 'width:100%;max-width:560px;border-radius:0 0 14px 14px' })}</td></tr>`
    + `</table></td></tr>`;
}

function heldCard(o: { until: string; title: string; body: string; status: string }): string {
  const [num, mer] = o.until.split(' ');
  const tile = `${table({ width: '104', bg: INK.navy, cls: 'cw-al-tile', style: 'border-radius:10px;border:1px solid transparent' })}<tr><td align="center" style="padding:14px 8px 12px">`
    + `<div style="${font(700, 14, 18)};color:#FFFFFF">Held until</div>`
    + `<div class="cw-al-held" style="${font(800, 38, 40, DC)};color:#FFFFFF;letter-spacing:-0.4px;padding-top:2px">${esc(num)}</div>`
    + `<div style="${font(700, 14, 18)};color:#FFFFFF">${esc(mer ?? '')}</div></td></tr></table>`;
  const inner = `${table({ cls: 'cw-stack-z' })}<tr><td valign="top" width="120" style="width:120px">${tile}</td>`
    + `<td valign="top" class="cw-al-heldtxt" style="padding-left:16px"><h2 class="cw-navy" style="margin:0;${font(800, 21, 26, D)};letter-spacing:-0.4px;color:${INK.navy}">${esc(o.title)}</h2>`
    + `<p class="cw-body" style="margin:6px 0 0;${font(400, 16, 24)};color:${INK.body}">${esc(o.body)}</p>`
    + `<p class="cw-navy" style="margin:10px 0 0;${font(800, 16, 22)};color:${INK.navy}">${esc(o.status)}</p></td></tr></table>`;
  return row(card(inner, { pad: '22px 22px' }));
}

function officialCard(o: { quote: string; source: string; issued: string; url?: string }): string {
  const link = o.url && /^https?:\/\//i.test(o.url)
    ? `<p style="margin:10px 0 0;${font(700, 15, 22)}">${paper.textLink('Read the full alert', o.url, { block: true })}</p>` : '';
  const cite = o.url && /^https?:\/\//i.test(o.url) ? ` cite="${href(o.url)}"` : '';
  const inner = `<h2 class="cw-navy" style="margin:0;${font(800, 20, 25, D)};letter-spacing:-0.3px;color:${INK.navy}">What the alert says, word for word</h2>`
    + `${table({ style: 'margin-top:14px' })}<tr><td valign="top" width="30" class="cw-al-q" style="width:30px;${font(800, 34, 30, D)};color:${INK.red}" aria-hidden="true">&ldquo;</td>`
    + `<td valign="top"><blockquote${cite} style="margin:0;padding:0"><p class="cw-ink" style="margin:0;${font(500, 18, 28)};color:${INK.navy}">${esc(o.quote)}</p></blockquote>`
    + `<p class="cw-mut" style="margin:12px 0 0;${font(600, 14, 21)};color:${INK.muted}">${esc(o.source)}, issued ${esc(o.issued)}. We quote official alerts exactly and never rewrite them.</p>${link}</td></tr></table>`;
  return row(card(inner, { pad: '24px 26px 20px' }));
}

function distanceBar(metres: number, ringM: number): string {
  const pct = Math.max(6, Math.min(96, Math.round((metres / ringM) * 100)));
  return `${table({ style: 'margin-top:12px' })}<tr>`
    + `<td bgcolor="${INK.navy}" class="cw-al-fill" height="10" width="${pct}%" style="width:${pct}%;height:10px;background:${INK.navy};border-radius:5px 0 0 5px;font-size:0;line-height:0">&nbsp;</td>`
    + `<td bgcolor="${INK.red}" class="cw-al-pin" height="10" width="10" style="width:10px;height:10px;background:${INK.red};font-size:0;line-height:0">&nbsp;</td>`
    + `<td bgcolor="${INK.tint}" class="cw-al-trk" height="10" style="height:10px;background:${INK.tint};border-radius:0 5px 5px 0;font-size:0;line-height:0">&nbsp;</td></tr></table>`;
}

interface FactsOptions {
  where: string;
  whereNote?: string;
  measure: Measure | null;
  /** When there is no distance: the right column says this instead. */
  farTitle?: string;
  farNote?: string;
  pairs: [string, string, string?][];
}

function factsPanel(o: FactsOptions): string {
  const label = (s: string) => `<p class="cw-mut" style="margin:0;${font(600, 15, 20)};color:${INK.muted}">${esc(s)}</p>`;
  const left = `${label('Where')}<p class="cw-navy cw-al-ans" style="margin:6px 0 0;${font(800, 24, 28, D)};letter-spacing:-0.5px;color:${INK.navy}">${esc(o.where)}</p>`
    + (o.whereNote ? `<p class="cw-body" style="margin:6px 0 0;${font(400, 16, 24)};color:${INK.body}">${esc(o.whereNote)}</p>` : '');
  let right = '';
  if (o.measure) {
    const m = o.measure;
    const from = m.from === 'Home' ? 'from home' : `from ${m.from}`;
    right = `${label('How far')}<p style="margin:6px 0 0"><span class="cw-navy cw-al-big" style="${font(800, 46, 46, DC)};letter-spacing:-0.2px;color:${INK.navy}">${t(paper.distance(m.metres))}</span>`
      + `<span class="cw-navy" style="${font(800, 19, 24, D)};color:${INK.navy};padding-left:4px">${esc(from)}</span></p>`
      + (m.ringM ? distanceBar(m.metres, m.ringM)
        + `${table({ style: 'margin-top:6px' })}<tr><td class="cw-mut" style="${font(600, 13, 18)};color:${INK.muted}">${esc(m.from)}</td>`
        + `<td align="right" class="cw-mut" style="${font(600, 13, 18)};color:${INK.muted}">Edge of your ${t(paper.distance(m.ringM))} ring</td></tr></table>` : '')
      + (m.metres <= 2400 ? `<p class="cw-body" style="margin:10px 0 0;${font(400, 16, 24)};color:${INK.body}">${esc(walkWords(m.metres))}</p>` : '');
  } else if (o.farTitle) {
    right = `${label('How far')}<p class="cw-navy cw-al-ans" style="margin:6px 0 0;${font(800, 24, 28, D)};letter-spacing:-0.5px;color:${INK.navy}">${esc(o.farTitle)}</p>`
      + (o.farNote ? `<p class="cw-body" style="margin:6px 0 0;${font(400, 16, 24)};color:${INK.body}">${esc(o.farNote)}</p>` : '');
  }
  const top = right
    ? `${table({ cls: 'cw-stack' })}<tr><td valign="top" width="46%" class="cw-al-col" style="width:46%;padding-right:24px">${left}</td><td valign="top" class="cw-al-col2">${right}</td></tr></table>`
    : left;
  const kv = o.pairs.length
    ? `${spacer(18)}${table({ bg: INK.tint, cls: 'cw-tint', style: 'border-radius:10px;border:1px solid transparent' })}<tr><td style="padding:18px 18px 4px">${table({ cls: 'cw-nrow' })}`
      + o.pairs.map(([k, v, note]) => `<tr><td valign="top" width="128" class="cw-mut" style="width:128px;padding:0 12px 14px 0;${font(600, 15, 22)};color:${INK.muted}">${esc(k)}</td>`
        + `<td valign="top" class="cw-navy" style="padding:0 0 14px;${font(700, 16, 22)};color:${INK.navy}">${esc(v)}${note ? `<br><span class="cw-body" style="${font(400, 15, 22)};color:${INK.body}">${esc(note)}</span>` : ''}</td></tr>`).join('')
      + `</table></td></tr></table>`
    : '';
  return row(card(top + kv, { pad: '24px 26px 26px' }));
}

export function walkWords(metres: number): string {
  const mins = Math.max(1, Math.round(metres / 80));
  return `About ${mins === 8 || mins === 11 || mins === 18 ? 'an' : 'a'} ${mins}-minute walk.`;
}

function whyCard(o: { sentence: string; chips: paper.Text[]; settingsUrl: string }): string {
  const chips = o.chips.map((c) => `<span class="cw-chip cw-card cw-navy" style="display:inline-block;margin:0 4px 8px 0;background:#FFFFFF;color:${INK.navy};${font(800, 14, '1')};padding:8px 13px;border-radius:999px;vertical-align:middle;border:1px solid transparent">${t(c)}</span>`).join('');
  const inner = `<h2 class="cw-navy" style="margin:0;${font(800, 17, 22, D)};letter-spacing:-0.2px;color:${INK.navy}">Why you got this</h2>`
    + `<p class="cw-body" style="margin:6px 0 12px;${font(400, 16, 24)};color:${INK.body}">${esc(o.sentence)}</p>`
    + (chips ? `<div style="font-size:0">${chips}</div>` : '')
    + `<p style="margin:6px 0 0;${font(700, 15, 22)}">${paper.textLink('Change what you get alerts about', o.settingsUrl, { block: true })}</p>`;
  return row(card(inner, { tint: true, pad: '20px 22px 12px' }));
}

interface AlsoRow { category: IncidentCategory; title: string; href: string; meta: paper.Text }

function alsoSection(o: { title: string; intro: string; rows: AlsoRow[] }): string {
  if (!o.rows.length) return '';
  const head = `${table()}<tr><td style="padding:0 6px"><h2 class="cw-navy" style="margin:0;${font(800, 23, 27, D)};letter-spacing:-0.5px;color:${INK.navy}">${esc(o.title)}</h2>`
    + `<p class="cw-mut" style="margin:4px 0 0;${font(400, 15, 22)};color:${INK.muted}">${esc(o.intro)}</p></td></tr></table>`;
  const rows = o.rows.map((r, n) => {
    const c = CATEGORY[r.category] ?? CATEGORY.crime;
    return `<tr><td style="padding:${n ? '12px' : '0'} 0 ${n === o.rows.length - 1 ? '0' : '6px'}">`
      + `<a href="${href(r.href)}" class="cw-navy" style="display:block;padding:10px 0 4px;${font(800, 18, 23, D)};letter-spacing:-0.3px;color:${INK.navy};text-decoration:none">${esc(r.title)}</a>`
      + `<div style="padding-top:4px"><span class="cw-chip cw-al-cat-${r.category}" style="display:inline-block;background:${c.bg};color:${c.fg};${font(800, 13, '1')};padding:6px 10px;border-radius:999px;vertical-align:middle;border:1px solid transparent">${esc(c.label)}</span>`
      + `<span class="cw-mut" style="vertical-align:middle;padding-left:8px;${font(600, 14, 20)};color:${INK.muted}">${t(r.meta)}</span></div></td></tr>`;
  }).join('');
  return row(head, '28px 20px 0') + row(card(`${table()}${rows}</table>`, { pad: '12px 24px 20px' }));
}

/** Extra rules for the alert parts (dark ×3, forced colours, narrow screens). Appended to the kit sheet. */
export const ALERT_CSS = paper.minifyCss(`
@media only screen and (max-width:480px){
.cw-al-bp{padding-left:22px!important;padding-right:22px!important}
.cw-al-wm{font-size:20px!important;letter-spacing:-0.6px!important}
.cw-al-cp{padding:20px 18px!important}
.cw-al-col{padding:0 0 18px!important}
}
@media only screen and (max-width:360px){
.cw-al-hl{font-size:32px!important;line-height:34px!important}
.cw-al-wm{font-size:17px!important;letter-spacing:-0.4px!important}
.cw-al-siren{width:60px!important}
.cw-al-sirenimg{width:56px!important;height:auto!important}
.cw-al-big{font-size:34px!important;line-height:36px!important}
}
@media only screen and (max-width:300px){
.cw-al-heldtxt{padding:12px 0 0!important}
}
@media (prefers-color-scheme:dark){
.cw-al-red{background:#B3302A!important}
.cw-al-navy{background:${INK.navy}!important}
.cw-al-tile{background:${NIGHT.ground}!important}
.cw-al-fill{background:${INK.cyan}!important}
.cw-al-pin{background:#FF8A7E!important}
.cw-al-trk{background:${NIGHT.ground}!important}
.cw-al-q{color:#FF8A7E!important}
.cw-cell-x,.cw-btn-x{background:${NIGHT.ink}!important;color:${INK.navy}!important;border-color:${NIGHT.ink}!important}
.cw-al-cat-crime{background:#5A2219!important;color:#FFD9D1!important}
.cw-al-cat-traffic{background:#4A3B00!important;color:#FFE7A1!important}
.cw-al-cat-infrastructure{background:#0D3D45!important;color:#C9EEF3!important}
.cw-al-cat-weather{background:#2A3A55!important;color:#DCE3EE!important}
}
[data-ogsc] .cw-al-q{color:#FF8A7E!important}
[data-ogsb] .cw-al-red{background:${INK.red}!important}
[data-ogsb] .cw-al-navy{background:${INK.navy}!important}
[data-ogsb] .cw-al-tile{background:${NIGHT.ground}!important}
[data-ogsb] .cw-al-fill{background:${INK.cyan}!important}
[data-ogsb] .cw-al-trk{background:${NIGHT.ground}!important}
[data-ogsb] .cw-cell-x,[data-ogsb] .cw-btn-x{background:${NIGHT.ink}!important;color:${INK.navy}!important}
@media (forced-colors:active){
.cw-band{border:2px solid CanvasText!important}
.cw-al-chip,.cw-al-tile{border:1px solid CanvasText!important}
.cw-al-fill,.cw-al-pin{background:CanvasText!important;forced-color-adjust:none}
.cw-al-trk{border:1px solid CanvasText!important}
}
`);

// ---------------------------------------------------------------------------
// The email
// ---------------------------------------------------------------------------

/** Reports one alert email lists (the sender caps at 5 too; the renderer holds the clip budget on its own). */
export const MAX_ALERTS_SHOWN = 5;

export function renderAlertEmail(allAlerts: Incident[], now: number, origin: string, ctx: AlertRenderContext = {}): RenderedAlert {
  if (allAlerts.length === 0) throw new Error('renderAlertEmail: no alerts to render');
  const alerts = allAlerts.slice(0, MAX_ALERTS_SHOWN);
  const o = origin.replace(/\/$/, '');
  const settingsUrl = `${o}/map?settings=alerts`;
  const mapUrl = (i: Incident) => `${o}/map?i=${encodeURIComponent(i.id)}`;
  const tz = ctx.prefs?.timezone;
  const prefs = ctx.prefs;

  const lead = alerts[0];
  const emergency = lead.category === 'emergency';
  const held = !emergency && wasHeld(lead, prefs, now);
  const resolved = held && lead.feedback_resolved === true;
  const variant: AlertVariant = emergency ? 'emergency' : resolved ? 'held-resolved' : held ? 'held' : 'home';
  const zone = matchedZone(lead, prefs);
  const measure = emergency ? null : measureFor(lead, ctx);
  const where = place(lead);
  const came = clockTime(lead.timestamp, tz);
  const q = prefs?.quietHours ?? null;
  const overnight = q ? q.startHour > q.endHour : false;
  const title = oneLine(lead.title) || 'Report near you';

  // ── Subject + preheader: place and time first, so the notification alone is useful.
  const clock = clockTime(now, tz);
  const subjectLead = emergency ? `Emergency, ${where}, ${came}`
    : resolved ? `Resolved${overnight ? ' overnight' : ''}, ${where}, ${came}`
      : held ? `Held${overnight ? ' overnight' : ''}, ${where}, ${came}`
        : alerts.length > 1 ? `${alerts.length} reports near you, ${where}, ${came}`
          : `${where}, ${came}`;
  const subject = sanitizeSubject(`${subjectLead}: ${title}`);

  const distShort = measure ? paper.distanceParts(measure.metres).short : '';
  const fromWords = measure ? (measure.from === 'Home' ? 'from home' : `from ${measure.from}`) : '';
  const corroboration = (lead.feedback_corroborations ?? 0) > 0
    ? `${lead.feedback_corroborations} ${lead.feedback_corroborations === 1 ? 'neighbour' : 'neighbours'} saw it too.`
    : lead.official_match ? `${oneLine(lead.official_match.source_name) || 'An official'} record lines up.` : '';
  const preheaderText = [
    measure ? `${distShort} ${fromWords}, reported ${held ? `at ${came}` : agoWords(lead.timestamp, now)}.` : `${where}, ${emergency ? 'issued' : 'reported'} ${held ? `at ${came}` : agoWords(lead.timestamp, now)}.`,
    resolved ? 'Marked resolved.' : corroboration,
    'In danger right now? Call 911.',
  ].filter(Boolean).join(' ');

  // ── Band
  const chipWord = resolved ? `Resolved${overnight ? ' overnight' : ''}` : emergency ? 'Stop press · Emergency' : 'Stop press';
  const agoText = held ? `Came in ${came}` : agoWords(lead.timestamp, now);
  const ago = measure
    ? raw(`${esc(agoText)} · ${t(paper.distance(measure.metres))} ${esc(fromWords)}`)
    : `${agoText} · ${where}`;
  const safety = safetyLine(lead, resolved);

  const body: string[] = [];
  body.push(band({ clock: sendClock(now, tz), chip: chipWord, ago, headline: title, safety, emergency, resolved }));

  // ── Held card
  if (held && q) {
    const until = clockTime(Date.UTC(2000, 0, 1, q.endHour, 0), 'UTC');
    const untilShort = hourWords(q.endHour);
    body.push(heldCard({
      until,
      title: resolved ? `Held until ${untilShort}, and it’s already over.` : `We held this until ${untilShort}, as you asked.`,
      body: resolved
        ? `It came in at ${came}, during your quiet hours (${quietWords(q)}). A neighbour has since marked it resolved.`
        : `It came in at ${came}, inside your quiet hours (${quietWords(q)}).`,
      status: resolved ? 'Resolved. Nothing to do.' : `Not marked resolved as of ${clock}.`,
    }));
  }

  // ── Official wording (emergencies from an official source, quoted verbatim)
  const quote = (lead.description ?? '').trim();
  if (emergency && !isCommunityFacingIncident(lead) && quote) {
    body.push(officialCard({ quote, source: sourceName(lead), issued: came, url: lead.source_url }));
  }

  // ── Facts
  const pairs: [string, string, string?][] = [];
  pairs.push([emergency ? 'Issued' : 'Reported', came, sourceName(lead)]);
  if ((lead.feedback_corroborations ?? 0) > 0) pairs.push(['Neighbours', `${lead.feedback_corroborations} saw it too`, 'tapped “I saw it” on the map']);
  if ((lead.repeat_count ?? 0) >= 2) {
    pairs.push(['Calls', `${lead.repeat_count} reports at this spot`, lead.repeat_first ? `since ${clockTime(lead.repeat_first, tz)}` : 'folded into one on the map']);
  }
  if (lead.official_match) {
    pairs.push(['Official', `${oneLine(lead.official_match.source_name) || 'An official'} record lines up`, 'near in place and time']);
  }
  if (!emergency) pairs.push(['Status', lead.feedback_resolved ? 'Marked resolved' : 'Not marked resolved', lead.feedback_resolved ? 'by a neighbour on the map' : 'updates on the map']);

  const whereNote = isHomeZone(zone) ? 'Your home community'
    : zone ? `One of your places: ${zone.label}` : undefined;
  body.push(factsPanel({
    where,
    whereNote,
    measure,
    farTitle: emergency ? 'No distance to show' : undefined,
    farNote: emergency ? 'It’s an area-wide alert, not a spot on the map.' : undefined,
    pairs,
  }));

  // ── Why you got this
  let sentence: string;
  const chips: paper.Text[] = [];
  if (emergency) {
    sentence = 'Emergencies always reach you, even during quiet hours. You can turn this off in alert settings.';
    chips.push('Emergencies, always on');
  } else if (zone) {
    const ring = zone.radiusM > 0 && zone.lat != null;
    sentence = ring
      ? `It’s inside the ${paper.distanceParts(zone.radiusM).words} ring you set around ${zone.label}`
      : isHomeZone(zone) ? `It’s in ${where}, the area you set as home` : `It’s in ${where}, the area you set for ${zone.label}`;
    sentence += prefs && prefs.categories.length > 0 ? ', in a topic you chose.' : '.';
    if (held) sentence += ' Only emergencies break your quiet hours.';
    chips.push(ring ? raw(`${esc(zone.label)}, ${t(paper.distance(zone.radiusM))}`) : `${zone.label}, ${where}`);
  } else {
    sentence = 'Instant alerts are on for your account.';
  }
  if (!emergency && prefs && prefs.categories.includes(lead.category)) chips.push(TOPIC[lead.category]);
  if (!emergency && q && q.startHour !== q.endHour) chips.push(`Quiet ${quietWords(q)}`);
  // ── Environment Canada warning / watch in effect for Calgary (nothing otherwise)
  const wxData = { ...NO_WEATHER, warnings: ctx.weatherWarnings ?? null };
  const wxCard = renderWeather('stoppress', wxData, { slot: 'alert', inner: true });
  if (wxCard) body.push(row(wxCard, '24px 20px 0'));
  const wxText = renderWeatherText('stoppress', wxData, { slot: 'alert' });

  body.push(whyCard({ sentence, chips, settingsUrl }));

  // ── Also in this alert / also near you
  const alsoRow = (i: Incident): AlsoRow => {
    const m = measureFor(i, ctx);
    const meta = raw([
      esc(agoWords(i.timestamp, now).replace(/^./, (c) => c.toUpperCase())),
      m ? t(paper.distance(m.metres)) : esc(place(i)),
      esc(sourceName(i)),
    ].join(' · '));
    return { category: i.category, title: oneLine(i.title) || 'Report', href: mapUrl(i), meta };
  };
  if (alerts.length > 1) {
    body.push(alsoSection({ title: 'Also in this alert', intro: 'Other reports that came in for you since our last alert.', rows: alerts.slice(1).map(alsoRow) }));
  }
  const alsoNearby = (ctx.nearby ?? []).filter((i) => !alerts.some((a) => a.id === i.id)).slice(0, 3);
  if (alsoNearby.length && !emergency) {
    const homeOnly = !prefs || prefs.zones.every(isHomeZone);
    body.push(alsoSection({
      title: homeOnly ? 'Also near home' : 'Also near your places',
      intro: 'Other reports from the last 6 hours, nearest first.',
      rows: alsoNearby.map(alsoRow),
    }));
  }

  // ── CTA + stop line
  body.push(row(paper.button({ label: 'Open the map', href: mapUrl(lead), tone: 'stop', full: false, arrow: false }), '24px 20px 0'));
  body.push(paper.signoff({ register: 'stoppress', head: signoffLine(emergency && !isCommunityFacingIncident(lead)) }));

  // ── Footer
  const zonesDesc = prefs?.zones.length
    ? prefs.zones.map((z) => (z.neighborhood && z.label !== z.neighborhood ? `${z.label} (${z.neighborhood})` : z.label)).join(' and ')
    : 'The places you watch';
  const quietDesc = q && q.startHour !== q.endHour ? ` · held ${quietWords(q)}` : '';
  const why = emergency
    ? 'You got this alert because emergencies are always on for your account.'
    : zone
      ? `You got this alert because a report came in near ${zone.neighborhood && zone.neighborhood !== zone.label ? `${zone.label} (${zone.neighborhood})` : zone.label}, one of the places you asked us to watch.`
      : 'You got this alert because instant alerts are on for your account.';
  const links = paper.footerLinks({ origin: o, alertsOffUrl: settingsUrl });
  const slipRows: paper.SlipRow[] = [
    { name: 'Instant alerts', on: true, desc: `${zonesDesc}${quietDesc}`, links: [{ label: 'Change', href: settingsUrl, ariaLabel: 'Change instant alerts' }, { label: 'Turn off', href: settingsUrl, ariaLabel: 'Turn off instant alerts' }] },
    { name: 'Emergencies', on: prefs ? prefs.emergencyAlways : true, desc: prefs && !prefs.emergencyAlways ? 'Off in your alert settings' : 'Always on, even during quiet hours', links: [{ label: 'Change', href: settingsUrl, ariaLabel: 'Change emergency alerts' }] },
  ];
  body.push(ctx.branding
    ? paper.footer({ register: 'stoppress', branding: ctx.branding, why, links, recipient: ctx.recipient, slip: { title: 'Why this reached you', rows: slipRows } })
    : previewFooter(o, why, links));

  let html = paper.paperDocument({ title: subject, preheader: preheaderText, register: 'stoppress', body, fontsOrigin: ctx.fontsOrigin });
  html = html.replace('</style></head>', `${ALERT_CSS}</style></head>`);
  html = withWeatherCss(html);
  const inline = paper.paperImages(html);

  // ── Plain text: headline, what to do, where, how far, facts, why, link, footer.
  const text = renderText({
    lead, title, safety, where, whereNote, measure, fromWords, pairs, sentence, held, q, came, resolved, quote: emergency && !isCommunityFacingIncident(lead) ? quote : '',
    also: alerts.slice(1), nearby: emergency ? [] : alsoNearby, now, ctx, mapUrl, settingsUrl, why, links, chipWord, agoText, wxText,
  });

  return { subject, html, text, unsubscribeUrl: settingsUrl, preheader: preheaderText, inline, variant };
}

/** Without branding (admin preview only): links and why, no legal block. The sender always passes branding. */
function previewFooter(origin: string, why: string, links: paper.FooterLink[]): string {
  return `<tr><td class="cw-foot" bgcolor="${INK.navy}" style="background:${INK.navy};padding:26px 36px 34px;margin-top:28px">`
    + `<div style="${font(800, 26, 30, D)};color:${INK.paper}">Calgary<span style="color:${INK.cyan}">Watch</span></div>`
    + `<div style="padding-top:18px;${font(400, 14, 22)};color:${INK.onNavy}">${esc(why)}</div>`
    + `<div style="padding-top:6px">${links.map(paper.footerLink).join('')}</div></td></tr>`;
}

interface TextInput {
  lead: Incident; title: string; safety: string; where: string; whereNote?: string; measure: Measure | null; fromWords: string;
  pairs: [string, string, string?][]; sentence: string; held: boolean; q: QuietHours | null; came: string; resolved: boolean; quote: string;
  also: Incident[]; nearby: Incident[]; now: number; ctx: AlertRenderContext; mapUrl: (i: Incident) => string; settingsUrl: string;
  why: string; links: paper.FooterLink[]; chipWord: string; agoText: string;
  /** The Environment Canada line ('' when nothing is in effect). */
  wxText: string;
}

/** An official alert is quoted as issued; a community report is not a police confirmation (QA round 2). */
function signoffLine(official: boolean): string {
  return official ? 'This one is an official alert, quoted as issued.' : 'These are reports, not police confirmations.';
}

function renderText(x: TextInput): string {
  const w = paper.wrapText;
  const blocks: string[] = [
    w(x.title),
    w(x.safety),
    '',
    w(`CALGARYWATCH · ${x.chipWord} · ${x.agoText}`),
  ];
  if (x.held && x.q) {
    blocks.push(paper.textHeading(x.resolved ? `Held until ${hourWords(x.q.endHour)}, and it’s already over` : `Held until ${hourWords(x.q.endHour)}, as you asked`));
    blocks.push(w(`It came in at ${x.came}, during your quiet hours (${quietWords(x.q)}).${x.resolved ? ' A neighbour has since marked it resolved.' : ''}`));
  }
  if (x.quote) {
    blocks.push(paper.textHeading('What the alert says, word for word'));
    blocks.push(w(`“${x.quote}”`, 72, '  '));
    blocks.push(w(`${sourceName(x.lead)}, issued ${x.came}. We quote official alerts exactly and never rewrite them.`));
    if (x.lead.source_url && /^https?:\/\//i.test(x.lead.source_url)) blocks.push(paper.textLinkLine('Full alert', x.lead.source_url));
  }
  blocks.push(paper.textHeading('Where'));
  blocks.push(w(`${x.where}${x.whereNote ? `. ${x.whereNote}.` : '.'}`));
  if (x.measure) {
    blocks.push(paper.textHeading('How far'));
    blocks.push(w(`${paper.distanceWords(x.measure.metres)} ${x.fromWords}.${x.measure.metres <= 2400 ? ` ${walkWords(x.measure.metres)}` : ''}`));
  }
  blocks.push('');
  for (const [k, v, note] of x.pairs) blocks.push(paper.textItem(`${k}: ${v}${note ? `, ${note}` : ''}.`));
  if (x.wxText) blocks.push('', x.wxText);
  blocks.push(paper.textHeading('Why you got this'));
  blocks.push(w(x.sentence));
  blocks.push(paper.textLinkLine('Change what you get alerts about', x.settingsUrl));
  const list = (heading: string, items: Incident[]) => {
    if (!items.length) return;
    blocks.push(paper.textHeading(heading));
    for (const i of items) {
      const m = measureFor(i, x.ctx);
      blocks.push(paper.textItem(`${oneLine(i.title)}. ${CATEGORY[i.category]?.label ?? 'Report'}, ${m ? `${paper.distanceWords(m.metres)}, ` : `${place(i)}, `}${agoWords(i.timestamp, x.now)}, ${sourceName(i)}.`));
      blocks.push(paper.textLinkLine('Map', x.mapUrl(i), '  '));
    }
  };
  list('Also in this alert', x.also);
  list('Also near you', x.nearby);
  blocks.push('');
  blocks.push(paper.textLinkLine('Open the map', x.mapUrl(x.lead)));
  blocks.push('');
  blocks.push(signoffLine(Boolean(x.quote)));
  if (x.ctx.branding) {
    blocks.push(paper.textFooter({ why: x.why, links: x.links, branding: x.ctx.branding }));
  } else {
    blocks.push('', w(x.why), '', ...x.links.map((l) => paper.textLinkLine(l.label, l.href)));
  }
  return paper.textDocument(blocks);
}

// Keep the old name available for any caller that escaped by hand.
export { escapeHtml };

/**
 * The message the sender transmits: the rendered alert plus its cid parts,
 * checked before it leaves. Refuses (throws) when branding is missing (CASL),
 * when an image is missing, remote or unused, or when the HTML would be
 * clipped by Gmail. The caller treats a throw as a failed send for that reader.
 */
export function alertOutgoingEmail(to: string, alerts: Incident[], now: number, origin: string, ctx: AlertRenderContext & { branding: paper.Branding }): OutgoingEmail {
  paper.assertPaperBranding(ctx.branding);
  const rendered = renderAlertEmail(alerts, now, origin, ctx);
  const problems = validateImages(rendered.html, rendered.inline);
  if (problems.length) throw new Error(`alert images: ${problems.map((p) => `${p.kind} ${p.detail}`).join('; ')}`);
  const bytes = paper.htmlBytes(rendered.html);
  if (bytes >= paper.GMAIL_CLIP_BYTES) throw new Error(`alert HTML is ${bytes} bytes, over the Gmail clip budget`);
  return { to, subject: rendered.subject, html: rendered.html, text: rendered.text, unsubscribeUrl: rendered.unsubscribeUrl, inline: rendered.inline };
}
