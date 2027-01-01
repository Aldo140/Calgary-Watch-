/**
 * The paper kit's components (DIRECTION.md sections 5 and 7; approved mockups
 * in emailv4/emails/<family>/*.html).
 *
 * Two kinds of function:
 *
 *   - Rows (`masthead`, `cover`, `headline`, `fold`, `sectionRow`, `ctaRow`,
 *     `signoff`, `stopPressBand`, `footer`) return `<tr>` rows that go straight
 *     into the sheet built by `paperDocument`. Each row carries its own ground,
 *     so the blend can turn from record paper to weekend paper at the fold.
 *   - Fragments (`sectionHead`, `statTiles`, `conditionsCard`, `reportRow`,
 *     `closestCard`, `ticketHero`, `ticketRow`, `noticeCard`, `keyValues`,
 *     `chip`, `button`, `subscriptionCard`, ...) return HTML placed inside a
 *     `sectionRow`.
 *
 * Every string argument is plain text and is escaped. Pass `raw()` only for a
 * fragment the kit built (e.g. `distance()`), never for data.
 *
 * Hard rules enforced here and by tests/emailPaper.test.ts: no accent dash
 * before labels, no numbered eyebrows, no decorative rules or hairlines, no
 * tracked uppercase labels, no remote images, one h1 per email.
 */

import { CATEGORY, CHIP, FONT, HEAT, INK, categoryTokens, tokensFor, groundFor, type CategoryKey } from './tokens.js';
import type { Register } from './register.js';
import { COVERS, coverCid, type CoverKey, type MarkKey } from './assets.js';
import { distance as distanceHtml, distanceWords, esc, font, href, highlight, img, markImg, raw, spacer, t, table, twin, type Text } from './html.js';

const D = FONT.display;
const DC = FONT.condensed;

/** A row on its own ground. `id` makes it an in-page anchor target. */
function groundRow(ground: string, inner: string, options: { id?: string; weekend?: boolean } = {}): string {
  const cls = ground === INK.paperWeekend ? 'cw-ground-wk' : 'cw-ground';
  return `<tr><td style="padding:0"${options.id ? ` id="${esc(options.id)}"` : ''}>${table({ bg: ground, cls })}${inner}</table></td></tr>`;
}

// ---------------------------------------------------------------------------
// Chips and buttons
// ---------------------------------------------------------------------------

export type ChipTone = keyof typeof CHIP | CategoryKey | 'white';

/** A word chip. Status is always a word, never colour alone. */
export function chip(label: Text, tone: ChipTone = 'interest', options: { cls?: string } = {}): string {
  const c = tone === 'white' ? { bg: '#FFFFFF', fg: INK.navy }
    : (CHIP as Record<string, { bg: string; fg: string }>)[tone] ?? categoryTokens(tone);
  const keep = tone === 'going' || tone === 'action' ? ' cw-keep' : '';
  const rec = tone === 'editionRecord' ? ' cw-chip-rec' : tone === 'white' ? ' cw-card cw-navy' : '';
  return `<span class="cw-chip${keep}${rec}${options.cls ? ` ${options.cls}` : ''}" style="display:inline-block;background:${c.bg};color:${c.fg};${font(800, 13, 15)};padding:8px 13px;border-radius:999px;border:1px solid transparent;mso-line-height-rule:exactly">${t(label)}</span>`;
}

/** Category word tile for report rows (category in words, not colour). */
export function categoryChip(category: CategoryKey, label?: string): string {
  return chip(label ?? categoryTokens(category).label, category);
}

export type ButtonTone = 'record' | 'weekend' | 'night' | 'stop';

export interface ButtonOptions {
  label: string;
  href: string;
  tone: ButtonTone;
  /** Full width of the content column (528 on desktop). Default true. */
  full?: boolean;
  /** Accessible name; must start with the visible label (WCAG 2.5.3). */
  ariaLabel?: string;
  /** Append a → (mockups do on record/notice CTAs). Default true. */
  arrow?: boolean;
}

/**
 * The one CTA pill, with an Outlook VML roundrect (A11Y.md: every CTA has a
 * VML fallback). Record: navy pill, paper in dark. Weekend: blue pill, yellow
 * in dark. Night (on a navy block): yellow pill. Stop: blue "Open the map".
 */
export function button(options: ButtonOptions): string {
  // The pill colour lives on the VML roundrect (Outlook) and on the link
  // (everyone else), never on the cell: Outlook paints a cell background
  // square, behind the rounded corners (QA round 2).
  const { label, tone } = options;
  if (options.ariaLabel && !options.ariaLabel.startsWith(label)) {
    throw new Error(`paper kit: aria-label "${options.ariaLabel}" must start with the visible label "${label}"`);
  }
  const bg = tone === 'record' ? INK.navy : tone === 'night' ? INK.yellow : INK.blue;
  const fg = tone === 'night' ? INK.navy : '#FFFFFF';
  const cls = tone === 'record' ? 'rec' : tone === 'weekend' ? 'wk' : 'x';
  const full = options.full !== false;
  const width = full ? 528 : Math.min(528, Math.round(label.length * 9.5 + 64));
  const link = href(options.href);
  const arrow = options.arrow === false ? '' : '&nbsp;&rarr;';
  const aria = options.ariaLabel ? ` aria-label="${esc(options.ariaLabel)}"` : '';
  return `${table({ cls: full ? '' : 'cw-btnw', width: full ? '100%' : 'auto' })}<tr><td align="center" class="cw-cell-${cls}" style="border-radius:999px">`
    + `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${link}" style="height:56px;v-text-anchor:middle;width:${width}px;" arcsize="50%" stroke="f" fillcolor="${bg}"><w:anchorlock/><center style="color:${fg};font-family:Arial,sans-serif;font-size:17px;font-weight:bold;">${esc(label)}</center></v:roundrect><![endif]-->`
    + `<!--[if !mso]><!-- --><a href="${link}"${aria} class="cw-btn cw-btn-${cls}" style="display:${full ? 'block' : 'inline-block'};background:${bg};color:${fg};${font(800, 17, 22)};padding:17px 24px;border-radius:999px;text-align:center;text-decoration:none;border:2px solid transparent">${esc(label)}${arrow}</a><!--<![endif]-->`
    + `</td></tr></table>`;
}

/** A button on its own row, with an optional one-line aside under it. */
export function ctaRow(options: ButtonOptions & { register: Register; aside?: Text; top?: number }): string {
  const ground = groundFor(options.register, options.register === 'events' ? 'back' : 'front');
  const aside = options.aside
    ? `<tr><td class="cw-px cw-body" align="center" style="padding:14px 36px 0;${font(400, 15, 22)};color:${INK.body};text-align:center">${t(options.aside)}</td></tr>`
    : '';
  return groundRow(ground, `<tr><td class="cw-px" style="padding:${options.top ?? 36}px 36px 0">${button(options)}</td></tr>${aside}`);
}

/** An underlined text link in the register's link colour. */
export function textLink(label: Text, url: string, options: { ariaLabel?: string; block?: boolean } = {}): string {
  const aria = options.ariaLabel ? ` aria-label="${esc(options.ariaLabel)}"` : '';
  const pad = options.block ? 'display:inline-block;padding:12px 0;' : '';
  return `<a href="${href(url)}"${aria} class="cw-lnk" style="${pad}color:${INK.blue};font-weight:800;text-decoration:underline">${t(label)}</a>`;
}

// ---------------------------------------------------------------------------
// Preheader
// ---------------------------------------------------------------------------

/**
 * Inbox preview line (<=90 characters) plus zero-width padding so clients do
 * not pull masthead text into the preview.
 */
export function preheader(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(clean)}</div>`
    + `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${'&zwnj;&nbsp;'.repeat(90)}</div>`;
}

// ---------------------------------------------------------------------------
// S1 Masthead + edition line
// ---------------------------------------------------------------------------

export interface Ear { figure: string; label: string }
export interface Tab { label: string; href: string; shape: 'record' | 'weekend' | 'plans' }

export type MastheadOptions =
  | {
    register: 'safety' | 'both';
    /** "Monday, January 11" */
    date: string;
    /** "Beltline edition" or "Calgary edition" */
    edition: string;
    /** "No. 21" or "Your first edition". Omit when unknown. */
    issue?: string;
    /** "The Monday brief", "Your week" */
    chip: string;
    /** Desktop ears: one real number left, the fixed promise right. */
    ears?: { left?: Ear; right?: Ear };
    /** Blend index, in the order the sections actually appear. */
    tabs?: Tab[];
  }
  | {
    register: 'events';
    date: string;
    /** "Beltline" or "Calgary" */
    place: string;
    /** "Thursday picks", "Your first Thursday picks" */
    chip: string;
    /** Defaults to "The weekend section". */
    section?: string;
  }
  | {
    register: 'notice';
    /** "Your account", "For businesses", "For vendors", "Features", "Advertising" */
    desk: string;
    date: string;
  };

const lockAlt = (size: number, color: string) =>
  `${font(800, size, '1.1', D)};color:${color};letter-spacing:-1px`;

function ear(side: 'left' | 'right', e?: Ear): string {
  const inner = e
    ? `<div class="cw-ink" style="${font(800, 28, 28, D)};letter-spacing:-0.8px;color:${INK.navy}">${esc(e.figure)}</div>`
      + `<div class="cw-mut" style="${font(600, 13, 17)};color:${INK.muted};padding-top:5px">${esc(e.label)}</div>`
    : '';
  return `<td width="104" valign="bottom" align="${side}" class="cw-hide-m" style="width:104px;text-align:${side};padding-bottom:6px">${inner}</td>`;
}

const sep = '<span aria-hidden="true"> · </span>';

/**
 * S1. The nameplate tells you which paper and which section before you read a
 * word: record lockup on cool paper, weekend nameplate on the yellow
 * cut-paper flag, blend adds the section tabs, notice is the compact lockup
 * with the desk. Stop press uses `stopPressBand` instead.
 */
export function masthead(options: MastheadOptions): string {
  if (options.register === 'notice') {
    const inner = `<tr><td class="cw-px" style="padding:26px 36px 0">${table({ cls: 'cw-nrow' })}<tr>`
      + `<td align="left" valign="middle">${twin('lockup-h', 196, { alt: 'CalgaryWatch', cls: 'cw-lock-h', altStyle: lockAlt(26, INK.navy) })}</td>`
      + `<td align="right" valign="middle" style="text-align:right"><div class="cw-ink" style="${font(800, 14, 18)};color:${INK.navy}">${esc(options.desk)}</div>`
      + `<div class="cw-mut" style="${font(600, 13, 18)};color:${INK.muted};padding-top:2px">${esc(options.date)}</div></td>`
      + `</tr></table></td></tr>`;
    return groundRow(INK.paperRecord, inner);
  }

  if (options.register === 'events') {
    const flag = `<tr><td class="cw-px cw-flagpad" style="padding:24px 24px 0">${table({ bg: INK.yellow, cls: 'cw-flag', style: 'border-radius:24px' })}`
      + `<tr><td align="center" bgcolor="${INK.yellow}" style="background:${INK.yellow};border-radius:24px">`
      + twin('flag-weekend', 552, { alt: 'CalgaryWatch', fluid: true, style: 'border-radius:24px;', altStyle: `${lockAlt(40, INK.navy)};` })
      + `</td></tr></table></td></tr>`;
    const line = `<tr><td align="center" class="cw-px" style="padding:18px 36px 0;text-align:center">${chip(options.chip, 'editionWeekend')}`
      + `<div class="cw-mut" style="${font(600, 14, 20)};color:${INK.muted};padding-top:10px"><span class="cw-brk">${esc(options.date)}</span><span class="cw-brk-sep">${sep}</span>`
      + `<span class="cw-ink" style="color:${INK.navy};font-weight:800">${esc(options.place)}</span>${sep}${esc(options.section ?? 'The weekend section')}</div></td></tr>`;
    return groundRow(INK.paperWeekend, flag + line);
  }

  // safety + both: the record masthead
  const plate = `<tr><td class="cw-px" style="padding:30px 36px 0">${table()}<tr>${ear('left', options.ears?.left)}`
    + `<td align="center" valign="bottom" style="padding:0 4px">${twin('lockup-record', 300, { alt: 'CalgaryWatch', cls: 'cw-lock', style: 'margin:0 auto;max-width:100%;', altStyle: `${lockAlt(34, INK.navy)};` })}</td>`
    + `${ear('right', options.ears?.right)}</tr></table></td></tr>`;
  const folio = `<tr><td class="cw-px" style="padding:18px 36px 0">${table({ bg: INK.tint, cls: 'cw-tint cw-stack', style: 'border-radius:10px;border:1px solid transparent' })}<tr>`
    + `<td align="left" valign="middle" style="padding:10px 8px 10px 10px">${chip(options.chip, 'editionRecord')}</td>`
    + `<td align="right" valign="middle" class="cw-mut" style="padding:10px 16px 10px 0;${font(600, 14, 20)};color:${INK.muted}">${esc(options.date)}${sep}`
    + `<span class="cw-ink" style="color:${INK.navy};font-weight:800">${esc(options.edition)}</span>${options.issue ? `${sep}${esc(options.issue)}` : ''}</td>`
    + `</tr></table></td></tr>`;
  const tabs = options.register === 'both' && options.tabs?.length ? sectionTabs(options.tabs) : '';
  return groundRow(INK.paperRecord, plate + folio + tabs);
}

/** Blend index: word and shape carry the meaning (navy rectangle, yellow pill, tint rectangle). */
function sectionTabs(tabs: Tab[]): string {
  const cell = (tab: Tab) => {
    const s = tab.shape === 'record' ? { bg: INK.navy, fg: INK.paperRecord, r: '10px', cls: 'cw-tab-rec' }
      : tab.shape === 'weekend' ? { bg: INK.yellow, fg: INK.navy, r: '999px', cls: 'cw-keep' }
        : { bg: INK.tint, fg: INK.navy, r: '10px', cls: 'cw-tint cw-navy' };
    return `<td valign="top" width="${Math.floor(100 / tabs.length)}%"><a href="${href(tab.href)}" class="cw-tab ${s.cls}" style="display:block;background:${s.bg};color:${s.fg};${font(800, 15, 18)};padding:13px 8px;text-align:center;border-radius:${s.r};border:1px solid transparent;text-decoration:none">${esc(tab.label)}</a></td>`;
  };
  return `<tr><td class="cw-px" style="padding:16px 36px 0"><div class="cw-mut" style="${font(600, 13, 18)};color:${INK.muted};padding:0 0 8px 2px">Inside, in this order</div>`
    + `${table({ cls: 'cw-tabs' })}<tr>${tabs.map(cell).join('<td class="cw-tabgap" width="8" style="width:8px;font-size:0">&nbsp;</td>')}</tr></table></td></tr>`;
}

// ---------------------------------------------------------------------------
// S2 Cover
// ---------------------------------------------------------------------------

/** The cover image, fluid, on a navy cell so images-off shows a deliberate panel. */
export function coverImage(key: CoverKey, options: { width?: number; radius?: string } = {}): string {
  const c = COVERS[key];
  const w = options.width ?? 528;
  const h = Math.round((w * c.height) / c.width);
  const radius = options.radius ?? '12px';
  return `<td bgcolor="${INK.navy}" class="cw-cover" style="background:${INK.navy};border-radius:${radius};line-height:0;font-size:0">`
    + img({ cid: coverCid(key), width: w, height: h, alt: c.alt, style: `width:100%;max-width:${w}px;border-radius:${radius};background:${INK.navy}`, altStyle: `${font(600, 15, 22)};color:${INK.paper};text-align:center` })
    + `</td>`;
}

export type CoverOptions =
  | {
    /** Record / blend: the cover inset on paper, with a one-line caption. */
    register: 'safety' | 'both';
    cover: CoverKey;
    /** Bold lead + rest, e.g. { lead: 'Sunset tonight 4:53 pm.', rest: '8 h 17 min of daylight...' }. Facts only. */
    caption?: { lead: string; rest?: string };
    /** Desktop-only credit. Default "Cover: CalgaryWatch". Pass "" to drop. */
    credit?: string;
  }
  | {
    /** Weekend: live headline on the night block, cover under it. Carries the email's h1. */
    register: 'events';
    cover: CoverKey;
    headline: string;
    /** Word(s) set in yellow (the place, or the count of picks). */
    highlight?: string;
    deck?: string;
  };

/** S2. One image moment per email. */
export function cover(options: CoverOptions): string {
  if (options.register === 'events') {
    const hl = highlight(options.headline, options.highlight, `color:${INK.yellow}`);
    const inner = `<tr><td bgcolor="${INK.night}" style="background:${INK.night};padding:0">${table()}`
      + `<tr><td bgcolor="${INK.night}" class="cw-px" style="background:${INK.night};padding:44px 36px 0">`
      + `<h1 class="cw-xl-wk" style="margin:0;${font(800, 54, 54, D)};letter-spacing:-2px;color:#FFFFFF">${t(hl)}</h1>`
      + (options.deck ? `<p class="cw-deck" style="margin:16px 0 0;${font(400, 18, 28)};color:${INK.onNavy}">${esc(options.deck)}</p>` : '')
      + `</td></tr><tr><td bgcolor="${INK.night}" class="cw-px" style="background:${INK.night};padding:28px 36px 40px;line-height:0;font-size:0">`
      + `${table()}<tr>${coverImage(options.cover)}</tr></table></td></tr></table></td></tr>`;
    return groundRow(INK.paperWeekend, inner);
  }
  const credit = options.credit ?? 'Cover: CalgaryWatch';
  const caption = options.caption
    ? `<tr><td style="padding:12px 2px 0">${table()}<tr><td valign="top" class="cw-mut" style="${font(400, 14, 21)};color:${INK.muted}">`
      + `<strong class="cw-ink" style="color:${INK.ink};font-weight:800">${esc(options.caption.lead)}</strong>${options.caption.rest ? ` ${esc(options.caption.rest)}` : ''}</td>`
      + (credit ? `<td align="right" valign="top" class="cw-hide-m cw-mut" style="padding-left:16px;${font(400, 13, 21)};color:${INK.muted};white-space:nowrap">${esc(credit)}</td>` : '')
      + `</tr></table></td></tr>`
    : '';
  const inner = `<tr><td class="cw-px" style="padding:22px 36px 0">${table()}<tr>${coverImage(options.cover)}</tr>${caption}</table></td></tr>`;
  return groundRow(INK.paperRecord, inner);
}

/**
 * The blend's fold: a full-width night block where the paper turns from the
 * record to the weekend section. `id` is the anchor the "Out and about" tab
 * links to. Everything after it should use the weekend ground (`half: 'back'`).
 */
export function fold(options: { title?: string; deck?: string; chipLabel?: string; id?: string } = {}): string {
  const inner = `<tr><td bgcolor="${INK.night}" style="background:${INK.night};padding:0">${table()}`
    + `<tr><td bgcolor="${INK.night}" class="cw-px" style="background:${INK.night};padding:44px 36px 0">`
    + `${table({ width: 'auto', style: 'margin:0 0 16px 0' })}<tr><td bgcolor="${INK.yellow}" class="cw-chip cw-keep" style="background:${INK.yellow};border-radius:999px;padding:7px 13px;${font(800, 13, 16)};color:${INK.navy};border:1px solid transparent">${esc(options.chipLabel ?? 'The weekend section')}</td></tr></table>`
    + `<h2 class="cw-l" style="margin:0;${font(800, 40, 42, D)};letter-spacing:-1.3px;color:#FFFFFF">${esc(options.title ?? 'Out and about')}</h2>`
    + (options.deck ? `<p class="cw-deck" style="margin:16px 0 0;${font(400, 18, 28)};color:${INK.onNavy}">${esc(options.deck)}</p>` : '')
    + `</td></tr><tr><td bgcolor="${INK.night}" style="background:${INK.night};height:36px;line-height:36px;font-size:0">&nbsp;</td></tr></table></td></tr>`;
  return groundRow(INK.paperWeekend, inner, { id: options.id ?? 'out-and-about' });
}

/**
 * The typographic front page (record city edition, and the fallback when no
 * cover fits): the condensed XL headline carries the h1 with live facts below.
 */
export function frontPage(options: { headline: string; highlight?: string; facts: { figure: string; label: string }[] }): string {
  const hl = highlight(options.headline, options.highlight, highlightStyle('safety'));
  const facts = options.facts.length ? `<tr><td class="cw-px" style="padding:20px 36px 0">${statTiles('safety', options.facts.map((f, i) => ({ ...f, tone: (['navy', 'card', 'tint'] as const)[i % 3] })))}</td></tr>` : '';
  return groundRow(INK.paperRecord, `<tr><td class="cw-px" style="padding:30px 36px 0"><h1 class="cw-ink cw-xl" style="margin:0;${font(800, 72, 68, DC)};letter-spacing:-1.2px;color:${INK.ink}">${t(hl)}</h1></td></tr>${facts}`);
}

// ---------------------------------------------------------------------------
// S3 Headline + lead
// ---------------------------------------------------------------------------

export function highlightStyle(register: Register): string {
  const r = register === 'events' ? 8 : 3;
  return `background:${INK.yellow};color:${INK.navy};padding:0 6px;border-radius:${r}px;-webkit-box-decoration-break:clone;box-decoration-break:clone`;
}

export interface HeadlineOptions {
  register: Register;
  /** "Good morning, Vicky." (record) / "Hi Vicky." (weekend). Omit for none. */
  salutation?: string;
  /** The one sentence. Omit when the cover already carries the h1 (weekend night cover). */
  text?: string;
  /** The one fact in the highlighter; it must appear verbatim in `text`. */
  highlight?: string;
  deck?: string;
  /** Byline: line1 bold, line2 muted ("2 min read · From Calgary Police, 511 Alberta..."). */
  byline?: { line1: string; line2?: string };
  /** Which ground the row sits on in the blend. */
  half?: 'front' | 'back';
}

/**
 * S3. One sentence a reader could repeat to a neighbour, as the email's one
 * h1. Record and blend set it in condensed Bricolage; weekend in the regular
 * width, bigger and looser. The switch is the signal.
 */
export function headline(options: HeadlineOptions): string {
  const reg = options.register;
  const weekend = reg === 'events' || (reg === 'both' && options.half === 'back');
  const ground = groundFor(reg, options.half);
  const sal = options.salutation
    ? `<p class="cw-ink" style="margin:0;${font(800, 16, 22)};color:${INK.ink}">${esc(options.salutation)}</p>` : '';
  let h1 = '';
  if (options.text) {
    const hl = highlight(options.text, options.highlight, highlightStyle(reg));
    const top = options.salutation ? 12 : 0;
    h1 = weekend
      ? `<h1 class="cw-navy cw-xl-wk" style="margin:${top}px 0 0;${font(800, 54, 54, D)};letter-spacing:-2px;color:${INK.navy}">${t(hl)}</h1>`
      : reg === 'notice'
        ? `<h1 class="cw-navy cw-m" style="margin:${top}px 0 0;${font(800, 23, 27, D)};letter-spacing:-0.5px;color:${INK.navy}">${t(hl)}</h1>`
        : `<h1 class="cw-ink cw-xl" style="margin:${top}px 0 0;${font(800, 72, 68, DC)};letter-spacing:-1.2px;color:${INK.ink};mso-line-height-rule:exactly">${t(hl)}</h1>`;
  }
  const deck = options.deck
    ? `<p class="cw-body cw-deck" style="margin:16px 0 0;${font(400, 18, 28)};color:${INK.body};max-width:34em">${esc(options.deck)}</p>` : '';
  let by = '';
  if (options.byline) {
    const key: MarkKey = reg === 'events' ? 'byline-weekend' : reg === 'both' ? 'byline-blend' : 'byline-record';
    const w = key === 'byline-blend' ? 98 : 56;
    by = `<tr><td class="cw-px" style="padding:22px 36px 0">${table({ width: 'auto' })}<tr>`
      + `<td valign="middle" width="${w}" style="padding:0 14px 0 0">${twin(key, w)}</td>`
      + `<td valign="middle"><p class="cw-ink" style="margin:0;${font(800, 15, 20)};color:${INK.ink}">${esc(options.byline.line1)}</p>`
      + (options.byline.line2 ? `<p class="cw-mut" style="margin:3px 0 0;${font(600, 13, 18)};color:${INK.muted}">${esc(options.byline.line2)}</p>` : '')
      + `</td></tr></table></td></tr>`;
  }
  return groundRow(ground, `<tr><td class="cw-px" style="padding:34px 36px 0">${sal}${h1}${deck}</td></tr>${by}`);
}

// ---------------------------------------------------------------------------
// Sections (fragments go inside)
// ---------------------------------------------------------------------------

/** A padded row on the register's ground, holding fragments. */
export function sectionRow(options: { register: Register; inner: string; half?: 'front' | 'back'; top?: number; bottom?: number; id?: string }): string {
  const ground = groundFor(options.register, options.half);
  const anchor = options.id ? `<a id="${esc(options.id)}" name="${esc(options.id)}"></a>` : '';
  return groundRow(ground, `<tr><td class="cw-px" style="padding:${options.top ?? 32}px 36px ${options.bottom ?? 0}px">${anchor}${options.inner}</td></tr>`);
}

/**
 * A section head: Display L (condensed in the record, regular in the weekend)
 * and an optional muted meta line. A real h2, sentence case.
 */
export function sectionHead(options: { register: Register; title: string; meta?: Text; half?: 'front' | 'back'; level?: 2 | 3 }): string {
  const weekend = options.register === 'events' || (options.register === 'both' && options.half === 'back');
  const tag = `h${options.level ?? 2}`;
  const h = weekend
    ? `<${tag} class="cw-navy" style="margin:0;${font(800, 32, 35, D)};letter-spacing:-1px;color:${INK.navy}">${esc(options.title)}</${tag}>`
    : `<${tag} class="cw-ink cw-l" style="margin:0;${font(800, 40, 40, DC)};letter-spacing:-0.4px;color:${INK.ink}">${esc(options.title)}</${tag}>`;
  const meta = options.meta ? `<div class="cw-mut" style="${font(600, 14, 20)};color:${INK.muted};padding-top:6px">${t(options.meta)}</div>` : '';
  return h + meta;
}

// ---------------------------------------------------------------------------
// S4 The week at a glance
// ---------------------------------------------------------------------------

export interface StatTile {
  /** The number, printed. "5", "+3", "240". */
  figure: string;
  /** Small unit after the figure ("m", "km"). */
  unit?: string;
  label: string;
  tone: 'navy' | 'card' | 'tint';
}

/**
 * Up to three true tiles (record: navy / white / tint; no yellow tile in the
 * record). Stacks only at 200% zoom.
 */
export function statTiles(register: Register, tiles: StatTile[]): string {
  const weekend = register === 'events';
  const r = tokensFor(register).radiusTile;
  const fam = weekend ? D : DC;
  const cells = tiles.slice(0, 3).map((tile) => {
    const navy = tile.tone === 'navy';
    const bg = navy ? INK.navy : tile.tone === 'card' ? '#FFFFFF' : INK.tint;
    const cls = navy ? '' : tile.tone === 'card' ? 'cw-card' : 'cw-tint';
    const fig = navy ? '#FFFFFF' : INK.navy;
    const lab = navy ? INK.onNavy : INK.body;
    const unit = tile.unit ? `<span style="${font(800, 20, 20, D)};letter-spacing:-0.3px"> ${esc(tile.unit)}</span>` : '';
    return `<td valign="top" width="32%" bgcolor="${bg}" class="cw-tile ${cls}" style="width:32%;background:${bg};border-radius:${r}px;padding:16px 14px 15px;border:1px solid transparent">`
      + `<div class="${navy ? '' : 'cw-navy '}cw-stat" style="${font(800, 44, 44, fam)};letter-spacing:-0.8px;color:${fig};white-space:nowrap">${esc(tile.figure)}${unit}</div>`
      + `<div class="${navy ? '' : 'cw-body'}" style="${font(600, 13, 17)};color:${lab};padding-top:6px">${esc(tile.label)}</div></td>`;
  });
  return `${table({ cls: 'cw-stack-z' })}<tr>${cells.join('<td class="cw-gap" width="2%" style="width:2%;font-size:0;line-height:0">&nbsp;</td>')}</tr></table>`;
}

/** Weekend facts are chips, not tiles. "You're going" keeps yellow. */
export function factChips(facts: { label: string; going?: boolean }[]): string {
  return `<div style="font-size:0;line-height:0">${facts.map((f) => chip(f.label, f.going ? 'going' : 'white').replace('padding:8px 13px', 'padding:7px 12px;margin:0 6px 6px 0')).join('')}</div>`;
}

export const CONDITION_WORDS = ['Calm', 'Quiet', 'Steady', 'Busier', 'Busy'] as const;
export type ConditionWord = typeof CONDITION_WORDS[number];

export interface ConditionsOptions {
  /** "Conditions near home · past 7 days, not a forecast" */
  label: string;
  word: ConditionWord;
  /** Generated sentence, e.g. "Quiet until Friday, then something every day." */
  sentence: string;
  /** Seven days, oldest first. `level` 0-3 picks the heat step; the count is always printed. */
  days: { label: string; count: number; level: 0 | 1 | 2 | 3 }[];
}

/** The record's signature data moment: condition word, scale, and seven numbered day tiles. */
export function conditionsCard(options: ConditionsOptions): string {
  const step = CONDITION_WORDS.indexOf(options.word);
  const ladder = CONDITION_WORDS.map((w, i) => i === step
    ? `<span class="cw-chip cw-chip-rec" style="display:inline-block;background:${INK.navy};color:#FFFFFF;${font(800, 13, 16)};padding:6px 10px;border-radius:999px;border:1px solid transparent">${w}</span>`
    : `<span class="cw-mut" style="display:inline-block;color:${INK.muted};${font(600, 13, 16)};padding:6px 10px;border:1px solid transparent">${w}</span>`).join('');
  const days = options.days.map((d) => {
    const h = HEAT[d.level];
    const active = d.level > 0;
    return `<td align="center" valign="top" width="13%" style="width:13%">`
      + `<div class="${active ? 'cw-ink' : 'cw-mut'}" style="${font(active ? 800 : 600, 13, 16)};color:${active ? INK.ink : INK.muted};padding-bottom:6px">${esc(d.label)}</div>`
      + `<div class="cw-tile cw-heat${d.level}" style="background:${h.bg};color:${h.fg};border-radius:10px;padding:10px 0 9px;border:1px solid transparent;${font(800, 24, 26, DC)};text-align:center">${esc(String(d.count))}</div></td>`;
  }).join('<td width="1.5%" style="width:1.5%;font-size:0;line-height:0">&nbsp;</td>');
  return `${table({ bg: '#FFFFFF', cls: 'cw-card', style: 'border-radius:14px;border:1px solid transparent' })}<tr><td style="padding:22px 20px 20px">`
    + `<div class="cw-mut" style="${font(600, 13, 18)};color:${INK.muted}">${esc(options.label)}</div>`
    // Fluid hybrid (QA round 2): two inline blocks that sit side by side in
    // the 488 px card and stack on a phone with no media query at all, so a
    // client that strips <style> no longer renders the sheet 533 px wide.
    // Outlook (no inline-block) gets the same two cells from a ghost table.
    + `<div style="font-size:0;line-height:0;padding-top:8px">`
    + `<!--[if mso]><table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%"><tr><td valign="bottom" width="48%"><![endif]-->`
    + `<div class="cw-wcol" style="display:inline-block;vertical-align:bottom;width:100%;max-width:230px"><div class="cw-ink cw-word" style="${font(800, 88, 80, DC)};letter-spacing:-0.8px;color:${INK.ink}">${esc(options.word)}</div></div>`
    + `<!--[if mso]></td><td valign="bottom" width="52%"><![endif]-->`
    + `<div class="cw-wsent" style="display:inline-block;vertical-align:bottom;width:100%;max-width:250px;box-sizing:border-box;padding:0 0 4px 18px"><div class="cw-navy" style="${font(800, 21, 26, D)};letter-spacing:-0.4px;color:${INK.navy}">${esc(options.sentence)}</div></div>`
    + `<!--[if mso]></td></tr></table><![endif]-->`
    + `</div>`
    + spacer(14)
    + `<div role="img" aria-label="Condition scale: ${esc(options.word)}, step ${step + 1} of 5, from Calm to Busy" style="font-size:0;line-height:0;margin-left:-10px">${ladder}</div>`
    + spacer(20)
    + `${table()}<tr>${days}</tr></table></td></tr></table>`;
}

export interface PlannerDay {
  /** "Fri" */
  day: string;
  /** "Jan 8" */
  date: string;
  /** "4:45 pm" from sunTimes(); omit when unknown. */
  sunset?: string;
  /** Optional horizon plate for the day. */
  horizon?: 'horizon-fri' | 'horizon-sat' | 'horizon-sun';
  entries: { time: string; title: string; note?: string; going?: boolean }[];
  /** One honest line at the bottom ("A night out"). */
  footnote?: string;
}

/** Weekend S4: Fri / Sat / Sun columns with picks per day, "You're going" and sunset. */
export function weekendPlanner(days: PlannerDay[]): string {
  const col = (d: PlannerDay) => {
    const entries = d.entries.map((e) => e.going
      ? `<tr><td class="cw-pl-gw" style="padding:4px 6px">${table({ bg: INK.yellow, cls: 'cw-keep cw-tile', style: 'border-radius:10px;border:1px solid transparent' })}<tr><td class="cw-pl-go" style="padding:9px 9px 10px">`
        + `<div style="${font(800, 13, 16)};color:${INK.navy};padding-bottom:4px">You’re going</div>`
        + `<div style="${font(800, 16, 19, D)};color:${INK.navy}">${esc(e.time)}</div>`
        + `<div class="cw-pl-t" style="${font(700, 14, 18)};color:${INK.navy};padding-top:2px">${esc(e.title)}</div></td></tr></table></td></tr>`
      : `<tr><td class="cw-pl-e" style="padding:10px 12px">`
        + `<div class="cw-navy" style="${font(800, 16, 19, D)};color:${INK.navy}">${esc(e.time)}</div>`
        + `<div class="cw-navy cw-pl-t" style="${font(700, 14, 18)};color:${INK.navy};padding-top:2px">${esc(e.title)}</div>`
        + (e.note ? `<div class="cw-mut" style="${font(600, 13, 17)};color:${INK.muted};padding-top:2px">${esc(e.note)}</div>` : '')
        + `</td></tr>`).join('');
    const horizon = d.horizon
      ? `<tr><td bgcolor="${INK.yellow}" style="background:${INK.yellow};font-size:0;line-height:0">${markImg(d.horizon, 180, { style: 'width:100%;max-width:180px' })}</td></tr>` : '';
    const sunset = d.sunset
      ? `<tr><td bgcolor="${INK.night}" style="background:${INK.night};padding:8px 12px 9px"><div style="${font(600, 13, 16)};color:${INK.onNavy}">Sunset</div><div style="${font(800, 18, 21, D)};color:#FFFFFF">${esc(d.sunset)}</div></td></tr>` : '';
    const foot = d.footnote
      ? `<tr><td class="cw-mut" style="padding:4px 12px 12px;${font(700, 13, 17)};color:${INK.muted}">${esc(d.footnote)}</td></tr>` : '<tr><td style="height:8px;font-size:0;line-height:0">&nbsp;</td></tr>';
    return `<td valign="top" width="32%" bgcolor="#FFFFFF" class="cw-card cw-tile" style="width:32%;background:#FFFFFF;border-radius:16px;border:1px solid transparent">${table()}`
      + `<tr><td bgcolor="${INK.yellow}" class="cw-keep" style="background:${INK.yellow};border-radius:15px 15px 0 0;padding:14px 12px 10px">`
      + `<div role="heading" aria-level="3" style="${font(800, 30, 30, D)};letter-spacing:-1px;color:${INK.navy}">${esc(d.day)}</div>`
      + `<div style="${font(600, 13, 17)};color:#3B3410;padding-top:3px">${esc(d.date)}</div></td></tr>${horizon}${sunset}${entries}${foot}</table></td>`;
  };
  return `${table({ cls: 'cw-stack-z' })}<tr>${days.slice(0, 3).map(col).join('<td class="cw-gap" width="2%" style="width:2%;font-size:0;line-height:0">&nbsp;</td>')}</tr></table>`;
}

// ---------------------------------------------------------------------------
// S5 Report list + closest
// ---------------------------------------------------------------------------

/**
 * The one red element in the record: a round stamp with text inside. Home
 * scope gives metres; for 311/open-data centroid rows pass `community` and the
 * stamp says "In Beltline", never a distance.
 */
export function distanceStamp(options: { metres?: number; community?: string }): string {
  const top = options.metres != null ? 'Closest' : 'In';
  const mid = options.metres != null ? t(distanceHtml(options.metres)) : esc(options.community ?? 'your community');
  const bottom = options.metres != null ? 'from home' : 'this week';
  return `<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="120" height="120" class="cw-stamp" style="width:120px;height:120px;background:#FFFFFF;border:3px solid ${INK.red};border-radius:50%"><tr><td align="center" valign="middle" style="padding:3px">`
    + `<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" height="100%" style="border:1.5px solid ${INK.red};border-radius:50%"><tr><td align="center" valign="middle" style="padding:4px 2px">`
    + `<div style="${font(800, 13, 14)};color:${INK.red}">${top}</div>`
    + `<div style="${font(800, 28, 28, DC)};letter-spacing:-0.4px;color:${INK.red};padding:2px 0">${mid}</div>`
    + `<div style="${font(800, 13, 14)};color:${INK.red}">${bottom}</div></td></tr></table></td></tr></table>`;
}

export interface ClosestOptions {
  category: CategoryKey;
  categoryLabel?: string;
  title: string;
  href: string;
  body?: string;
  /** Home scope only. */
  metres?: number;
  /** Community scope / centroid rows: shown in the stamp instead of metres. */
  community?: string;
  /** "About a 3-minute walk." Only when computed from metres. */
  walk?: string;
  /** "Calgary Police Service release · came in Fri, Jan 8" */
  source: string;
}

/** The closest report as a feature card, with the stamp. */
export function closestCard(options: ClosestOptions): string {
  const stamp = options.metres != null || options.community
    ? `<td align="right" valign="top" width="124" class="cw-stamp-cell" style="width:124px;padding-left:10px">${distanceStamp({ metres: options.metres, community: options.community })}</td>` : '';
  return `${table({ bg: '#FFFFFF', cls: 'cw-card', style: 'border-radius:14px;border:1px solid transparent' })}<tr><td style="padding:22px 22px 20px">`
    + `${table()}<tr><td valign="top"><div style="font-size:0">${categoryChip(options.category, options.categoryLabel)}</div>`
    + `<h3 class="cw-navy" style="margin:12px 0 0;${font(800, 24, 28, D)};letter-spacing:-0.5px;color:${INK.navy}"><a href="${href(options.href)}" class="cw-navy" style="color:${INK.navy};text-decoration:none">${esc(options.title)}</a></h3></td>${stamp}</tr></table>`
    + (options.body ? `<p class="cw-body" style="margin:14px 0 0;${font(400, 16, 25)};color:${INK.body}">${esc(options.body)}</p>` : '')
    + (options.walk ? `<div class="cw-navy" style="${font(800, 17, 22, D)};color:${INK.navy};padding-top:12px">${esc(options.walk)}</div>` : '')
    + `<div class="cw-mut" style="${font(600, 13, 20)};color:${INK.muted};padding-top:16px">${esc(options.source)} · ${textLink('See it on the map', options.href)}</div>`
    + `</td></tr></table>`;
}

export interface ReportRowOptions {
  category: CategoryKey;
  categoryLabel?: string;
  title: string;
  href: string;
  /** "You and 3 neighbours · came in Sat night" */
  meta: string;
  /** Home scope: metres. Otherwise pass `community`. Never both. */
  metres?: number;
  community?: string;
}

/**
 * One blotter row. The whole title is one link whose accessible name starts
 * with the visible title (WCAG 2.5.3); the row is at least 44px tall.
 */
export function reportRow(options: ReportRowOptions): string {
  const where = options.metres != null ? distanceHtml(options.metres) : options.community ? raw(esc(options.community)) : undefined;
  const spoken = options.metres != null ? `. ${distanceWords(options.metres)}` : options.community ? `. ${options.community}` : '';
  const c = categoryTokens(options.category);
  const label = options.categoryLabel ?? c.label;
  return `${table()}<tr>`
    + `<td valign="top" width="72" class="cw-rr-tile" style="width:72px;padding:18px 0 12px">${table({ width: 'auto', bg: c.bg, cls: 'cw-tile', style: 'border-radius:10px;border:1px solid transparent' })}<tr><td align="center" valign="middle" height="44" class="cw-rr-word" style="height:44px;min-width:62px;padding:0 9px;${font(800, 13, 16)};color:${c.fg}">${esc(label)}</td></tr></table></td>`
    + `<td valign="top" class="cw-rr-main" style="padding:18px 0 12px 14px"><a href="${href(options.href)}" aria-label="${esc(`${options.title}. ${label}${spoken}. See it on the map`)}" class="cw-navy cw-rr-title" style="display:block;${font(800, 18, 23, D)};letter-spacing:-0.2px;color:${INK.navy};text-decoration:none">${esc(options.title)}</a>`
    + `<div class="cw-mut" style="${font(600, 13, 19)};color:${INK.muted};padding-top:4px">${esc(options.meta)}</div></td>`
    + (where ? `<td valign="top" align="right" class="cw-navy cw-rr-where" style="padding:18px 0 12px 10px;${font(800, 16, 20, D)};color:${INK.navy};white-space:nowrap">${t(where)}</td>` : '')
    + `</tr></table>`;
}

/** Report rows in one white card. */
export function reportList(rows: ReportRowOptions[], options: { intro?: string } = {}): string {
  const intro = options.intro ? `<div class="cw-mut" style="padding:16px 0 0;${font(600, 13, 18)};color:${INK.muted}">${esc(options.intro)}</div>` : '';
  return `${table({ bg: '#FFFFFF', cls: 'cw-card', style: 'border-radius:14px;border:1px solid transparent' })}<tr><td style="padding:0 22px 6px">${intro}${rows.map(reportRow).join('')}</td></tr></table>`;
}

// ---------------------------------------------------------------------------
// S6 Events: tickets + pick hero
// ---------------------------------------------------------------------------

export interface PhotoOptions {
  /** cid of a listing photo the sender attaches (pass the InlineImage to paperImages' extra). */
  cid: string;
  width: number;
  height: number;
  /** Event name + venue. */
  alt: string;
}

export interface TicketHeroOptions {
  title: string;
  /** "Jack Singer Concert Hall" */
  venue: string;
  metres?: number;
  photo?: PhotoOptions;
  /** Show the CW pick stamp. */
  stamp?: boolean;
  body?: string;
  /** Reason chips ("Because you like live music"), and "Checked with organizer" when verified. */
  reasons?: string[];
  verified?: boolean;
  /** "14 readers are going · Tickets through Werklund Centre" (counts only when >= 3). */
  social?: string;
  /** "Photo: courtesy of ..." */
  credit?: string;
  /** Stub: "Saturday", "January 9, 7:30 pm", "Doors 6:45 pm · All ages". `weather` is trusted HTML from weatherRender (the pick pill), printed under the when line. */
  stub: { day: string; when: string; extra?: string; weather?: string };
  rsvpHref: string;
  /** Under the button. */
  note?: string;
}

/** "Our pick of the week": photo, stamp, body, chips, notched yellow stub with "I'm going". */
export function ticketHero(options: TicketHeroOptions): string {
  const photo = options.photo
    ? `<tr><td bgcolor="${INK.slip}" style="background:${INK.slip};border-radius:24px 24px 0 0;font-size:0;line-height:0">`
      + img({ cid: options.photo.cid, width: options.photo.width, height: options.photo.height, alt: options.photo.alt, style: `width:100%;max-width:${options.photo.width}px;border-radius:24px 24px 0 0`, altStyle: `${font(600, 15, 22)};color:${INK.paper}` })
      + `</td></tr>` : '';
  const stamp = options.stamp
    ? `<td align="right" valign="top" width="86" class="cw-hero-stamp" style="width:86px;padding-left:10px">${markImg('stamp-cw-pick', 76, { alt: 'CW pick', cls: 'cw-hero-stampimg' })}</td>` : '';
  const chips = [...(options.reasons ?? []).map((r) => chip(r, 'interest')), ...(options.verified ? [chip('Checked with organizer', 'ok')] : [])]
    .map((c) => c.replace('padding:8px 13px', 'padding:6px 12px;margin:0 6px 6px 0')).join('');
  const radiusTop = options.photo ? '0' : '24px 24px 0 0';
  const notchCell = (r: string, bg: string) => `<td bgcolor="${bg}" style="background:${bg};width:16px;height:16px;padding:0;font-size:0;line-height:0"><div class="cw-notch" style="width:16px;height:16px;background:${INK.paperWeekend};border-radius:${r};font-size:0;line-height:0"></div></td>`;
  const notch = `<tr><td style="padding:0">${table({ attrs: 'aria-hidden="true"' })}<tr>`
    + `<td width="16" style="width:16px;padding:0">${table({ width: 'auto' })}<tr>${notchCell('0 16px 0 0', '#FFFFFF')}</tr><tr>${notchCell('0 0 16px 0', INK.yellow)}</tr></table></td>`
    + `<td style="padding:0">${table()}<tr><td bgcolor="#FFFFFF" class="cw-card" style="height:16px;background:#FFFFFF;font-size:0;line-height:0">&nbsp;</td></tr><tr><td bgcolor="${INK.yellow}" style="height:16px;background:${INK.yellow};font-size:0;line-height:0">&nbsp;</td></tr></table></td>`
    + `<td width="16" style="width:16px;padding:0">${table({ width: 'auto' })}<tr>${notchCell('16px 0 0 0', '#FFFFFF')}</tr><tr>${notchCell('0 0 0 16px', INK.yellow)}</tr></table></td>`
    + `</tr></table></td></tr>`;
  const stubBtn = `${table({ width: 'auto' })}<tr><td align="center" bgcolor="${INK.navy}" class="cw-btn" style="background:${INK.navy};border-radius:999px;border:1px solid transparent">`
    + `<a href="${href(options.rsvpHref)}" aria-label="${esc(`I’m going to ${options.title}, ${options.stub.day} ${options.stub.when}`)}" style="display:block;padding:15px 26px;${font(800, 17, 20)};color:#FFFFFF;border-radius:999px;text-decoration:none">I’m going</a></td></tr></table>`;
  return `${table({ cls: 'cw-tile', style: 'border-radius:24px;border-collapse:separate' })}${photo}`
    + `<tr><td bgcolor="#FFFFFF" class="cw-card" style="background:#FFFFFF;padding:24px 28px;border-radius:${radiusTop}">${table()}<tr><td valign="top">`
    + `<h3 class="cw-navy cw-hero-h" style="margin:0;${font(800, 34, 35, D)};letter-spacing:-1.2px;color:${INK.navy}">${esc(options.title)}</h3>`
    + `<p class="cw-mut" style="margin:8px 0 0;${font(600, 15, 22)};color:${INK.muted}">${esc(options.venue)}${options.metres != null ? ` · ${t(distanceHtml(options.metres))} from home` : ''}</p></td>${stamp}</tr></table>`
    + (options.body ? `<p class="cw-body" style="margin:10px 0 0;${font(400, 17, 26)};color:${INK.body}">${esc(options.body)}</p>` : '')
    + (chips ? `<div style="padding-top:16px;font-size:0;line-height:0">${chips}</div>` : '')
    + (options.social ? `<p class="cw-body" style="margin:12px 0 0;${font(400, 15, 23)};color:${INK.body}">${esc(options.social)}</p>` : '')
    + (options.credit ? `<p class="cw-mut" style="margin:10px 0 0;${font(600, 13, 18)};color:${INK.muted}">${esc(options.credit)}</p>` : '')
    + `</td></tr>${notch}`
    + `<tr><td bgcolor="${INK.yellow}" class="cw-keep" style="background:${INK.yellow};padding:8px 28px 0">${table({ cls: 'cw-stack' })}<tr><td valign="middle">`
    + `<p style="margin:0;${font(800, 14, 18)};color:${INK.navy}">Admit one</p>`
    + `<p style="margin:2px 0 0;${font(800, 34, 36, D)};letter-spacing:-1.2px;color:${INK.navy}">${esc(options.stub.day)}</p>`
    + `<p style="margin:2px 0 0;${font(800, 18, 24)};color:${INK.navy}">${esc(options.stub.when)}</p>`
    + (options.stub.extra ? `<p style="margin:4px 0 0;${font(600, 15, 22)};color:${INK.body}">${esc(options.stub.extra)}</p>` : '')
    + (options.stub.weather ?? '')
    + `</td><td align="right" valign="middle" style="padding-left:16px">${stubBtn}</td></tr></table>`
    + (options.note ? `<p style="margin:14px 0 0;${font(600, 14, 20)};color:${INK.navy}">${esc(options.note)}</p>` : '')
    + `</td></tr><tr><td align="center" bgcolor="${INK.yellow}" style="background:${INK.yellow};padding:10px 28px 22px;border-radius:0 0 24px 24px;font-size:0;line-height:0">${markImg('stub-skyline', 380, { style: 'width:100%;max-width:380px;margin:0 auto' })}</td></tr></table>`;
}

export interface TicketRowOptions {
  /** Stub lines: small top ("Sat"), big ("14" or "Free" or "8 pm"), small bottom ("7 am"). */
  stub: { top?: string; big: string; bottom?: string };
  /** navy (record / Monday single pick), tint (free), yellow (going). */
  tone: 'navy' | 'tint' | 'yellow';
  title: string;
  body?: string;
  /** "Nickle Galleries · 7.6 km" — pass raw(`Venue · ${distance(m).html}`) for spoken distances. */
  meta?: Text;
  /** The action link ("I'm going" or "Add Thursdays"). */
  action?: { label: string; href: string; ariaLabel?: string };
  /** Trusted HTML from weatherRender (the pick line), printed under the meta line. */
  weather?: string;
  register?: Register;
}

/** A compact ticket: coloured stub on the left, the listing on the right. */
export function ticketRow(options: TicketRowOptions): string {
  const s = options.tone === 'navy' ? { bg: INK.navy, fg: INK.paperRecord, cls: '' }
    : options.tone === 'yellow' ? { bg: INK.yellow, fg: INK.navy, cls: 'cw-keep' }
      : { bg: INK.tint, fg: INK.navy, cls: 'cw-tint' };
  const pc = options.tone === 'tint' ? ' class="cw-navy"' : '';
  const r = options.register === 'events' ? 16 : 14;
  const bigFam = options.tone === 'navy' ? DC : D;
  const stub = `<td valign="top" width="76" bgcolor="${s.bg}" class="cw-stub ${s.cls}" style="width:76px;background:${s.bg};border-radius:${r - 1}px 0 0 ${r - 1}px;padding:18px 10px 18px 16px">`
    + (options.stub.top ? `<p${pc} style="margin:0;${font(800, 15, 18)};color:${s.fg}">${esc(options.stub.top)}</p>` : '')
    + `<p${pc} style="margin:2px 0 0;${font(800, options.stub.big.length > 3 ? 24 : 36, options.stub.big.length > 3 ? 27 : 36, bigFam)};letter-spacing:-0.6px;color:${s.fg}">${esc(options.stub.big)}</p>`
    + (options.stub.bottom ? `<p${pc} style="margin:4px 0 0;${font(800, 14, 18)};color:${s.fg}">${esc(options.stub.bottom)}</p>` : '')
    + `</td>`;
  const action = options.action
    ? `<div style="padding-top:12px"><a href="${href(options.action.href)}"${options.action.ariaLabel ? ` aria-label="${esc(options.action.ariaLabel)}"` : ''} class="cw-lnk cw-chip" style="display:inline-block;border:2px solid ${INK.blue};color:${INK.blue};${font(800, 15, 20)};padding:10px 18px;border-radius:999px;text-decoration:none">${esc(options.action.label)}</a></div>` : '';
  const info = `<td valign="top" style="padding:16px 18px">`
    + `<p class="cw-navy" style="margin:0;${font(800, 19, 24, D)};letter-spacing:-0.3px;color:${INK.navy}">${esc(options.title)}</p>`
    + (options.body ? `<p class="cw-body" style="margin:6px 0 0;${font(400, 16, 25)};color:${INK.body}">${esc(options.body)}</p>` : '')
    + (options.meta ? `<p class="cw-mut" style="margin:6px 0 0;${font(600, 14, 20)};color:${INK.muted}">${t(options.meta)}</p>` : '')
    + (options.weather ?? '')
    + `${action}</td>`;
  return `${table({ bg: '#FFFFFF', cls: 'cw-card', style: `border-radius:${r}px;border-collapse:separate;table-layout:fixed;border:1px solid transparent` })}<tr>${stub}${info}</tr></table>`;
}

// ---------------------------------------------------------------------------
// S8 Notices
// ---------------------------------------------------------------------------

export type NoticeStatus = 'action' | 'received' | 'approved' | 'reminder' | 'replay';
export const NOTICE_LABEL: Record<NoticeStatus, string> = {
  action: 'Action needed', received: 'Received', approved: 'Approved', reminder: 'Reminder', replay: 'Replay',
};

/** Key/value panel: a 2-column table that stacks below 360px. Values are plain text. */
export function keyValues(pairs: [string, Text][], options: { mono?: string[] } = {}): string {
  const rows = pairs.map(([k, v]) => `<tr><td valign="top" width="36%" class="cw-mut" style="padding:9px 12px 9px 0;${font(600, 13, 20)};color:${INK.muted}">${esc(k)}</td>`
    + `<td valign="top" class="cw-ink" style="padding:9px 0;${font(700, 15, 21, options.mono?.includes(k) ? FONT.mono : FONT.body)};color:${INK.ink}">${t(v)}</td></tr>`).join('');
  return `${table({ bg: INK.tint, cls: 'cw-tint', style: 'border-radius:10px;border:1px solid transparent' })}<tr><td style="padding:7px 18px">${table({ cls: 'cw-nrow' })}${rows}</table></td></tr></table>`;
}

export interface NoticeCardOptions {
  status: NoticeStatus;
  /** "Friday, January 1 · 9:36 am" */
  stamp?: string;
  /** Outcome sentence; the email's h1 (or an h2 inside a digest). */
  title: string;
  level?: 1 | 2;
  body?: string;
  cover?: CoverKey;
  pairs?: [string, Text][];
  /** Keys whose values are reference codes (set in Plex Mono, the one mono use). */
  monoKeys?: string[];
  cta?: { label: string; href: string; ariaLabel?: string };
  /** Muted small print lines (expiry, "didn't ask for this?"). */
  smallPrint?: Text[];
  /** Extra fragment between the panel and the CTA (step rows, session card). */
  extra?: string;
  /** In weekend emails the in-body notices take radius 24 and the yellow chip. */
  register?: Register;
  id?: string;
}

/** S8. One white notice card: status chip in words, outcome sentence, key/value panel, one CTA. */
export function noticeCard(options: NoticeCardOptions): string {
  const r = options.register === 'events' ? 24 : 14;
  const tag = `h${options.level ?? 1}`;
  const coverRow = options.cover ? `<tr>${coverImage(options.cover, { width: 526, radius: `${r - 1}px ${r - 1}px 0 0` })}</tr>` : '';
  const cta = options.cta ? `${spacer(22)}${button({ ...options.cta, tone: 'record', full: false })}` : '';
  const small = (options.smallPrint ?? []).map((line) => `<p class="cw-mut" style="margin:8px 0 0;${font(400, 14, 20)};color:${INK.muted}">${t(line)}</p>`).join('');
  return `${table({ bg: '#FFFFFF', cls: 'cw-card', style: `border-radius:${r}px;border:1px solid #FFFFFF`, attrs: `aria-label="Notice: ${esc(NOTICE_LABEL[options.status].toLowerCase())}"${options.id ? ` id="${esc(options.id)}"` : ''}` })}${coverRow}`
    + `<tr><td class="cw-cp" style="padding:28px">`
    + `<div>${chip(NOTICE_LABEL[options.status], options.status)}${options.stamp ? `<span class="cw-mut" style="${font(600, 13, 18)};color:${INK.muted};padding-left:10px;display:inline-block;vertical-align:middle">${esc(options.stamp)}</span>` : ''}</div>`
    + spacer(18)
    + `<${tag} class="cw-navy cw-m" style="margin:0;${font(800, 23, 27, D)};letter-spacing:-0.5px;color:${INK.navy}">${esc(options.title)}</${tag}>`
    + (options.body ? `<p class="cw-body" style="margin:10px 0 0;${font(400, 16, 25)};color:${INK.body}">${esc(options.body)}</p>` : '')
    + (options.pairs?.length ? `${spacer(20)}${keyValues(options.pairs, { mono: options.monoKeys })}` : '')
    + (options.extra ? `${spacer(20)}${options.extra}` : '')
    + cta + (small ? `<div style="padding-top:8px">${small}</div>` : '')
    + `</td></tr></table>`;
}

/** "Three things to do first": navy 44px tiles with a numeral, not eyebrows. */
export function stepRows(steps: { title: string; body?: string; href?: string; linkLabel?: string }[]): string {
  return steps.map((s, i) => `${table({ style: i ? 'margin-top:14px' : '' })}<tr>`
    + `<td valign="top" width="44" style="width:44px">${table({ width: '44', bg: INK.navy, cls: 'cw-tile', style: 'border-radius:10px;border:1px solid transparent' })}<tr><td align="center" valign="middle" height="44" style="height:44px;${font(800, 22, 22, D)};color:#FFFFFF">${i + 1}</td></tr></table></td>`
    + `<td valign="top" style="padding-left:14px"><p class="cw-navy" style="margin:0;${font(800, 18, 23, D)};color:${INK.navy}">${esc(s.title)}</p>`
    + (s.body ? `<p class="cw-body" style="margin:4px 0 0;${font(400, 16, 24)};color:${INK.body}">${esc(s.body)}</p>` : '')
    + (s.href ? `<p style="margin:0">${textLink(s.linkLabel ?? 'Open it', s.href, { block: true })}</p>` : '')
    + `</td></tr></table>`).join('');
}

// ---------------------------------------------------------------------------
// S9 Stop press
// ---------------------------------------------------------------------------

export interface StopPressOptions {
  /** "Fri 9:41 pm" (desktop only). */
  time?: string;
  /** "12 minutes ago · 400 m from home" — pass raw() with distance() for the metres. */
  ago: Text;
  /** Fact, place, time. The email's h1. */
  headline: string;
  /** What to do. "Call 911" is linked when present. */
  safety: string;
  emergency?: boolean;
}

/** S9. The red band: compact lockup, "Stop press" chip, condensed headline, the safety line. */
export function stopPressBand(options: StopPressOptions): string {
  const safety = esc(options.safety).replace('Call 911', '<a href="tel:911" style="color:#FFFFFF;text-decoration:underline">Call 911</a>');
  const siren = options.emergency ? `<td align="right" valign="top" width="72" style="width:72px;padding-left:12px">${markImg('stop-siren', 64, { alt: 'Emergency' })}</td>` : '';
  const inner = `<tr><td class="cw-px" style="padding:20px 20px 0">${table({ bg: INK.red, cls: 'cw-band', style: 'border-radius:14px' })}`
    + `<tr><td style="padding:24px 32px 0">${table()}<tr><td valign="middle" style="font-size:0;line-height:0">${table({ width: 'auto' })}<tr>`
    + `<td valign="middle" width="48" style="width:48px">${markImg('stop-emblem-white', 38, { style: 'width:38px' })}</td>`
    + `<td valign="middle" style="${font(800, 23, '1', D)};letter-spacing:-0.8px;color:#FFFFFF">CalgaryWatch</td></tr></table></td>`
    + (options.time ? `<td align="right" valign="middle" class="cw-hide-m" style="${font(600, 15, 20)};color:#FFFFFF">${esc(options.time)}</td>` : '')
    + `</tr></table></td></tr>`
    + `<tr><td style="padding:22px 32px 0">${table()}<tr><td valign="top"><span class="cw-chip" style="display:inline-block;background:#FFFFFF;color:${INK.redInk};${font(800, 14, '1')};padding:8px 13px;border-radius:999px;vertical-align:middle;border:1px solid transparent">Stop press</span>`
    + `<span style="display:inline-block;vertical-align:middle;padding:6px 0 6px 10px;${font(700, 16, 20)};color:#FFFFFF">${t(options.ago)}</span></td>${siren}</tr></table></td></tr>`
    + `<tr><td style="padding:16px 32px 0"><h1 class="cw-xl-stop" style="margin:0;${font(800, 48, 48, DC)};letter-spacing:-0.2px;color:#FFFFFF;mso-line-height-rule:exactly">${esc(options.headline)}</h1></td></tr>`
    + `<tr><td style="padding:16px 32px 6px"><p style="margin:0;${font(700, 19, 28)};color:#FFFFFF">${safety}</p></td></tr>`
    + `<tr><td style="padding:0;font-size:0;line-height:0;border-radius:0 0 14px 14px">${markImg('stop-band-skyline', 560, { style: 'width:100%;max-width:560px;border-radius:0 0 14px 14px' })}</td></tr>`
    + `</table></td></tr>`;
  return groundRow(INK.paperRecord, inner);
}

// ---------------------------------------------------------------------------
// S10 Sign-off, subscription card, footer
// ---------------------------------------------------------------------------

export interface SignoffOptions {
  register: Register;
  /** "See you next Monday." / "Have a good weekend." / "Questions? Just reply." */
  head: string;
  /** "Next edition Monday, January 18. Hit reply, a real person reads it." */
  body?: string;
  sig?: string;
}

/**
 * Register sign-offs: record and notice get the from-the-desk seal, weekend a
 * yellow slab with the paper plane, blend the plane, stop press the single
 * muted safety line ("These are reports, not police confirmations.").
 */
export function signoff(options: SignoffOptions): string {
  const sig = options.sig ?? 'The CalgaryWatch desk';
  const sigLine = (cls = 'cw-ink', color: string = INK.navy) => `<div class="${cls}" style="${font(800, 14, 20)};color:${color};padding-top:12px">${esc(sig)}<span class="cw-mut" style="font-weight:600;color:${INK.muted}">, Calgary</span></div>`;
  const body = options.body ? `<div class="cw-body" style="${font(400, 16, 25)};color:${INK.body};padding-top:8px">${esc(options.body)}</div>` : '';
  const reg = options.register;
  if (reg === 'stoppress') {
    return groundRow(INK.paperRecord, `<tr><td class="cw-px cw-mut" style="padding:28px 36px 0;${font(600, 14, 21)};color:${INK.muted}">${esc(options.head)}</td></tr>`);
  }
  if (reg === 'events') {
    const inner = `<tr><td class="cw-px" style="padding:28px 36px 0">${table({ bg: INK.yellow, cls: 'cw-slab', style: 'border-radius:24px' })}<tr><td class="cw-slabtd cw-slab" style="padding:28px 30px 30px;border-radius:24px">`
      + twin('plane-weekend', 120, { style: 'margin:-4px 0 6px -6px;' })
      + `<div role="heading" aria-level="2" class="cw-wkhead cw-slabhead" style="${font(800, 38, 40, D)};color:${INK.navy};letter-spacing:-1.4px">${esc(options.head)}</div>`
      + (options.body ? `<div class="cw-slabtxt" style="${font(400, 17, 26)};color:${INK.navy};padding-top:12px">${esc(options.body)}</div>` : '')
      + `<div class="cw-slabtxt" style="${font(800, 14, 20)};color:${INK.navy};padding-top:14px">${esc(sig)}<span style="font-weight:600">, Calgary</span></div>`
      + `</td></tr></table></td></tr>`;
    return groundRow(INK.paperWeekend, inner);
  }
  const plane = reg === 'both';
  const size = reg === 'notice' ? 88 : 104;
  const art = plane
    ? `<td width="120" valign="top" class="cw-sealcell" style="width:120px;padding-top:2px">${twin('plane-weekend', 120)}</td>`
    : `<td width="${size}" valign="top" class="cw-sealcell" style="width:${size}px">${twin('seal-desk', size, { cls: 'cw-seal' })}</td>`;
  const inner = `<tr><td class="cw-px" style="padding:40px 36px 0">${table({ cls: 'cw-so' })}<tr>${art}`
    + `<td valign="middle" style="padding-left:${plane ? 16 : 20}px"><div role="heading" aria-level="2" class="cw-ink cw-sohead" style="${font(800, 27, 31, D)};color:${plane ? INK.navy : INK.ink};letter-spacing:-0.7px">${esc(options.head)}</div>`
    + `${body}${sigLine()}</td></tr></table></td></tr>`;
  return groundRow(plane ? INK.paperWeekend : INK.paperRecord, inner);
}

export interface FooterLink {
  label: string;
  href: string;
  /** The one yellow link ("Change what you get", "Turn alerts off"). */
  yellow?: boolean;
  /** Must start with the label. */
  ariaLabel?: string;
}

/** A footer/slip link: underlined, 44px tall target. */
export function footerLink(link: FooterLink): string {
  if (link.ariaLabel && !link.ariaLabel.startsWith(link.label)) {
    throw new Error(`paper kit: aria-label "${link.ariaLabel}" must start with "${link.label}"`);
  }
  return `<a href="${href(link.href)}"${link.ariaLabel ? ` aria-label="${esc(link.ariaLabel)}"` : ''} style="display:inline-block;padding:11px 0;margin-right:18px;color:${link.yellow ? INK.yellow : INK.paper};${font(link.yellow ? 800 : 600, 14, 22)};text-decoration:underline">${esc(link.label)}</a>`;
}

/**
 * The standard footer links: Change what you get (yellow), Unsubscribe,
 * Privacy, Read the plain version, and Turn alerts off on alerts.
 */
export function footerLinks(options: {
  origin: string;
  /** The list this email belongs to (all-URL for the combined email). Omit for transactional mail. */
  unsubscribeUrl?: string;
  unsubscribeLabel?: string;
  /** Hosted text part ("Read the plain version"), when the route exists. */
  plainUrl?: string;
  /** Alerts: one-tap off, shown first and yellow. */
  alertsOffUrl?: string;
  /** Change what you get. Default `${origin}/plans`. */
  plansUrl?: string;
}): FooterLink[] {
  const o = options.origin.replace(/\/$/, '');
  const links: FooterLink[] = [];
  if (options.alertsOffUrl) links.push({ label: 'Turn alerts off', href: options.alertsOffUrl, yellow: true });
  links.push({ label: 'Change what you get', href: options.plansUrl ?? `${o}/plans`, yellow: !options.alertsOffUrl });
  if (options.unsubscribeUrl) links.push({ label: options.unsubscribeLabel ?? 'Unsubscribe', href: options.unsubscribeUrl });
  links.push({ label: 'Privacy', href: `${o}/privacy` });
  if (options.plainUrl) links.push({ label: 'Read the plain version', href: options.plainUrl });
  return links;
}

export interface SlipRow {
  /** "The Monday brief" */
  name: string;
  on: boolean;
  /** What the list covers for this reader ("Mondays · Beltline, within 3 km of home"). */
  desc: string;
  links: FooterLink[];
}

/** The subscription slip: every list with an On/Off word chip and one-tap links. */
export function subscriptionCard(options: { title?: string; since?: string; rows: SlipRow[] }): string {
  if (!options.rows.length) return '';
  const onOff = (on: boolean) => on
    ? `<span class="cw-chip" style="display:inline-block;vertical-align:2px;margin-left:8px;background:${INK.yellow};color:${INK.navy};${font(800, 13, 13)};padding:5px 10px;border-radius:999px;border:1px solid transparent">On</span>`
    : `<span class="cw-chip" style="display:inline-block;vertical-align:2px;margin-left:8px;border:1px solid ${INK.onNavyMuted};color:${INK.onNavy};${font(800, 13, 13)};padding:4px 9px;border-radius:999px">Off</span>`;
  const row = (r: SlipRow) => `<tr><td style="padding-top:8px">${table({ bg: INK.slip, cls: 'cw-slip cw-stack', style: 'border-radius:12px' })}<tr>`
    + `<td valign="middle" class="cw-slip-main" style="padding:14px 8px 14px 16px"><div style="${font(800, 16, 22)};color:${INK.paper}">${esc(r.name)}${onOff(r.on)}</div>`
    + `<div style="${font(400, 14, 21)};color:${INK.onNavy};padding-top:3px">${esc(r.desc)}</div></td>`
    + `<td valign="middle" align="right" class="cw-slip-act" style="padding:6px 0;white-space:nowrap;text-align:right">${r.links.map((l) => footerLink(l).replace('margin-right:18px', 'margin-right:16px')).join('')}</td>`
    + `</tr></table></td></tr>`;
  return `<tr><td style="padding-top:22px">${table({ cls: 'cw-stack' })}<tr>`
    + `<td valign="bottom" role="heading" aria-level="2" style="${font(800, 20, 24, D)};color:${INK.paper};letter-spacing:-0.4px">${esc(options.title ?? 'Your subscription')}</td>`
    + (options.since ? `<td valign="bottom" align="right" style="${font(600, 13, 20)};color:${INK.onNavyMuted};text-align:right">${esc(options.since)}</td>` : '')
    + `</tr></table>${table({ style: 'margin-top:4px' })}${options.rows.map(row).join('')}</table></td></tr>`;
}

/** Sender identity for CASL; structurally the same as render.ts DigestBranding. */
export interface Branding {
  mailingAddress: string;
  senderName: string;
  origin: string;
  supportEmail: string;
}

/**
 * Same rule as render.ts assertBrandingComplete (the test keeps them in step):
 * a missing or placeholder sender or address refuses to render. Kept local so
 * the kit has no runtime import of render.ts, which will import the kit.
 */
export function assertPaperBranding(branding: Branding): void {
  const missing: string[] = [];
  if (!branding.mailingAddress?.trim()) missing.push('DIGEST_MAILING_ADDRESS');
  if (!branding.senderName?.trim()) missing.push('DIGEST_SENDER_NAME');
  if (!branding.supportEmail?.trim()) missing.push('DIGEST_SUPPORT_EMAIL');
  if (missing.length > 0) {
    throw new Error(`Refusing to send: CASL requires sender identification and a physical mailing address in every commercial email. Missing: ${missing.join(', ')}.`);
  }
  if (/YOUR_|EXAMPLE|TODO|CHANGEME/i.test(branding.mailingAddress)) {
    throw new Error(`Refusing to send: DIGEST_MAILING_ADDRESS is still a placeholder (${JSON.stringify(branding.mailingAddress)}). CASL requires a real address.`);
  }
}

export interface FooterOptions {
  register: Register;
  branding: Branding;
  /** Why you get this: names the exact list and scope. Plain text. */
  why: Text;
  links: FooterLink[];
  /** Masked or real recipient for "Sent to ...". Omit to drop the line. */
  recipient?: string;
  slip?: { title?: string; since?: string; rows: SlipRow[] };
}

/**
 * S10 footer: the skyline standing on the navy block, live wordmark, the
 * subscription slip, why-you-get-this, links (every one underlined and live
 * text, so unsubscribe works with images off), then CASL sender, mailing
 * address and support email. Refuses to render without complete branding.
 */
export function footer(options: FooterOptions): string {
  assertPaperBranding(options.branding);
  const b = options.branding;
  const ground = groundFor(options.register, 'back');
  const r = options.register === 'events' ? 24 : 14;
  const inner = `<tr><td class="cw-paper" bgcolor="${ground}" style="padding:28px 0 0;font-size:0;line-height:0;background:${ground}">${twin('skyline-footer', 600, { fluid: true })}</td></tr>`
    + `<tr><td class="cw-foot" bgcolor="${INK.navy}" style="background:${INK.navy};padding:26px 36px 34px;border-radius:0 0 ${r}px ${r}px">${table()}`
    + `<tr><td><a href="${href(b.origin)}" style="text-decoration:none;display:inline-block;padding:8px 0;${font(800, 26, 30, D)};color:${INK.paper};letter-spacing:-0.8px">Calgary<span style="color:${INK.cyan}">Watch</span></a></td></tr>`
    + (options.slip ? subscriptionCard(options.slip) : '')
    + `<tr><td style="padding-top:22px;${font(400, 14, 22)};color:${INK.onNavy}">${t(options.why)}</td></tr>`
    + `<tr><td style="padding-top:6px">${options.links.map(footerLink).join('')}</td></tr>`
    + `<tr><td style="padding-top:12px;${font(400, 14, 22)};color:${INK.onNavyMuted}"><strong style="color:${INK.paper};font-weight:800">${esc(b.senderName)}</strong><br>`
    + `${esc(b.mailingAddress)}<br><a href="mailto:${esc(b.supportEmail)}" style="color:${INK.paper};text-decoration:underline">${esc(b.supportEmail)}</a>`
    + (options.recipient ? `<br>Sent to ${esc(options.recipient)}. Made in Calgary.` : '')
    + `</td></tr></table></td></tr>`;
  return groundRow(ground, inner);
}

/** Mask an address for display: "p•••@gmail.com". */
export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!domain) return '•••';
  return `${user.slice(0, 1)}•••@${domain}`;
}

// Re-exports so senders import components from one place.
// html.ts and assets.ts helpers are re-exported by index.ts.
