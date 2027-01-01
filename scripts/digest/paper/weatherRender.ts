/**
 * Weather sections for every register (design: emailv4/weather/sections/*,
 * generator emailv4/weather/build/wx.py). Pure functions of fetched data:
 * every slot returns '' when the data it needs is missing, so an email with a
 * failed fetch renders exactly as it did before, with no gap and no
 * placeholder.
 *
 *   renderWeather(register, data, opts)      HTML (a body row or a fragment, per slot)
 *   renderWeatherText(register, data, opts)  the same content for the plain-text part
 *   weatherImages(html)                      the glyph cid parts that HTML uses
 *   withWeatherCss(html)                     adds the section's progressive CSS to the head
 *
 * House rules kept here: real minus sign (U+2212), no accent dashes, no
 * numbered eyebrows, no tracked caps, tables only, glyphs are decorative
 * (alt="") because the sky word is always printed, and the bar is
 * aria-hidden because the numbers are always printed.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { InlineImage } from '../send.js';
import type { Register } from './register.js';
import { FONT, INK, NIGHT } from './tokens.js';
import { esc, font, href } from './html.js';
import { sectionHead, sectionRow } from './components.js';
import { wrapText, textHeading, textLinkLine } from './text.js';
import {
  DRESS_WARM_AT, ECCC_WARNINGS_PAGE, MIN_WEEK_DAYS, MONTH_LONG, MONTH_SHORT, WEEKDAY_LONG,
  blockWarnings, calgaryClock, calgaryDate, dayOn, eventFeels, forecastForEvent, majorWarnings, pickGetsWeather,
  taggedIndoor, weekAheadDays, weekdayOf, weekendDays,
  type DayForecast, type EventWeather, type GlyphKey, type PickFacts, type PrecipKind,
  type WeatherData, type WeatherWarning, type Weekday,
} from './weather.js';

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export type WeatherSlot =
  /** Record "The week ahead" block, a full body row. Registers: safety, both (front half). */
  | { slot: 'week'; now: number; /** Facts shown: the read line plus up to maxFacts-1 callouts. Default 3 (safety), 1 (both). */ maxFacts?: number; quiet?: boolean; title?: string; stamp?: string }
  /** Fri/Sat/Sun row for the night side of the blend S4 card, a fragment. Register: both. */
  | { slot: 'weekend-row'; now: number; labels?: boolean; stamp?: string; /** Wrap the row in its own night card with this heading (for a page without a night S4 card). */ card?: { title: string } }
  /** Weather for one yellow planner day head, a fragment. Registers: events, both. */
  | { slot: 'planner-day'; date: string }
  /** Per-pick line, a fragment. `style` pill = hero stub; line = going stubs and day tickets. Registers: events, both. */
  | { slot: 'pick'; pick: PickFacts; style?: 'pill' | 'line'; dress?: boolean; dressNoun?: string; muted?: boolean; /** Line on a yellow stub (stays yellow in dark mode): keep the ink text. */ onYellow?: boolean }
  /** "Indoor" chip from tags only, a fragment. Registers: events, both. Not weather data: rendered from the tags alone. */
  | { slot: 'indoor-chip'; tags?: string[] }
  /** S2 caption sentence for welcome emails ("Today in Calgary: high −2, mainly sunny."), an escaped inline string. Registers: safety, both, notice. */
  | { slot: 'caption'; now: number }
  /** ECCC warning / watch card for instant alerts, a full body row. Register: stoppress. */
  | { slot: 'alert'; top?: number; bottom?: number; /** Just the card(s), for a page with its own row padding (the alert email). */ inner?: boolean };

const SLOT_REGISTERS: Record<WeatherSlot['slot'], Register[]> = {
  week: ['safety', 'both'],
  'weekend-row': ['both'],
  'planner-day': ['events', 'both'],
  pick: ['events', 'both'],
  'indoor-chip': ['events', 'both'],
  caption: ['safety', 'both', 'notice'],
  alert: ['stoppress'],
};

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

const MINUS = '\u2212';
/** The attribution every forecast carries (ECCC data, Open Government Licence - Canada). */
export const FORECAST_CREDIT = 'Forecast: Environment Canada.';
export const LICENCE_CREDIT = 'Contains information licensed under the Open Government Licence - Canada.';
const NBSP = '&nbsp;';
/** −14 with a real minus sign. */
export const temp = (v: number): string => (v < 0 ? `${MINUS}${Math.abs(v)}` : String(v === 0 ? 0 : v));

/** "7:30 pm", "8 pm" (compact) or "8:00 pm". Calgary clock. */
export function clockTime(ms: number, options: { compact?: boolean } = {}): string {
  const { hour, minute } = calgaryClock(ms);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const suffix = hour < 12 ? 'am' : 'pm';
  if (minute === 0 && options.compact !== false) return `${h12} ${suffix}`;
  return `${h12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

/** "Wed 11 am" or "Wednesday 11 am". */
export function dayTime(ms: number, long = false): string {
  const wd = weekdayOf(calgaryDate(ms));
  return `${long ? WEEKDAY_LONG[wd] : wd} ${clockTime(ms)}`;
}

const shortDate = (d: DayForecast) => `${d.weekday}, ${MONTH_SHORT[d.month]} ${d.dayOfMonth}`;
const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);
const popShown = (pop: number | null | undefined): pop is number => pop != null && pop >= 30;
const cmShown = (cm: number | null | undefined): cm is number => cm != null && cm >= 2;
const cm = (v: number) => Math.max(1, Math.round(v));
const precipWord = (kind: PrecipKind, t: number): string => kind ?? (t <= 0 ? 'snow' : 'rain');
const chance = (pop: number): string => (pop >= 70 ? 'likely' : 'possible');

// ---------------------------------------------------------------------------
// Glyphs (cid art)
// ---------------------------------------------------------------------------

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const WEATHER_CID_PREFIX = 'cw-wx-';
export const WEATHER_GLYPH_DIR = 'brand/email-marks/weather';
export type GlyphStyle = 'ink' | 'night' | 'colour';
export const GLYPH_KEYS: GlyphKey[] = ['sun', 'partsun', 'cloud', 'snow', 'rain', 'wind', 'chinook'];
/** Every glyph file is 96x96 (shown at 24-30 px, so 3x or more). */
export const GLYPH_PX = 96;

export const glyphCid = (style: GlyphStyle, key: GlyphKey): string => `${WEATHER_CID_PREFIX}${style}-${key}`;
export const glyphPath = (style: GlyphStyle, key: GlyphKey): string => `${WEATHER_GLYPH_DIR}/wx-${style}-${key}.png`;

const imgTag = (cid: string, size: number, cls: string, hidden: boolean) =>
  `<img src="cid:${cid}" width="${size}" height="${size}" alt=""${cls ? ` class="${cls}"` : ''}`
  + ` style="${hidden ? 'display:none;max-height:0;overflow:hidden;mso-hide:all;' : 'display:block;'}border:0;width:${size}px;height:${size}px">`;

/**
 * An ink glyph with its night twin (record register, on paper and cards), or a
 * colour "sticker" glyph (weekend register: one file that reads on yellow,
 * white and night). Swapped by the kit's `.cw-img-ink` / `.cw-img-night` rules.
 */
export function glyph(key: GlyphKey, size: number, style: 'ink' | 'colour' = 'ink'): string {
  if (style === 'colour') return imgTag(glyphCid('colour', key), size, '', false);
  return imgTag(glyphCid('ink', key), size, 'cw-img-ink', false)
    + `<!--[if !mso]><!-->${imgTag(glyphCid('night', key), size, 'cw-img-night', true)}<!--<![endif]-->`;
}

const glyphCache = new Map<string, InlineImage>();

/**
 * The inline parts for every weather glyph the HTML references, nothing
 * else. Pass it as `extra` to the kit: `paperImages(html, weatherImages(html))`.
 */
export function weatherImages(html: string): InlineImage[] {
  const out: InlineImage[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/src="cid:(cw-wx-(ink|night|colour)-([a-z]+))"/g)) {
    const [, cid, style, key] = m;
    if (seen.has(cid) || !GLYPH_KEYS.includes(key as GlyphKey)) continue;
    seen.add(cid);
    let image = glyphCache.get(cid);
    if (!image) {
      const path = glyphPath(style as GlyphStyle, key as GlyphKey);
      image = { cid, filename: path.split('/').pop() as string, contentType: 'image/png', base64: readFileSync(join(ROOT, path)).toString('base64') };
      glyphCache.set(cid, image);
    }
    out.push(image);
  }
  return out;
}

// ---------------------------------------------------------------------------
// CSS (progressive: the inline styles carry the light design)
// ---------------------------------------------------------------------------

export const WEATHER_CSS = [
  `@media (prefers-color-scheme:dark){.wx-zebra{background:${NIGHT.block}!important}.wx-track{background:#2A3D60!important}.wx-fill{background:${NIGHT.ink}!important}`
  + `.wx-chip{background:${NIGHT.ink}!important;color:${INK.navy}!important}.wx-pill{background:${INK.navy}!important}.wx-pink{color:${NIGHT.ink}!important}}`,
  `[data-ogsb] .wx-zebra{background:${NIGHT.block}!important}[data-ogsb] .wx-pill{background:${INK.navy}!important}[data-ogsc] .wx-pink{color:${NIGHT.ink}!important}`,
  '@media (forced-colors:active){.wx-fill{background:CanvasText!important;forced-color-adjust:none}.wx-track{border:1px solid CanvasText!important}.wx-chip,.wx-pill{border:1px solid CanvasText!important}}',
  '@media only screen and (max-width:480px){.wx-read{font-size:24px!important;line-height:27px!important}.wx-cpad{padding-left:14px!important;padding-right:14px!important}.wx-barcell{width:30%!important}}',
  // QA round 2: at 320 the day cell was 45 px and split "Sunny" / "Chance" mid-word.
  '@media only screen and (max-width:360px){.wx-barcell{width:14%!important}}',
  '@media only screen and (max-width:300px){.wx-row,.wx-row>tbody,.wx-row>tbody>tr{display:block!important;width:100%!important}'
  + '.wx-row>tbody>tr>td{display:block!important;width:auto!important;text-align:left!important}'
  + 'td.wx-nz,.wx-row>tbody>tr>td.wx-nz{display:none!important}.wx-z{display:block!important;max-height:none!important;overflow:visible!important}}',
].join('');

/** Insert WEATHER_CSS before </head>, once, and only when the HTML has a weather section. */
export function withWeatherCss(html: string): string {
  if (!/class="[^"]*\bwx-/.test(html) || html.includes('/*cw-wx*/')) return html;
  return html.replace('</head>', `<style>/*cw-wx*/${WEATHER_CSS}</style></head>`);
}

// ---------------------------------------------------------------------------
// Facts for the week (PLAN.md 4.1): generated from numbers, never free-written
// ---------------------------------------------------------------------------

export type FactKind = 'cold' | 'warm' | 'snow' | 'wind' | 'range';

export interface WeekFact {
  kind: FactKind;
  /** The short line the day's row prints under the sky word ("wind chill −31"), when the fact has one. */
  sub?: string;
  /** Cold snap about the night: the row highlights that day's low. */
  lowNight?: boolean;
  /** Chip label for a callout. */
  label: string;
  /** The sentence in three parts: before, the highlighted fact, after. */
  parts: [string, string, string];
  glyph: GlyphKey;
  /** The day it is about. */
  date?: string;
}

export const sentence = (f: WeekFact): string => f.parts.join('');

/** The facts a week triggers, in rule order. The range fact always comes last and only if nothing else fired. */
export function weekFacts(days: DayForecast[]): WeekFact[] {
  const facts: WeekFact[] = [];
  if (!days.length) return facts;

  // ECCC pairs each day with the night after it: the low is that night's, so the copy says "night".
  const coldNight = (d: DayForecast) => d.low !== null && (d.low <= -20 || (d.windChillNight !== null && d.windChillNight <= -25));
  const coldDay = (d: DayForecast) => d.windChillDay !== null && d.windChillDay <= -25;
  const chill = (d: DayForecast) => Math.min(d.windChillNight ?? 99, d.windChillDay ?? 99, d.low ?? 99, d.high);
  const cold = days.filter((d) => coldNight(d) || coldDay(d)).sort((a, b) => (a.low ?? a.high) - (b.low ?? b.high) || chill(a) - chill(b))[0];
  if (cold && coldNight(cold)) {
    const low = cold.low as number;
    const wc = cold.windChillNight !== null && low - cold.windChillNight >= 3 ? `wind chill ${temp(cold.windChillNight)}` : '';
    facts.push({ kind: 'cold', label: 'Cold snap', parts: [`Coldest ${WEEKDAY_LONG[cold.weekday]} night: low `, temp(low), `${wc ? `, ${wc}` : ''}.`], glyph: 'snow', date: cold.date, sub: wc || undefined, lowNight: true });
  } else if (cold) {
    const wc = temp(cold.windChillDay as number);
    facts.push({ kind: 'cold', label: 'Cold snap', parts: [`Coldest ${WEEKDAY_LONG[cold.weekday]}: wind chill `, wc, '.'], glyph: 'snow', date: cold.date, sub: `wind chill ${wc}` });
  }

  let warm: { d: DayForecast; prev: DayForecast; jump: number } | null = null;
  for (let i = 1; i < days.length; i++) {
    const d = days[i], prev = days[i - 1];
    const jump = d.high - prev.high;
    const west = d.windDir != null && d.windDir >= 225 && d.windDir <= 315;
    if (jump >= 8 && d.high > 0 && west && (!warm || jump > warm.jump)) warm = { d, prev, jump };
  }
  if (warm) {
    facts.push({
      kind: 'warm', label: 'Warm-up', glyph: 'chinook', date: warm.d.date,
      parts: ['Warming to ', `${temp(warm.d.high)} on ${WEEKDAY_LONG[warm.d.weekday]}`, `, ${warm.jump} degrees warmer than ${WEEKDAY_LONG[warm.prev.weekday]}, with west winds.`],
    });
  }

  const snow = days.filter((d) => d.snowCm != null && d.snowCm >= 5).sort((a, b) => (b.snowCm ?? 0) - (a.snowCm ?? 0))[0];
  if (snow) facts.push({ kind: 'snow', label: 'Snow day', glyph: 'snow', date: snow.date, parts: [`Most snow ${WEEKDAY_LONG[snow.weekday]}, `, `about ${cm(snow.snowCm as number)} cm`, '.'] });

  const wind = days.filter((d) => d.gustMax != null && d.gustMax >= 60).sort((a, b) => (b.gustMax ?? 0) - (a.gustMax ?? 0))[0];
  if (wind) facts.push({ kind: 'wind', label: 'Windy', glyph: 'wind', date: wind.date, parts: ['Gusts to ', `${Math.round(wind.gustMax as number)} km/h`, ` on ${WEEKDAY_LONG[wind.weekday]}.`] });

  if (!facts.length) {
    const highs = days.map((d) => d.high);
    const lo = Math.min(...highs), hi = Math.max(...highs);
    // A day whose own words are rain or snow, not just a chance of it.
    const wet = days.find((d) => d.sky.precip !== null && (d.precipChance === null || d.precipChance >= 50));
    const tail = wet ? `, ${precipWord(wet.sky.precip, wet.high)} ${WEEKDAY_LONG[wet.weekday]}` : '';
    const span = days.length === 7 ? 'all week' : 'this week';
    facts.push(lo === hi
      ? { kind: 'range', label: 'This week', glyph: 'cloud', parts: ['Highs near ', temp(lo), ` ${span}${tail}.`] }
      : { kind: 'range', label: 'This week', glyph: 'cloud', parts: ['Highs ', `${temp(lo)} to ${temp(hi)}`, ` ${span}${tail}.`] });
  }
  return facts;
}

const normalsPeriod = (d: DayForecast) => `${d.dayOfMonth <= 10 ? 'early ' : d.dayOfMonth <= 20 ? 'mid-' : 'late '}${MONTH_LONG[d.month]}`;

function sourceLine(data: WeatherData, first: DayForecast | undefined, withNormals: boolean): string {
  const parts: string[] = [];
  if (withNormals && data.normals && first) parts.push(`Normal for ${normalsPeriod(first)}: high ${temp(data.normals.high)}, low ${temp(data.normals.low)}.`);
  parts.push('Temperatures in °C. Lows are overnight.', FORECAST_CREDIT, LICENCE_CREDIT);
  return parts.join(' ');
}

// ---------------------------------------------------------------------------
// HTML pieces
// ---------------------------------------------------------------------------

const B = FONT.body;
const DC = FONT.condensed;
const D = FONT.display;
const HL = `background:${INK.yellow};color:${INK.navy};border-radius:3px;padding:0 4px`;
const SR = 'font-size:0;line-height:0;color:transparent;mso-hide:all';
const TABLE = 'role="presentation" border="0" cellpadding="0" cellspacing="0"';

function warningCard(w: WeatherWarning): string {
  const until = w.expires != null ? `, until ${dayTime(w.expires)}` : '';
  const issued = w.issued != null ? `Issued ${esc(dayTime(w.issued))}. ` : '';
  return `<table ${TABLE} width="100%" bgcolor="${INK.navy}" style="background:${INK.navy};border-radius:10px;border:1px solid transparent;margin:0 0 12px"><tr><td style="padding:14px 16px">`
    + `<span style="display:inline-block;background:${INK.paper};color:${INK.navy};${font(800, 13, 16, B)};padding:6px 11px;border-radius:999px">Environment Canada</span>`
    + `<div style="${font(800, 21, 25, DC)};letter-spacing:-0.2px;color:#FFFFFF;padding-top:10px">${esc(w.name)} in effect for Calgary${esc(until)}.</div>`
    + `<div style="${font(600, 14, 20, B)};color:${INK.onNavy};padding-top:4px">${issued}<a href="${href(ECCC_WARNINGS_PAGE)}" style="color:${INK.cyan};text-decoration:underline">Read it on weather.gc.ca</a></div>`
    + '</td></tr></table>';
}

/** The bar's ends: the low and the high in either order (a warming night can sit above the day's high), or just the high. */
const barEnds = (d: DayForecast): [number, number] => [Math.min(d.low ?? d.high, d.high), Math.max(d.low ?? d.high, d.high)];

function dayRow(d: DayForecast, index: number, scale: { min: number; span: number }, facts: WeekFact[]): string {
  const coldFact = facts.find((f) => f.kind === 'cold' && f.date === d.date);
  const coldDay = coldFact?.lowNight === true && d.low !== null;
  const zebra = index % 2 === 0;
  const [lo, hi] = barEnds(d);
  const left = Math.round(((lo - scale.min) / scale.span) * 100);
  const fill = Math.max(8, Math.round(((hi - lo) / scale.span) * 100));
  const lead = Math.min(left, 100 - fill);
  const right = Math.max(0, 100 - lead - fill);
  const sky = esc(d.sky.word) + (popShown(d.precipChance) ? `, ${d.precipChance}${NBSP}%` : '');
  const sub = [
    cmShown(d.snowCm) ? `about ${cm(d.snowCm)}${NBSP}cm` : '',
    coldFact?.sub ?? '',
  ].filter(Boolean).join(' · ');
  const low = d.low === null ? '' : coldDay ? `<span class="cw-hl" style="${HL}">${temp(d.low)}</span>` : temp(d.low);
  const track = (w: number, r: string) => `<td class="wx-track" height="8" width="${w}%" style="background:#EBE6DA;font-size:0;line-height:0;border-radius:${r}">&nbsp;</td>`;
  return `<tr><td${zebra ? ' bgcolor="#F7F4EC" class="wx-zebra"' : ''} style="${zebra ? 'background:#F7F4EC;' : ''}border-radius:8px;padding:0"><table ${TABLE} width="100%" class="wx-row"><tr>`
    + `<td class="wx-nz" width="30" valign="middle" style="width:30px;padding:8px 10px">${glyph(d.sky.glyph, 30)}</td>`
    + `<td valign="middle" style="padding:8px 8px 8px 0"><div style="white-space:nowrap"><span class="cw-ink" style="${font(800, 15, 19, B)};color:${INK.navy}">${d.weekday}</span> <span class="cw-mut" style="${font(600, 13, 19, B)};color:${INK.muted}">${d.dayOfMonth}</span></div>`
    + `<div class="cw-body" style="${font(600, 13, 17, B)};color:${INK.body}">${sky}</div>`
    + (sub ? `<div class="cw-ink" style="${font(800, 13, 17, B)};color:${INK.navy}">${sub}</div>` : '')
    + `<!--[if !mso]><!--><div class="wx-z cw-ink" style="display:none;max-height:0;overflow:hidden;${font(800, 15, 20, B)};color:${INK.navy}">High ${temp(d.high)}${d.low !== null ? `, low ${temp(d.low)}` : ''}</div><!--<![endif]--></td>`
    + `<td class="wx-nz" align="right" width="40" valign="middle" style="width:40px;padding:8px 0;white-space:nowrap">${low ? `<span style="${SR}">low </span>` : ''}<span class="${coldDay ? 'cw-ink' : 'cw-mut'}" style="${font(800, 20, 22, DC)};color:${coldDay ? INK.navy : INK.muted}">${low}</span></td>`
    + `<td class="wx-barcell wx-nz" width="40%" valign="middle" aria-hidden="true" style="width:40%;padding:8px"><table ${TABLE} width="100%"><tr>`
    + (lead > 0 ? track(lead, '4px 0 0 4px') : '')
    + `<td class="wx-fill" height="8" width="${fill}%" style="background:${INK.navy};font-size:0;line-height:0;border-radius:4px">&nbsp;</td>`
    + (right > 0 ? track(right, '0 4px 4px 0') : '')
    + '</tr></table></td>'
    + `<td class="wx-nz" width="40" valign="middle" style="width:40px;padding:8px 10px 8px 0;white-space:nowrap"><span style="${SR}">high </span><span class="cw-ink" style="${font(800, 20, 22, DC)};color:${INK.navy}">${temp(d.high)}</span></td>`
    + '</tr></table></td></tr>';
}

function calloutBox(f: WeekFact): string {
  return `<table ${TABLE} width="100%" class="cw-tint" style="background:${INK.tint};border-radius:10px;margin-top:10px"><tr>`
    + `<td width="40" valign="top" style="width:40px;padding:12px 0 12px 12px">${glyph(f.glyph, 28)}</td>`
    + `<td valign="top" style="padding:12px 14px 12px 10px"><span class="wx-chip" style="display:inline-block;background:${INK.navy};color:#FFFFFF;${font(800, 13, 16, B)};padding:5px 10px;border-radius:999px">${esc(f.label)}</span>`
    + `<div class="cw-ink" style="${font(600, 15, 21, B)};color:${INK.navy};padding-top:6px">${esc(sentence(f))}</div></td></tr></table>`;
}

interface WeekModel { days: DayForecast[]; facts: WeekFact[]; shown: WeekFact[]; warnings: WeatherWarning[]; stamp: string; title: string; dates: string }

function weekModel(register: Register, data: WeatherData, o: Extract<WeatherSlot, { slot: 'week' }>): WeekModel | null {
  const days = weekAheadDays(data.forecast, o.now);
  if (!data.forecast || days.length < MIN_WEEK_DAYS) return null;
  const facts = weekFacts(days);
  const max = Math.max(1, o.maxFacts ?? (register === 'both' || o.quiet ? 1 : 3));
  const at = data.forecast.issuedAt;
  const stamp = o.stamp ?? (register === 'both' ? `Forecast as of ${WEEKDAY_LONG[weekdayOf(calgaryDate(at))]} ${clockTime(at)}` : `Forecast as of ${clockTime(at, { compact: false })}`);
  return {
    days, facts, shown: facts.slice(0, max),
    warnings: blockWarnings(data.warnings).slice(0, 2),
    stamp, title: o.title ?? 'The week ahead',
    dates: `${shortDate(days[0])} to ${shortDate(days[days.length - 1])}`,
  };
}

function weekHtml(register: Register, data: WeatherData, o: Extract<WeatherSlot, { slot: 'week' }>): string {
  const m = weekModel(register, data, o);
  if (!m) return '';
  const [read, ...callouts] = m.shown;
  const min = Math.min(...m.days.map((d) => barEnds(d)[0]));
  const max = Math.max(...m.days.map((d) => barEnds(d)[1]));
  const scale = { min, span: Math.max(1, max - min) };
  const readHtml = `<div role="heading" aria-level="3" class="cw-ink wx-read" style="${font(800, 26, 29, DC)};letter-spacing:-0.3px;color:${INK.ink};padding:0 0 12px">`
    + `${esc(read.parts[0])}<span class="cw-hl" style="${HL}">${esc(read.parts[1])}</span>${esc(read.parts[2])}</div>`;
  const head = `<tr><td class="wx-nz" style="padding:0 0 4px"><table ${TABLE} width="100%" class="wx-row"><tr>`
    + '<td width="30" style="width:30px;padding:0 10px"></td><td></td>'
    + `<td align="right" width="40" style="width:40px"><span class="cw-mut" style="${font(600, 13, 16, B)};color:${INK.muted}">Low</span></td>`
    + '<td class="wx-barcell" width="40%" style="width:40%"></td>'
    + `<td width="40" style="width:40px;padding-right:10px"><span class="cw-mut" style="${font(600, 13, 16, B)};color:${INK.muted}">High</span></td></tr></table></td></tr>`;
  const inner = sectionHead({ register, title: m.title, meta: `Weather in Calgary · ${m.dates} · ${m.stamp}` })
    + '<div style="height:16px;line-height:16px;font-size:0" aria-hidden="true">&nbsp;</div>'
    + m.warnings.map(warningCard).join('')
    + `<table ${TABLE} width="100%" bgcolor="#FFFFFF" class="cw-card" style="background:#FFFFFF;border-radius:14px;border:1px solid transparent"><tr><td class="wx-cpad" style="padding:18px 18px 16px">`
    + readHtml
    + `<table ${TABLE} width="100%">${head}${m.days.map((d, i) => dayRow(d, i, scale, m.shown)).join('')}</table>`
    + callouts.filter((f) => f.kind !== 'range').map(calloutBox).join('')
    + '</td></tr></table>'
    + `<div class="cw-mut" style="${font(600, 13, 19, B)};color:${INK.muted};padding-top:10px">${esc(sourceLine(data, m.days[0], true))}</div>`;
  return sectionRow({ register, inner, id: 'weather', top: 32, bottom: 4, half: register === 'both' ? 'front' : undefined });
}

function plannerDayHtml(data: WeatherData, date: string): string {
  const d = dayOn(data.forecast, date);
  if (!d) return '';
  return `<table ${TABLE} style="margin-top:10px"><tr><td width="28" valign="middle" style="width:28px">${glyph(d.sky.glyph, 28, 'colour')}</td>`
    + `<td valign="middle" style="padding-left:6px"><span style="${SR}">High </span><span style="${font(800, 24, 24, D)};letter-spacing:-0.6px;color:${INK.navy}">${temp(d.high)}</span></td></tr></table>`
    + `<div style="${font(600, 13, 17, B)};color:#3B3410;padding-top:5px">${d.low !== null ? `Low ${temp(d.low)}<br>` : ''}${esc(d.sky.word)}${popShown(d.precipChance) ? `, ${d.precipChance}${NBSP}%` : ''}</div>`
    + (cmShown(d.snowCm) ? `<div style="${font(800, 13, 17, B)};color:${INK.navy};padding-top:2px">About ${cm(d.snowCm)}${NBSP}cm</div>` : '');
}

function weekendRowHtml(data: WeatherData, o: Extract<WeatherSlot, { slot: 'weekend-row' }>): string {
  const days = weekendDays(data.forecast, o.now);
  if (!data.forecast || !days.length) return '';
  const at = data.forecast.issuedAt;
  const stamp = o.stamp ?? `Forecast for those days, as of ${WEEKDAY_LONG[weekdayOf(calgaryDate(at))]} ${clockTime(at)}`;
  const cells = days.map((d) => `<td align="center" valign="top" width="32%" style="width:32%">`
    + (o.labels !== false ? `<div style="${font(800, 13, 16, B)};color:#FFFFFF;padding-bottom:4px">${d.weekday}</div>` : '')
    + `<table ${TABLE} align="center"><tr><td width="28" valign="middle" style="width:28px">${glyph(d.sky.glyph, 28, 'colour')}</td>`
    + `<td valign="middle" style="padding-left:6px"><span style="${SR}">${WEEKDAY_LONG[d.weekday]}, high </span><span style="${font(800, 22, 24, D)};color:#FFFFFF">${temp(d.high)}</span></td></tr></table>`
    + `<div style="${font(600, 13, 17, B)};color:${INK.onNavy};padding-top:4px">${d.low !== null ? `Low ${temp(d.low)}<br>` : ''}${esc(d.sky.word)}${popShown(d.precipChance) ? `, ${d.precipChance}${NBSP}%` : ''}</div></td>`)
    .join('<td width="2%" style="width:2%;font-size:0;line-height:0">&nbsp;</td>');
  const row = `<div style="${font(600, 13, 18, B)};color:${INK.onNavy};padding:14px 0 8px">${esc(stamp)}</div>`
    + `<table ${TABLE} width="100%" class="cw-stack-z"><tr>${cells}</tr></table>`
    + '<div style="height:6px;line-height:6px;font-size:0" aria-hidden="true">&nbsp;</div>';
  if (!o.card) return row;
  // Its own night card (the night stays night in dark mode; the text is white / onNavy on it).
  return `<table ${TABLE} width="100%" bgcolor="${INK.night}" class="wx-night" style="background:${INK.night};border-radius:14px;border:1px solid transparent"><tr><td style="padding:16px 18px 14px">`
    + `<div role="heading" aria-level="3" style="${font(800, 30, 32, D)};color:#FFFFFF">${esc(o.card.title)}</div>`
    + row
    + `<div style="${font(600, 13, 18, B)};color:${INK.onNavy};padding-top:6px">Temperatures in °C. ${FORECAST_CREDIT}</div>`
    + '</td></tr></table>';
}

interface PickBit { html: string; text: string }
interface PickModel {
  ew: EventWeather;
  /** "−7 at 7:30 pm" (ECCC hourly, next 24 hours) or "Friday night: low −11" (the period forecast). */
  lead: string;
  /** The pill's bold line: "At 7:30 pm: −7" or the same period lead. */
  pillLead: string;
  bits: PickBit[];
  /** What the reader dresses for: wind chill, else the temperature. */
  feels: number;
  time: string;
  glyph: GlyphKey;
}

const capFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function pickModel(data: WeatherData, pick: PickFacts): PickModel | null {
  const ew = pickGetsWeather(data.forecast, pick);
  const feels = eventFeels(ew);
  if (!ew || feels === null) return null;
  const time = clockTime(pick.start);
  const chill = (wc: number | null, t: number): PickBit[] => (wc !== null && t - wc >= 3 ? [{ html: `wind chill ${temp(wc)}`, text: `wind chill ${temp(wc)}` }] : []);
  if (ew.hour) {
    const h = ew.hour;
    const pop = h.precipChance;
    const kind = precipWord(h.sky?.precip ?? null, h.temp);
    const bits = [...chill(h.windChill, h.temp), ...(popShown(pop) ? [{ html: esc(`${kind} ${chance(pop)}`), text: `${kind} ${chance(pop)}` }] : [])];
    return {
      ew, time, feels, bits,
      lead: `${temp(h.temp)} at ${time}`,
      pillLead: `At ${time}: ${temp(h.temp)}`,
      glyph: popShown(pop) ? (kind === 'snow' ? 'snow' : 'rain') : h.sky?.glyph ?? 'cloud',
    };
  }
  const p = ew.period!;
  const label = `${WEEKDAY_LONG[p.weekday]}${p.part === 'night' ? ' night' : ''}: ${p.part === 'night' ? 'low' : 'high'} ${temp(p.temp)}`;
  const pop = popShown(p.precipChance) ? p.precipChance : null;
  const bits: PickBit[] = [
    { html: esc(lowerFirst(p.sky.word)) + (pop !== null ? `, ${pop}${NBSP}%` : ''), text: lowerFirst(p.sky.word) + (pop !== null ? `, ${pop} per cent` : '') },
    ...chill(p.windChill, p.temp),
  ];
  return { ew, time, feels, bits, lead: label, pillLead: label, glyph: p.sky.glyph };
}

function pickHtml(data: WeatherData, o: Extract<WeatherSlot, { slot: 'pick' }>): string {
  const m = pickModel(data, o.pick);
  if (!m) return '';
  if ((o.style ?? 'line') === 'line') {
    const colour = o.muted ? INK.muted : INK.body;
    return `<table ${TABLE} style="margin-top:8px"><tr><td width="24" valign="middle" style="width:24px">${glyph(m.glyph, 24, 'colour')}</td>`
      + `<td valign="middle"${o.onYellow ? '' : ' class="cw-body"'} style="padding-left:8px;${font(800, 14, 18, B)};color:${o.onYellow ? INK.navy : colour}">${esc(m.lead)}`
      + m.bits.map((b) => `<br><span style="font-weight:600">${capFirst(b.html)}</span>`).join('') + '</td></tr></table>';
  }
  const rest = `${m.bits.map((b) => `, ${b.html}`).join('')}.`;
  const dressOk = o.dress === true && m.feels <= DRESS_WARM_AT;
  const shortTime = m.time.replace(/ (am|pm)$/, '');
  const main = dressOk
    ? `<strong>Dress warm for ${o.dressNoun ? `the ${esc(shortTime)} ${esc(o.dressNoun)}` : esc(m.time)}.</strong><br>${esc(m.lead)}${rest}`
    : `<strong>${esc(m.pillLead)}</strong>${rest}`;
  return `<table ${TABLE} style="margin-top:12px;border-collapse:separate"><tr><td bgcolor="#FFFFFF" class="wx-pill" style="background:#FFFFFF;border-radius:14px;border:1px solid transparent;padding:8px 14px 8px 8px">`
    + `<table ${TABLE}><tr><td width="30" valign="middle" style="width:30px">${glyph(m.glyph, 30, 'colour')}</td>`
    + `<td valign="middle" class="wx-pink" style="padding-left:8px;${font(600, 14, 19, B)};color:${INK.navy}">${main}</td></tr></table></td></tr></table>`;
}

const indoorChipHtml = (tags: string[] | undefined): string => (taggedIndoor(tags)
  ? `<div style="padding-top:10px;font-size:0;line-height:0"><span class="cw-tint cw-ink" style="display:inline-block;background:${INK.tint};color:${INK.navy};${font(800, 13, 17, B)};padding:6px 12px;border-radius:999px">Indoor</span></div>`
  : '');

function captionText(data: WeatherData, now: number): string {
  const today = calgaryDate(now);
  const d = dayOn(data.forecast, today);
  if (d) return `Today in Calgary: high ${temp(d.high)}, ${lowerFirst(d.sky.word)} (Environment Canada).`;
  // An afternoon forecast starts with "Tonight": say that rather than nothing.
  const tonight = data.forecast?.periods.find((p) => p.part === 'night' && p.date === today);
  return tonight ? `Tonight in Calgary: low ${temp(tonight.temp)}, ${lowerFirst(tonight.sky.word)} (Environment Canada).` : '';
}

function alertHtml(data: WeatherData, o: Extract<WeatherSlot, { slot: 'alert' }>): string {
  const list = majorWarnings(data.warnings).slice(0, 2);
  if (!list.length) return '';
  const cards = list.map((w) => {
    const until = w.expires != null ? `, until ${dayTime(w.expires, true)}` : '';
    return `<table ${TABLE} width="100%" bgcolor="#FFFFFF" class="cw-card" style="background:#FFFFFF;border-radius:14px;border:2px solid ${INK.navy};margin-bottom:12px"><tr><td style="padding:16px 20px">`
      + `<span class="wx-chip" style="display:inline-block;background:${INK.navy};color:#FFFFFF;${font(800, 13, 16, B)};padding:6px 11px;border-radius:999px">Also in effect</span>`
      + `<div class="cw-ink" style="${font(800, 24, 27, DC)};letter-spacing:-0.2px;color:${INK.ink};padding-top:10px">${esc(w.name)} from Environment Canada${esc(until)}.</div>`
      + `<div style="${font(700, 15, 22, B)};padding-top:6px"><a class="cw-lnk" href="${href(ECCC_WARNINGS_PAGE)}" style="color:${INK.blue};text-decoration:underline;display:inline-block;padding:10px 0">Read the ${w.type} on weather.gc.ca</a></div>`
      + '</td></tr></table>';
  }).join('');
  return o.inner ? cards : sectionRow({ register: 'stoppress', inner: cards, top: o.top ?? 12, bottom: o.bottom ?? 0 });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Weather HTML for one slot of one email. Returns '' when the data is missing,
 * when the slot does not apply to the register, or when the rules say nothing
 * should show (no qualifying pick, no warning in effect, fewer than 5 days).
 */
export function renderWeather(register: Register, data: WeatherData | null | undefined, opts: WeatherSlot): string {
  if (!SLOT_REGISTERS[opts.slot].includes(register)) return '';
  if (opts.slot === 'indoor-chip') return indoorChipHtml(opts.tags);
  if (!data) return '';
  try {
    switch (opts.slot) {
      case 'week': return weekHtml(register, data, opts);
      case 'weekend-row': return weekendRowHtml(data, opts);
      case 'planner-day': return plannerDayHtml(data, opts.date);
      case 'pick': return pickHtml(data, opts);
      case 'caption': return esc(captionText(data, opts.now));
      case 'alert': return alertHtml(data, opts);
    }
  } catch {
    // A weather bug must never take an email down with it.
    return '';
  }
  return '';
}

/** Plain-text twin of renderWeather: same content, same order, 72 columns. */
export function renderWeatherText(register: Register, data: WeatherData | null | undefined, opts: WeatherSlot): string {
  if (!SLOT_REGISTERS[opts.slot].includes(register)) return '';
  if (opts.slot === 'indoor-chip') return taggedIndoor(opts.tags) ? 'Indoor.' : '';
  if (!data) return '';
  try {
    switch (opts.slot) {
      case 'week': {
        const m = weekModel(register, data, opts);
        if (!m) return '';
        const words = (s: string) => s.replace(/ km\/h/g, ' kilometres an hour').replace(/ cm\b/g, ' centimetres');
        const rows = m.days.map((d) => {
          const extra = [
            popShown(d.precipChance) ? `${d.precipChance} per cent` : '',
            cmShown(d.snowCm) ? `about ${cm(d.snowCm)} centimetres` : '',
          ].filter(Boolean).join(', ');
          return wrapText(`${d.weekday} ${d.dayOfMonth}: high ${temp(d.high)}${d.low !== null ? `, low ${temp(d.low)}` : ''}. ${d.sky.word}${extra ? `, ${extra}` : ''}.`, 70, '  ');
        });
        return [
          textHeading(m.title),
          wrapText(`Weather in Calgary, ${m.dates}. ${m.stamp}.`),
          ...m.warnings.map((w) => `${wrapText(`${w.name} in effect for Calgary${w.expires != null ? `, until ${dayTime(w.expires)}` : ''}.`)}\n${textLinkLine('Environment Canada', ECCC_WARNINGS_PAGE)}`),
          wrapText(words(sentence(m.shown[0]))),
          ...rows,
          ...m.shown.slice(1).filter((f) => f.kind !== 'range').map((f) => wrapText(`${f.label}: ${words(sentence(f))}`)),
          wrapText(sourceLine(data, m.days[0], true).replace('°C', 'degrees Celsius')),
        ].join('\n');
      }
      case 'weekend-row': {
        const days = weekendDays(data.forecast, opts.now);
        if (!data.forecast || !days.length) return '';
        const rows = days.map((d) => wrapText(`${WEEKDAY_LONG[d.weekday]}: high ${temp(d.high)}${d.low !== null ? `, low ${temp(d.low)}` : ''}. ${d.sky.word}${popShown(d.precipChance) ? `, ${d.precipChance} per cent` : ''}.`));
        return opts.card ? [textHeading(opts.card.title), ...rows, wrapText(`Temperatures in degrees Celsius. ${FORECAST_CREDIT}`)].join('\n') : rows.join('\n');
      }
      case 'planner-day': {
        const d = dayOn(data.forecast, opts.date);
        if (!d) return '';
        return wrapText(`High ${temp(d.high)}${d.low !== null ? `, low ${temp(d.low)}` : ''}. ${d.sky.word}${popShown(d.precipChance) ? `, ${d.precipChance} per cent` : ''}${cmShown(d.snowCm) ? `, about ${cm(d.snowCm)} centimetres` : ''}.`);
      }
      case 'pick': {
        const m = pickModel(data, opts.pick);
        if (!m) return '';
        const dressOk = opts.style === 'pill' && opts.dress === true && m.feels <= DRESS_WARM_AT;
        const shortTime = m.time.replace(/ (am|pm)$/, '');
        const lead = dressOk ? `Dress warm for ${opts.dressNoun ? `the ${shortTime} ${opts.dressNoun}` : m.time}. ` : '';
        return wrapText(`${lead}${m.lead}${m.bits.map((b) => `, ${b.text}`).join('')}.`);
      }
      case 'caption': return captionText(data, opts.now);
      case 'alert': {
        return majorWarnings(data.warnings).slice(0, 2).map((w) =>
          `${wrapText(`Also in effect: ${w.name} from Environment Canada${w.expires != null ? `, until ${dayTime(w.expires, true)}` : ''}.`)}\n${textLinkLine(`Read the ${w.type}`, ECCC_WARNINGS_PAGE)}`).join('\n');
      }
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Put planner-day weather into a rendered `weekendPlanner()` without changing
 * the kit: inserted after each yellow head's date line. `dates` maps the
 * planner's day label ("Fri" or "Friday") to its Calgary date. Days missing
 * from the forecast, or from `dates`, are left untouched.
 */
export function injectPlannerWeather(plannerHtml: string, data: WeatherData | null | undefined, dates: Record<string, string>): string {
  if (!data?.forecast) return plannerHtml;
  return plannerHtml.replace(
    /(<div role="heading" aria-level="3"[^>]*>)([^<]*)(<\/div><div[^>]*>[^<]*<\/div>)/g,
    (whole, open: string, label: string, rest: string) => {
      const date = dates[label.trim()];
      const wx = date ? renderWeather('events', data, { slot: 'planner-day', date }) : '';
      return wx ? `${open}${label}${rest}${wx}` : whole;
    },
  );
}

/** Calgary dates for the planner labels of a weekend, for injectPlannerWeather. */
export function plannerDates(data: WeatherData | null | undefined, now: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of weekendDays(data?.forecast, now)) { out[d.weekday] = d.date; out[WEEKDAY_LONG[d.weekday as Weekday]] = d.date; }
  return out;
}

export { forecastForEvent };
