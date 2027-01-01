/**
 * Digest-only fragments for the paper kit: the pieces the Monday brief,
 * Thursday picks, "Your week" and the welcome need that no other sender uses
 * (approved mockups in emailv4/emails/{monday,thursday,your-week,welcome}).
 *
 * Same rules as components.ts: plain strings are escaped, only `raw()` kit
 * fragments pass through, every filled box has a transparent border for
 * Windows high contrast, no rules, no tracked capitals, no numbered eyebrows.
 * Every number these print comes from the caller's real data; a fragment
 * with nothing true to say is simply not called.
 */

import { CATEGORY, categoryTokens, FONT, INK, type CategoryKey } from './tokens.js';
import type { Register } from './register.js';
import { esc, font, href, spacer, t, table, twin, markImg, type Text } from './html.js';
import { chip } from './components.js';
import type { MarkKey } from './assets.js';

const D = FONT.display;
const DC = FONT.condensed;

/** A soft tint pill under the conditions strip: "4 days, nothing". */
export function quietRunChip(label: string): string {
  return `${table({ width: 'auto', style: 'margin-top:12px' })}<tr><td bgcolor="${INK.tint}" class="cw-tint cw-tile" style="background:${INK.tint};border-radius:999px;padding:7px 14px;border:1px solid transparent;${font(700, 14, 18)};color:${INK.navy}"><span class="cw-navy">${esc(label)}</span></td></tr></table>`;
}

export interface UsualWeek {
  /** "3 wks ago", "Last week", "This week". */
  label: string;
  count: number;
  /** The week this email is about (drawn navy, bold label). */
  current?: boolean;
}

/**
 * "Your usual: 2 to 6 a week" with four live bars (three prior weeks and this
 * one) over a tint band marking the usual range. Bars are table cells with a
 * height, so they survive images off and every count is printed under its bar.
 */
export function usualRange(options: { title: string; sentence: string; weeks: UsualWeek[]; low: number; high: number }): string {
  const max = Math.max(1, options.high, ...options.weeks.map((w) => w.count));
  const H = 96;
  const bandTop = Math.round(H * (1 - options.high / max));
  const bandH = Math.max(6, Math.round(H * ((options.high - options.low) / max)));
  const cols = options.weeks.map((w) => {
    const h = w.count ? Math.max(6, Math.round((w.count / max) * H)) : 3;
    const bg = w.current ? INK.navy : '#A9B4C6';
    return `<td valign="bottom" align="center" width="18%" style="width:18%;padding:0 4px">`
      + `<div style="height:${H - h}px;line-height:0;font-size:0">&nbsp;</div>`
      + `<div class="cw-tile${w.current ? ' cw-heat3' : ''}" style="height:${h}px;background:${bg};border-radius:6px 6px 0 0;border:1px solid transparent;line-height:0;font-size:0">&nbsp;</div>`
      + `<div class="cw-navy" style="${font(800, 18, 22, DC)};color:${INK.navy};padding-top:6px">${esc(String(w.count))}</div>`
      + `<div class="${w.current ? 'cw-ink' : 'cw-mut'}" style="${font(w.current ? 800 : 600, 13, 16)};color:${w.current ? INK.ink : INK.muted}">${esc(w.label)}</div></td>`;
  }).join('');
  const band = `<td valign="top" width="28%" style="width:28%;padding:${bandTop}px 0 0 8px">`
    + `${table({ bg: INK.tint, cls: 'cw-tint', style: `border-radius:8px;border:1px solid transparent;min-height:${bandH}px` })}<tr><td style="padding:8px 10px;${font(700, 13, 17)};color:${INK.navy}"><span class="cw-navy">Usual<br>${esc(`${options.low} to ${options.high}`)}</span></td></tr></table></td>`;
  return `<div class="cw-ink" role="heading" aria-level="3" style="${font(800, 21, 26, D)};letter-spacing:-0.4px;color:${INK.ink};padding-top:22px">${esc(options.title)}</div>`
    + `<div class="cw-body" style="${font(400, 16, 24)};color:${INK.body};padding-top:4px">${esc(options.sentence)}</div>`
    + spacer(14)
    + `${table({ attrs: `aria-label="${esc(`Reports per week: ${options.weeks.map((w) => `${w.label} ${w.count}`).join(', ')}. Usual ${options.low} to ${options.high}.`)}"` })}<tr>${cols}${band}</tr></table>`;
}

/**
 * "Worth knowing": the one pattern of the week on a navy card, yellow word
 * chip, condensed headline, optional count tiles (the lit ones yellow), body
 * and a muted method note. Navy in both themes, so no swap classes.
 */
export function worthKnowing(options: { headline: string; body?: string; tiles?: { figure: string; label: string; lit?: boolean }[]; note?: string }): string {
  // Four clock tiles do not fit one row at 390 without breaking "Afternoon"
  // mid-word, so more than three set as rows of two.
  const all = options.tiles ?? [];
  const perRow = all.length > 3 ? 2 : Math.max(1, all.length);
  const rows: (typeof all)[] = [];
  for (let i = 0; i < all.length; i += perRow) rows.push(all.slice(i, i + perRow));
  const tiles = rows.length
    ? rows.map((row) => `${spacer(rows.length > 1 ? 8 : 16)}${table({ cls: 'cw-stack-z' })}<tr>${row.map((tile) => {
      const bg = tile.lit ? INK.yellow : INK.slip;
      const fg = tile.lit ? INK.navy : '#FFFFFF';
      return `<td valign="top" align="center" width="${Math.floor(96 / perRow)}%" bgcolor="${bg}" class="cw-tile${tile.lit ? ' cw-keep' : ''}" style="background:${bg};border-radius:10px;padding:10px 4px 9px;border:1px solid transparent">`
        + `<div style="${font(800, 24, 26, D)};color:${fg}">${esc(tile.figure)}</div><div style="${font(700, 13, 16)};color:${fg};padding-top:2px">${esc(tile.label)}</div></td>`;
    }).join('<td class="cw-gap" width="2%" style="width:2%;font-size:0;line-height:0">&nbsp;</td>')}</tr></table>`).join('')
    : '';
  return `${table({ bg: INK.navy, style: 'border-radius:14px;border:1px solid transparent', cls: 'cw-band' })}<tr><td style="padding:24px 22px 22px">`
    + `<div style="font-size:0">${chip('Worth knowing', 'going')}</div>`
    + `<div role="heading" aria-level="3" style="${font(800, 30, 32, DC)};letter-spacing:-0.3px;color:#FFFFFF;padding-top:14px">${esc(options.headline)}</div>`
    + tiles
    + (options.body ? `<p style="margin:16px 0 0;${font(400, 17, 26)};color:${INK.onNavy}">${esc(options.body)}</p>` : '')
    + (options.note ? `<p style="margin:12px 0 0;${font(400, 15, 22)};color:${INK.onNavyMuted}">${esc(options.note)}</p>` : '')
    + `</td></tr></table>`;
}

/** City edition: where reports came in, as live bars with the count printed. */
export function areaBars(rows: { name: string; count: number }[], options: { title: string; intro?: string; foot?: string }): string {
  const max = Math.max(1, ...rows.map((r) => r.count));
  const body = rows.map((r) => {
    const pct = Math.max(6, Math.round((r.count / max) * 100));
    return `<tr><td valign="middle" width="38%" class="cw-navy" style="width:38%;padding:7px 10px 7px 0;${font(700, 15, 20)};color:${INK.navy}">${esc(r.name)}</td>`
      + `<td valign="middle" style="padding:7px 0">${table()}<tr><td width="${pct}%" class="cw-tile" style="width:${pct}%;height:14px;background:${INK.navy};border-radius:4px;border:1px solid transparent;font-size:0;line-height:0">&nbsp;</td><td style="font-size:0;line-height:0">&nbsp;</td></tr></table></td>`
      + `<td valign="middle" align="right" width="44" class="cw-navy" style="width:44px;padding:7px 0 7px 10px;${font(800, 18, 22, DC)};color:${INK.navy}">${esc(String(r.count))}</td></tr>`;
  }).join('');
  return `${table({ bg: '#FFFFFF', cls: 'cw-card', style: 'border-radius:14px;border:1px solid transparent' })}<tr><td style="padding:20px 22px 18px">`
    + `<h3 class="cw-navy" style="margin:0;${font(800, 21, 26, D)};letter-spacing:-0.4px;color:${INK.navy}">${esc(options.title)}</h3>`
    + (options.intro ? `<div class="cw-mut" style="${font(600, 13, 19)};color:${INK.muted};padding-top:4px">${esc(options.intro)}</div>` : '')
    + `${spacer(8)}${table()}${body}</table>`
    + (options.foot ? `<div class="cw-mut" style="${font(400, 14, 20)};color:${INK.muted};padding-top:10px">${esc(options.foot)}</div>` : '')
    + `</td></tr></table>`;
}

export interface CornerChip {
  label: string;
  href: string;
  /** navy = the reader's place; white = a setting; interest = a weekend interest; blue = the edit action. */
  tone?: 'navy' | 'white' | 'interest' | 'blue';
  ariaLabel?: string;
}

export interface CornerGroup {
  title: string;
  sub?: string;
  chips: CornerChip[];
}

/**
 * "Delivered to": the reader's corner, built only from what they gave us
 * (first name, area word, ring, topics or interests), each setting a real
 * link to the exact place it is changed. Never prints a street address.
 */
export function cornerCard(options: {
  register: Register;
  name: string;
  /** "At home in Beltline", "Calgary, Alberta" */
  lines: string[];
  /** Plain facts under the address card ("Reading the Monday brief since August 2026."). */
  facts?: string[];
  groups: CornerGroup[];
  link?: { label: string; href: string };
  note?: string;
}): string {
  const weekend = options.register === 'events';
  const stamp: MarkKey = options.register === 'events' ? 'stamp-weekend' : options.register === 'both' ? 'stamp-both' : 'stamp-record';
  const stampW = stamp === 'stamp-both' ? 217 : 110;
  const bg = weekend ? '#FFF1B8' : INK.tint;
  const chipHtml = (c: CornerChip) => {
    const s = c.tone === 'navy' ? { bg: INK.navy, fg: weekend ? INK.yellow : '#FFFFFF', cls: 'cw-chip-rec' }
      : c.tone === 'interest' ? { bg: '#E6EEFB', fg: INK.blue, cls: '' }
        : c.tone === 'blue' ? { bg: INK.blue, fg: '#FFFFFF', cls: '' }
          : { bg: '#FFFFFF', fg: INK.navy, cls: 'cw-card cw-navy' };
    const aria = c.ariaLabel ? ` aria-label="${esc(c.ariaLabel)}"` : '';
    return `<a href="${href(c.href)}"${aria} class="cw-chip ${s.cls}" style="display:inline-block;background:${s.bg};color:${s.fg};${font(800, 14, 18)};padding:13px 16px;margin:0 8px 8px 0;border-radius:999px;border:1px solid transparent;text-decoration:none">${esc(c.label)}</a>`;
  };
  const groups = options.groups.map((g) => `<div class="cw-ink" role="heading" aria-level="3" style="${font(800, 18, 23, D)};color:${INK.ink};padding-top:18px">${esc(g.title)}</div>`
    + (g.sub ? `<div class="cw-mut" style="${font(600, 14, 20)};color:${INK.muted};padding-top:2px">${esc(g.sub)}</div>` : '')
    + `<div style="padding-top:12px;font-size:0;line-height:0">${g.chips.map(chipHtml).join('')}</div>`).join('');
  const address = `${table({ cls: 'cw-stack' })}<tr><td valign="top">`
    + `${table({ bg: '#FFFFFF', cls: 'cw-card', style: 'border-radius:10px;border:1px solid transparent' })}<tr><td style="padding:16px 18px">`
    + `<div class="cw-mut" style="${font(600, 14, 18)};color:${INK.muted}">Delivered to</div>`
    + `<div class="cw-navy" style="${font(800, 26, 30, D)};letter-spacing:-0.6px;color:${INK.navy};padding-top:2px">${esc(options.name)}</div>`
    + options.lines.map((l) => `<div class="cw-navy" style="${font(600, 16, 22)};color:${INK.navy}">${esc(l)}</div>`).join('')
    + `</td></tr></table></td>`
    + `<td valign="top" align="right" width="${stampW + 8}" class="cw-hide-m" style="width:${stampW + 8}px;padding-left:12px">${markImg(stamp, stampW)}</td></tr></table>`;
  return `${table({ bg, cls: weekend ? 'cw-card' : 'cw-tint', style: 'border-radius:18px;border:1px solid transparent' })}<tr><td class="cw-cp" style="padding:22px 20px 20px">`
    + address
    + (options.facts?.length ? `<div class="cw-body" style="${font(600, 15, 22)};color:${INK.body};padding-top:14px">${options.facts.map(esc).join('<br>')}</div>` : '')
    + groups
    + (options.link ? `<div style="padding-top:6px"><a href="${href(options.link.href)}" class="cw-lnk" style="display:inline-block;padding:12px 0;${font(800, 16, 20)};color:${INK.blue};text-decoration:underline">${esc(options.link.label)}</a></div>` : '')
    + (options.note ? `<div class="cw-mut" style="${font(400, 14, 20)};color:${INK.muted};padding-top:8px">${esc(options.note)}</div>` : '')
    + `</td></tr></table>`;
}

/**
 * The editor's note from the planner (weekly_email_plans), restyled for the
 * paper. `style` keeps its class (`cw-contribution-<style>`) so each format
 * stays recognisable. `content` is the planner body already rendered by the
 * caller through the safe inline parser.
 */
export function editorNote(options: { register: Register; style: string; label: string; title: string; content: Text; byline?: string; cta?: { label: string; href: string } }): string {
  const weekend = options.register === 'events';
  const r = weekend ? 24 : 14;
  const story = options.style === 'personal-story';
  const bg = story ? INK.tint : '#FFFFFF';
  return `${table({ bg, cls: `${story ? 'cw-tint' : 'cw-card'} cw-contribution-${esc(options.style)}`, style: `border-radius:${r}px;border:1px solid transparent` })}<tr><td class="cw-cp" style="padding:24px 24px 22px">`
    + `<div style="font-size:0">${chip(options.label, 'editionRecord')}</div>`
    + `<h2 class="cw-navy" style="margin:14px 0 0;${font(800, story ? 26 : 23, story ? 30 : 27, D)};letter-spacing:-0.5px;color:${INK.navy}">${esc(options.title)}</h2>`
    + `<div class="cw-body" style="${font(400, 16, 25)};color:${INK.body}">${t(options.content)}</div>`
    + (options.byline ? `<div class="cw-mut" style="${font(600, 14, 20)};color:${INK.muted};padding-top:14px">${esc(options.byline)}</div>` : '')
    + (options.cta ? `<div style="padding-top:6px"><a href="${href(options.cta.href)}" class="cw-lnk" style="display:inline-block;padding:12px 0;${font(800, 16, 20)};color:${INK.blue};text-decoration:underline">${esc(options.cta.label)}</a></div>` : '')
    + `</td></tr></table>`;
}

/**
 * Blend glance, "Looking ahead": picks per weekend day as small tiles, the
 * reader's going day in yellow with the words "You're going".
 */
export function picksByDay(days: { day: string; count: number; going?: boolean }[]): string {
  const cells = days.map((d) => {
    const bg = d.going ? INK.yellow : '#FFFFFF';
    return `<td valign="top" width="${Math.floor(96 / days.length)}%" bgcolor="${bg}" class="cw-tile ${d.going ? 'cw-keep' : 'cw-card'}" style="background:${bg};border-radius:12px;padding:12px 12px 11px;border:1px solid transparent">`
      + `<div class="${d.going ? '' : 'cw-navy'}" style="${font(800, 22, 24, D)};color:${INK.navy}">${esc(d.day)}</div>`
      + `<div class="${d.going ? '' : 'cw-navy'}" style="${font(700, 14, 18)};color:${INK.navy};padding-top:2px">${esc(`${d.count} ${d.count === 1 ? 'pick' : 'picks'}`)}</div>`
      + (d.going ? `<div style="${font(800, 13, 16)};color:${INK.navy};padding-top:4px">You’re going</div>` : '')
      + `</td>`;
  }).join('<td class="cw-gap" width="2%" style="width:2%;font-size:0;line-height:0">&nbsp;</td>');
  return `${table({ cls: 'cw-stack-z' })}<tr>${cells}</tr></table>`;
}

/** A small muted label over a glance block ("Looking back", "Looking ahead"). */
export function glanceLabel(title: string, meta?: string): string {
  return `<div class="cw-ink" role="heading" aria-level="3" style="${font(800, 20, 24, D)};letter-spacing:-0.3px;color:${INK.ink};padding-top:22px">${esc(title)}</div>`
    + (meta ? `<div class="cw-mut" style="${font(600, 14, 20)};color:${INK.muted};padding:2px 0 12px">${esc(meta)}</div>` : spacer(12));
}

/** A paragraph in the register's body voice (one place, so leading never drifts). */
export function para(text: Text, options: { top?: number; muted?: boolean; size?: number } = {}): string {
  const size = options.size ?? (options.muted ? 14 : 16);
  const cls = options.muted ? 'cw-mut' : 'cw-body';
  return `<p class="${cls}" style="margin:${options.top ?? 12}px 0 0;${font(options.muted ? 400 : 400, size, Math.round(size * 1.55))};color:${options.muted ? INK.muted : INK.body}">${t(text)}</p>`;
}

/** A standalone underlined link, 44px tall target. */
export function blockLink(label: string, url: string, options: { ariaLabel?: string } = {}): string {
  const aria = options.ariaLabel ? ` aria-label="${esc(options.ariaLabel)}"` : '';
  return `<a href="${href(url)}"${aria} class="cw-lnk" style="display:inline-block;padding:12px 0;${font(800, 16, 20)};color:${INK.blue};text-decoration:underline">${esc(label)}</a>`;
}

/**
 * A category word as the record uses it in running meta (no colour alone):
 * exported so the text part and the HTML agree on the word.
 */
export const categoryWord = (category: CategoryKey): string => categoryTokens(category).label;

/** Byline mark keyed by register (re-exported for senders that build their own byline rows). */
export const bylineMark = (register: Register): string => twin(register === 'events' ? 'byline-weekend' : register === 'both' ? 'byline-blend' : 'byline-record', register === 'both' ? 98 : 56);
