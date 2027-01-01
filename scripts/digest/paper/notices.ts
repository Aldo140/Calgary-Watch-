/**
 * Lifecycle notices (notice register): claim approved, vendor receipt, feature
 * lead (business copy + reader receipt), CW pick follow-up, ads webinar 1-4,
 * and the Firebase account-verify template. Approved mockups:
 * emailv4/emails/lifecycle/*.html; anatomy in emailv4/sections/S8/NOTES.md.
 *
 * Split in two on purpose:
 *
 *   - The copy lives in src/lib (claimApprovalEmail, vendorAccount,
 *     featureLeads, cwPicks, adsWebinar). Those modules are also bundled into
 *     the web app, so they may not import this kit (it reads cover files with
 *     node:fs). They describe each email as a `NoticeSpec`: plain data, only
 *     real fields, with `import type` from here (erased at build).
 *   - `renderNotice(spec, branding)` turns a spec into the paper HTML plus the
 *     cid attachments it references. Only the node senders call it.
 *
 * Everything is composed from the kit (chip, keyValues, button, coverImage,
 * twin, masthead, sectionRow, signoff, footer). The only new pieces are the
 * S8 fragments the kit does not have yet: the aside seal, the calendar ticket,
 * the "where it stands" track, the two pick answers, the listing preview and
 * the owner stats panel (each shows only what is passed; stats under 5 hide).
 */

import type { InlineImage } from '../send.js';
import { coverFor, paperImages, type CoverKey } from './assets.js';
import {
  button, chip, coverImage, footer, footerLinks, keyValues, masthead, sectionRow, signoff, stepRows,
  type Branding, type FooterLink, type NoticeStatus,
} from './components.js';
import { paperDocument, htmlBytes, GMAIL_CLIP_BYTES } from './document.js';
import { esc, font, href, raw, spacer, table, twin, type Text } from './html.js';
import type { EmailKind } from './register.js';
import { textDocument, textLinkLine, wrapText } from './text.js';
import { FONT, INK } from './tokens.js';

const D = FONT.display;

// ---------------------------------------------------------------------------
// Rich text (data, not HTML): src/lib builds these without any escaping.
// ---------------------------------------------------------------------------

/** One run of text: plain, bold, a link, or a reference code (mono). */
export type Seg = string | { b: string } | { a: string; href: string; aria?: string } | { mono: string };
/** A sentence or paragraph. */
export type Rich = string | Seg[];

const linkStyle = `color:${INK.blue};font-weight:800;text-decoration:underline`;

/** Rich text to escaped HTML. */
export function richHtml(r: Rich): string {
  const segs = typeof r === 'string' ? [r] : r;
  // In a bold value cell (key/value panel) a run that leads with bold sets the rest at 400 (S8 NOTES).
  const lead = segs.some((x) => typeof x === 'object' && 'b' in x);
  return segs.map((s) => {
    if (typeof s === 'string') return lead ? `<span style="font-weight:400">${esc(s)}</span>` : esc(s);
    if ('b' in s) return `<strong class="cw-ink" style="font-weight:800;color:${INK.ink}">${esc(s.b)}</strong>`;
    if ('mono' in s) return `<span style="font-family:${FONT.mono};font-weight:500">${esc(s.mono)}</span>`;
    return `<a href="${href(s.href)}"${s.aria ? ` aria-label="${esc(s.aria)}"` : ''} class="cw-lnk" style="${linkStyle}">${esc(s.a)}</a>`;
  }).join('');
}

/** Rich text to plain text; links as "label (url)" unless the label is the url. */
export function richText(r: Rich): string {
  const segs = typeof r === 'string' ? [r] : r;
  return segs.map((s) => {
    if (typeof s === 'string') return s;
    if ('b' in s) return s.b;
    if ('mono' in s) return s.mono;
    if (s.href === `mailto:${s.a}`) return s.a;
    const bare = s.href.replace(/^https?:\/\//, '');
    return s.a === s.href || s.a === bare ? s.href : `${s.a} (${s.href})`;
  }).join('');
}

const rx = (r: Rich): Text => raw(richHtml(r));

// ---------------------------------------------------------------------------
// The spec
// ---------------------------------------------------------------------------

/** Status word on the chip. Follow-up is webinar 4 when there is no recording. */
export type NoticeWord = NoticeStatus | 'follow-up';
export const NOTICE_WORD: Record<NoticeWord, { label: string; tone: NoticeStatus }> = {
  action: { label: 'Action needed', tone: 'action' },
  received: { label: 'Received', tone: 'received' },
  approved: { label: 'Approved', tone: 'approved' },
  reminder: { label: 'Reminder', tone: 'reminder' },
  replay: { label: 'Replay', tone: 'replay' },
  'follow-up': { label: 'Follow-up', tone: 'replay' },
};

export interface Link { label: string; href: string; ariaLabel?: string }

export type NoticeBlock =
  /** Webinar session ticket: navy stub (weekday, day, month), white body; calendar links under it. */
  | { type: 'calendar'; weekday: string; day: string; month: string; title: string; when: string; where: string; links?: Link[]; /** Plain words after the links ("or open the attached .ics"). */ linkNote?: string }
  /** A key/value panel placed among the blocks (webinar "You asked"). */
  | { type: 'kv'; pairs: [string, Rich][] }
  /** Vendor "Where it stands": Done / Now / Next, the word carries the state. */
  | { type: 'track'; label: string; cells: { state: 'Done' | 'Now' | 'Next'; text: string }[] }
  /** Pick follow-up: two answers, each a link ("I hired them" navy, "I didn't" outlined). */
  | { type: 'answers'; tiles: { label: string; action: string; href: string; ariaLabel?: string }[] }
  /** A running paragraph inside the card. */
  | { type: 'para'; text: Rich }
  /** A Display S heading inside a card or section ("To get the most out of it"). */
  | { type: 'heading'; text: string; meta?: string; level?: 2 | 3 }
  /** Numbered step rows (navy 44px tiles). */
  | { type: 'steps'; steps: { title: string; body?: string }[] }
  /** Claim approved: the framed public page, and the owner-only empty rows under it. */
  | { type: 'preview'; url: string; kicker?: string; title: string; badge: { strong: string; rest: string }; empty: Link[]; emptyNote?: string }
  /** Owner stats; each figure shows only at 5 or more, the panel hides when none does. */
  | { type: 'stats'; label: string; items: { figure: number; label: string }[]; note: string }
  /** Muted small lines. */
  | { type: 'small'; lines: Rich[] }
  /** A button (record navy pill, auto width). */
  | { type: 'cta'; cta: Link };

export interface NoticeSpec {
  /** Picks the cover (gen/INDEX.md) and the plain-text masthead. */
  kind: Extract<EmailKind, 'claim' | 'vendor' | 'feature-lead' | 'pick-followup' | 'webinar' | 'verify'>;
  subject: string;
  /** Inbox preview line, <= 90 characters. */
  preheader: string;
  /** Masthead desk ("For businesses") and the send date ("Friday, January 1"). */
  desk: string;
  date: string;
  /** Set false for the business copy of a lead (no cover on a forwarded request). */
  cover?: boolean;
  status: NoticeWord;
  /** Filed line next to the chip. */
  stamp?: string;
  /** Approval seal (claim) or postmark (pick); decorative, the chip says it. */
  aside?: 'seal-approved' | 'postmark-cw-pick';
  /** Outcome sentence: the email's one h1. */
  title: string;
  body?: Rich[];
  pairs?: [string, Rich][];
  /** Keys whose value is a reference code (Plex Mono, the one mono use). */
  monoKeys?: string[];
  /** Inside the card, after the key/value panel, in order. */
  blocks?: NoticeBlock[];
  cta?: Link;
  /** Muted lines right under the CTA (join link, the raw link). */
  ctaNote?: Rich[];
  smallPrint?: Rich[];
  /** Sections after the card (claim: preview, stats, steps, CTA). */
  after?: NoticeBlock[];
  signoff?: { head: string; body?: string; sig?: string };
  footer: {
    /** Why you get this: names the exact thing, plain text. */
    why: string;
    /** 'service' = Change what you get + Privacy; 'privacy' = Privacy only; or explicit links. */
    links: 'service' | 'privacy' | Link[];
    /** Masked or real address for "Sent to ...". */
    recipient?: string;
  };
  /** Extra plain-text lines at the very end (signature lines the old text had). */
  textSignature?: string[];
}

// ---------------------------------------------------------------------------
// Fragments the kit does not have yet (S8)
// ---------------------------------------------------------------------------

const p = (cls: string, style: string, html: string) => `<p class="${cls}" style="margin:0;${style}">${html}</p>`;

/** Card title row, with the decorative aside beside the docket and headline. */
function docket(spec: NoticeSpec): string {
  const w = NOTICE_WORD[spec.status];
  const stamp = spec.stamp ? `<span class="cw-mut" style="${font(600, 13, 18)};color:${INK.muted};padding:8px 0 0 10px;display:inline-block;vertical-align:middle">${esc(spec.stamp)}</span>` : '';
  const head = `<div>${chip(w.label, w.tone)}${stamp}</div>${spacer(18)}`
    + `<h1 class="cw-navy cw-m" style="margin:0;${font(800, 23, 27, D)};letter-spacing:-0.5px;color:${INK.navy}">${esc(spec.title)}</h1>`;
  if (!spec.aside) return head;
  const art = spec.aside === 'seal-approved' ? twin('seal-approved', 96, { cls: 'cw-seal' }) : twin('postmark-cw-pick', 120);
  const width = spec.aside === 'seal-approved' ? 96 : 120;
  return `${table()}<tr><td valign="top">${head}</td><td valign="top" align="right" width="${width}" class="cw-aside" style="width:${width}px;padding-left:12px">${art}</td></tr></table>`;
}

function calendar(b: Extract<NoticeBlock, { type: 'calendar' }>): string {
  const stub = `<td valign="middle" align="center" width="92" bgcolor="${INK.navy}" class="cw-stub cw-tint cw-cal-stub" style="width:92px;background:${INK.navy};border-radius:9px 0 0 9px;padding:16px 8px;text-align:center">`
    + p('', `${font(800, 14, 18)};color:${INK.cyan}`, esc(b.weekday))
    + p('cw-cal-day', `${font(800, 44, 46, D)};letter-spacing:-1.5px;color:#FFFFFF`, esc(b.day))
    + p('', `${font(600, 13, 18)};color:#FFFFFF`, esc(b.month)) + `</td>`;
  const info = `<td valign="middle" class="cw-cal-info" style="padding:16px 18px">`
    + p('cw-navy', `${font(800, 18, 23, D)};letter-spacing:-0.3px;color:${INK.navy}`, esc(b.title))
    + p('cw-body', `margin-top:8px;${font(600, 15, 21)};color:${INK.body}`, esc(b.when))
    + p('cw-mut', `margin-top:2px;${font(400, 15, 21)};color:${INK.muted}`, esc(b.where)) + `</td>`;
  const links = b.links?.length
    ? `<p class="cw-mut" style="margin:2px 0 -8px;${font(400, 15, 22)};color:${INK.muted}">${b.links.map((l) => `<a href="${href(l.href)}"${l.ariaLabel ? ` aria-label="${esc(l.ariaLabel)}"` : ''} class="cw-lnk" style="display:inline-block;padding:11px 0;${linkStyle}">${esc(l.label)}</a>`).join(' <span style="padding:0 6px">or</span> ')}${b.linkNote ? ` <span style="padding-left:4px">${esc(b.linkNote)}</span>` : ''}</p>`
    : '';
  return `${table({ bg: '#FFFFFF', cls: 'cw-card', style: `border-radius:10px;border:1px solid #E4DCCB;border-collapse:separate` })}<tr>${stub}${info}</tr></table>${links}`;
}

function track(b: Extract<NoticeBlock, { type: 'track' }>): string {
  const cell = (c: { state: 'Done' | 'Now' | 'Next'; text: string }) => {
    // Dark mode: Done lifts to the night block, Now stays a light outlined card, so neither melts into the navy card.
    const s = c.state === 'Done' ? { bg: INK.navy, fg: '#FFFFFF', border: INK.navy, cls: 'cw-tint cw-tile', tcls: '' }
      : c.state === 'Now' ? { bg: '#FFFFFF', fg: INK.navy, border: INK.navy, cls: 'cw-tile', tcls: '' }
        : { bg: INK.tint, fg: INK.muted, border: INK.tint, cls: 'cw-tint cw-tile', tcls: 'cw-mut' };
    return `<td valign="top" width="32%" bgcolor="${s.bg}" class="${s.cls}" style="width:32%;background:${s.bg};border:2px solid ${s.border};border-radius:10px;padding:12px 12px 13px">`
      + p(s.tcls, `${font(800, 14, 19)};color:${s.fg}`, esc(c.state))
      + p(s.tcls, `margin-top:2px;${font(600, 15, 20)};color:${s.fg}`, esc(c.text)) + `</td>`;
  };
  return p('cw-mut', `${font(600, 14, 20)};color:${INK.muted};padding-bottom:8px`, esc(b.label))
    + `${table({ cls: 'cw-stack' })}<tr>${b.cells.map(cell).join('<td class="cw-gap" width="2%" style="width:2%;font-size:0;line-height:0">&nbsp;</td>')}</tr></table>`;
}

function answers(b: Extract<NoticeBlock, { type: 'answers' }>): string {
  const tile = (t: Extract<NoticeBlock, { type: 'answers' }>['tiles'][number], i: number) => {
    const navy = i === 0;
    const s = navy ? { bg: INK.navy, fg: '#FFFFFF', cls: 'cw-tint cw-tile', tcls: '' } : { bg: '#FFFFFF', fg: INK.navy, cls: 'cw-tile', tcls: '' };
    return `<td valign="top" width="49%" style="width:49%;padding:0"><a href="${href(t.href)}"${t.ariaLabel ? ` aria-label="${esc(t.ariaLabel)}"` : ''} class="${s.cls}" style="display:block;background:${s.bg};border:2px solid ${INK.navy};border-radius:12px;padding:18px 18px 17px;text-decoration:none">`
      + `<span class="${s.tcls}" style="display:block;${font(800, 22, 26, D)};letter-spacing:-0.5px;color:${s.fg}">${esc(t.label)}</span>`
      + `<span class="${s.tcls}" style="display:block;padding-top:6px;${font(600, 15, 20)};color:${s.fg}">${esc(t.action)}&nbsp;&rarr;</span></a></td>`;
  };
  return `${table({ cls: 'cw-stack' })}<tr>${b.tiles.map(tile).join('<td class="cw-gap" width="2%" style="width:2%;font-size:0;line-height:0">&nbsp;</td>')}</tr></table>`;
}

function preview(b: Extract<NoticeBlock, { type: 'preview' }>): string {
  const bare = b.url.replace(/^https?:\/\//, '');
  const cut = bare.lastIndexOf('/');
  const urlHtml = cut > 0 ? `${esc(bare.slice(0, cut + 1))}<span style="color:#FFFFFF">${esc(bare.slice(cut + 1))}</span>` : esc(bare);
  const bar = `${table()}<tr><td valign="middle" class="cw-urlbar" style="${font(600, 13, 20)};color:${INK.onNavy};padding:4px 6px 12px;word-break:break-all"><a href="${href(b.url)}" style="color:${INK.onNavy};text-decoration:none">${urlHtml}</a></td>`
    + `<td align="right" valign="middle" width="52" style="width:52px;padding:0 4px 12px 0">${chip('Live', 'approved').replace('padding:8px 13px', 'padding:5px 10px')}</td></tr></table>`;
  const pills = b.empty.map((l) => `<a href="${href(l.href)}"${l.ariaLabel ? ` aria-label="${esc(l.ariaLabel)}"` : ''} class="cw-card cw-lnk" style="display:inline-block;background:#FFFFFF;color:${INK.blue};border:1px solid #B9CBF2;${font(800, 14, 14)};padding:15px 13px;border-radius:999px;text-decoration:none;margin:0 6px 8px 0">${esc(l.label)}</a>`).join('');
  const own = b.empty.length
    ? `<tr><td bgcolor="#EEF3FC" class="cw-tint" style="background:#EEF3FC;border-radius:0 0 9px 9px;padding:16px 22px 10px">`
      + p('cw-ink', `${font(800, 15, 21)};color:${INK.navy}`, 'Only you can see this part')
      + (b.emptyNote ? p('cw-body', `margin:3px 0 12px;${font(400, 14, 21)};color:${INK.body}`, esc(b.emptyNote)) : spacer(10))
      + `<p style="margin:0;font-size:0;line-height:0">${pills}</p></td></tr>`
    : '';
  const page = `${table({ bg: '#FFFFFF', cls: 'cw-card', style: 'border-radius:10px;border:1px solid #FFFFFF' })}<tr><td style="padding:22px 22px 20px">`
    + (b.kicker ? p('cw-mut', `margin-bottom:6px;${font(600, 13, 18)};color:${INK.muted}`, esc(b.kicker)) : '')
    + p('cw-ink', `${font(800, 30, 32, D)};letter-spacing:-0.9px;color:${INK.ink}`, esc(b.title))
    + `<p style="margin:14px 0 0"><span style="display:inline-block;background:#E3F4EF;color:#145A4C;border:1px solid #A9D9C8;${font(600, 13, 18)};padding:6px 12px;border-radius:999px"><strong style="font-weight:800">${esc(b.badge.strong)}</strong> · ${esc(b.badge.rest)}</span></p>`
    + `</td></tr>${own}</table>`;
  return `${table({ bg: INK.navy, cls: 'cw-tint cw-tile', style: `border-radius:14px;border:1px solid ${INK.navy}` })}<tr><td style="padding:10px 12px 12px">${bar}${page}</td></tr></table>`;
}

/** Only figures of 5 or more; '' when none qualifies (the panel hides). */
function stats(b: Extract<NoticeBlock, { type: 'stats' }>): string {
  const shown = b.items.filter((i) => Number.isFinite(i.figure) && i.figure >= 5).slice(0, 2);
  if (!shown.length) return '';
  const cells = shown.map((i) => `<td valign="top" width="50%" style="width:50%;padding:0 10px 0 0">`
    + p('cw-navy', `${font(800, 34, 36, D)};letter-spacing:-1.2px;color:${INK.navy}`, esc(String(Math.round(i.figure))))
    + p('cw-body', `margin-top:4px;${font(600, 14, 20)};color:${INK.body}`, esc(i.label)) + `</td>`).join('');
  return `${table({ bg: INK.tint, cls: 'cw-tint', style: 'border-radius:10px;border:1px solid transparent' })}<tr><td style="padding:16px 18px">`
    + p('cw-mut', `margin-bottom:10px;${font(600, 13, 18)};color:${INK.muted}`, esc(b.label))
    + `${table({ cls: 'cw-stack-z' })}<tr>${cells}</tr></table>`
    + p('cw-mut', `margin-top:12px;${font(400, 13, 18)};color:${INK.muted}`, esc(b.note))
    + `</td></tr></table>`;
}

function small(lines: Rich[], size = 14): string {
  return lines.map((l, i) => `<p class="cw-mut" style="margin:${i ? 8 : 0}px 0 0;${font(400, size, size + 6)};color:${INK.muted}">${richHtml(l)}</p>`).join('');
}

function block(b: NoticeBlock): string {
  switch (b.type) {
    case 'calendar': return calendar(b);
    case 'track': return track(b);
    case 'kv': return keyValues(b.pairs.map(([k, v]) => [k, rx(v)]));
    case 'answers': return answers(b);
    case 'para': return p('cw-body', `${font(400, 16, 25)};color:${INK.body}`, richHtml(b.text));
    case 'heading': {
      const tag = `h${b.level ?? 2}`;
      const h = b.level === 3 ? `${font(800, 17, 22, D)};letter-spacing:-0.2px` : `${font(800, 23, 27, D)};letter-spacing:-0.5px`;
      return `<${tag} class="cw-navy${b.level === 3 ? '' : ' cw-m'}" style="margin:0;${h};color:${INK.navy}">${esc(b.text)}</${tag}>`
        + (b.meta ? p('cw-mut', `margin-top:6px;${font(400, 15, 22)};color:${INK.muted}`, esc(b.meta)) : '');
    }
    case 'steps': return stepRows(b.steps);
    case 'preview': return preview(b);
    case 'stats': return stats(b);
    case 'small': return small(b.lines);
    case 'cta': return button({ ...b.cta, tone: 'record', full: false });
  }
}

function blocks(list: NoticeBlock[] | undefined, gap: number): string {
  return (list ?? []).map(block).filter(Boolean).map((h, i) => (i ? spacer(gap) : '') + h).join('');
}

function card(spec: NoticeSpec, cover: CoverKey | null): string {
  const coverRow = cover ? `<tr>${coverImage(cover, { width: 526, radius: '13px 13px 0 0' })}</tr>` : '';
  const body = (spec.body ?? []).map((r, i) => p('cw-body', `margin-top:${i ? 12 : 10}px;${font(400, 16, 25)};color:${INK.body}`, richHtml(r))).join('');
  const pairs = spec.pairs?.length ? `${spacer(20)}${keyValues(spec.pairs.map(([k, v]) => [k, rx(v)]), { mono: spec.monoKeys })}` : '';
  const inner = blocks(spec.blocks, 20);
  const cta = spec.cta ? `${spacer(24)}${button({ ...spec.cta, tone: 'record', full: false })}` : '';
  const note = spec.ctaNote?.length ? `${spacer(14)}${small(spec.ctaNote)}` : '';
  const fine = spec.smallPrint?.length ? `${spacer(note ? 10 : 18)}${small(spec.smallPrint, 13)}` : '';
  const label = NOTICE_WORD[spec.status].label.toLowerCase();
  return `${table({ bg: '#FFFFFF', cls: 'cw-card', style: 'border-radius:14px;border:1px solid #FFFFFF', attrs: `aria-label="Notice: ${esc(label)}"` })}${coverRow}`
    + `<tr><td class="cw-cp" style="padding:28px">${docket(spec)}${body}${pairs}${inner ? spacer(20) + inner : ''}${cta}${note}${fine}</td></tr></table>`;
}

// ---------------------------------------------------------------------------
// Footer for service mail
// ---------------------------------------------------------------------------

/** Links for a lifecycle footer. Service mail has no list, so no Unsubscribe. */
export function noticeLinks(origin: string, links: NoticeSpec['footer']['links']): FooterLink[] {
  if (Array.isArray(links)) return links.map((l) => ({ label: l.label, href: l.href, ariaLabel: l.ariaLabel }));
  const all = footerLinks({ origin });
  return links === 'privacy' ? all.filter((l) => l.label === 'Privacy') : all;
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------

export interface RenderedNotice {
  subject: string;
  html: string;
  text: string;
  /** cid attachments, exactly the ones the HTML references (validateImages passes). */
  inline: InlineImage[];
}

export interface NoticeRenderOptions {
  /** Site origin for links and the self-hosted condensed face. */
  origin?: string;
}

/**
 * The paper HTML, the plain-text part and the inline images for a notice.
 * `branding` must be complete (CASL sender, address, support mailbox): the
 * kit footer refuses to render otherwise, and so does this.
 */
export function renderNotice(spec: NoticeSpec, branding: Branding, options: NoticeRenderOptions = {}): RenderedNotice {
  const register = 'notice' as const;
  const origin = (options.origin ?? branding.origin).replace(/\/$/, '');
  const cover = spec.cover === false ? null : coverFor(spec.kind, { month: 0 });
  const after = blocks(spec.after, 22);
  const links = noticeLinks(origin, spec.footer.links);
  const body = [
    masthead({ register, desk: spec.desk, date: spec.date }),
    sectionRow({ register, top: 22, inner: card(spec, cover) }),
    ...(after ? [sectionRow({ register, top: 34, inner: after })] : []),
    signoff({ register, head: spec.signoff?.head ?? 'Questions? Just reply.', body: spec.signoff?.body ?? 'A real person reads every reply, usually within a working day.', sig: spec.signoff?.sig }),
    footer({ register, branding, why: spec.footer.why, links, recipient: spec.footer.recipient }),
  ];
  const html = paperDocument({ title: spec.subject, preheader: spec.preheader, register, body, fontsOrigin: origin });
  if (htmlBytes(html) > GMAIL_CLIP_BYTES) throw new Error(`renderNotice: ${spec.kind} HTML is ${htmlBytes(html)} bytes, over the Gmail clip budget`);
  return { subject: spec.subject, html, text: noticeText(spec, branding, links), inline: paperImages(html) };
}

/** Plain-text part in the same order as the HTML (A11Y.md plain-text spec). */
export function noticeText(spec: NoticeSpec, branding: Branding, links: FooterLink[]): string {
  const blockText = (b: NoticeBlock): string[] => {
    switch (b.type) {
      case 'calendar': return [wrapText(b.title), wrapText(`${b.weekday} ${b.day} ${b.month}, ${b.when}`), wrapText(b.where), ...(b.links ?? []).map((l) => textLinkLine(l.label, l.href)), ...(b.linkNote ? [wrapText(`Or ${b.linkNote}`)] : [])];
      case 'kv': return b.pairs.map(([k, v]) => wrapText(`${k}: ${richText(v)}`));
      case 'track': return [wrapText(`${b.label}: ${b.cells.map((c) => `${c.state}, ${c.text.toLowerCase()}`).join('; ')}.`)];
      case 'answers': return b.tiles.map((t) => textLinkLine(`${t.label}, ${t.action.toLowerCase()}`, t.href));
      case 'para': return [wrapText(richText(b.text))];
      case 'heading': return ['', b.text, ...(b.meta ? [wrapText(b.meta)] : [])];
      case 'steps': return b.steps.map((s, i) => wrapText(`${i + 1}. ${s.title}${s.body ? `. ${s.body}` : ''}`, 72, ''));
      case 'preview': return [textLinkLine('Your page', b.url), ...(b.empty.length ? [wrapText(`Still empty: ${b.empty.map((l) => l.label.replace(/^(Add|Send) /, '')).join(', ')}.`)] : [])];
      case 'stats': {
        const shown = b.items.filter((i) => i.figure >= 5);
        return shown.length ? [wrapText(`${b.label}: ${shown.map((i) => `${Math.round(i.figure)} ${i.label}`).join('; ')}.`)] : [];
      }
      case 'small': return b.lines.map((l) => wrapText(richText(l)));
      case 'cta': return [textLinkLine(b.cta.label, b.cta.href)];
    }
  };
  const sep = (parts: string[][]) => parts.filter((x) => x.length).map((x) => x.join('\n'));
  return textDocument([
    wrapText(`CALGARYWATCH · ${spec.desk} · ${spec.date}`),
    '',
    wrapText(`${NOTICE_WORD[spec.status].label}: ${spec.title}`),
    '',
    ...sep((spec.body ?? []).map((r) => [wrapText(richText(r)), ''])),
    ...(spec.pairs?.length ? [...spec.pairs.map(([k, v]) => wrapText(`${k}: ${richText(v)}`)), ''] : []),
    ...(spec.blocks ?? []).flatMap((b) => [...blockText(b), '']),
    ...(spec.cta ? [textLinkLine(spec.cta.label, spec.cta.href), ''] : []),
    ...(spec.ctaNote ?? []).map((l) => wrapText(richText(l))),
    ...(spec.smallPrint ?? []).flatMap((l) => ['', wrapText(richText(l))]),
    '',
    ...(spec.after ?? []).flatMap((b) => [...blockText(b), '']),
    wrapText(`${spec.signoff?.head ?? 'Questions? Just reply.'} ${spec.signoff?.body ?? 'A real person reads every reply, usually within a working day.'}`),
    ...(spec.textSignature?.length ? ['', ...spec.textSignature] : []),
    '',
    '--',
    wrapText(spec.footer.why),
    '',
    ...links.map((l) => textLinkLine(l.label, l.href)),
    '',
    branding.senderName,
    ...(branding.mailingAddress ? [branding.mailingAddress] : []),
    branding.supportEmail,
  ]);
}

// ---------------------------------------------------------------------------
// Branding and dates for the senders
// ---------------------------------------------------------------------------

/**
 * Sender identity for lifecycle mail from the same env the digests use
 * (DIGEST_SENDER_NAME, DIGEST_MAILING_ADDRESS, DIGEST_SUPPORT_EMAIL,
 * DIGEST_ORIGIN), with the reply mailbox as the support address when
 * DIGEST_SUPPORT_EMAIL is not set. `complete` is false when the mailing
 * address is missing or a placeholder: the kit footer refuses to render then,
 * so the sender sends the plain-text part only (what these emails were before
 * the redesign) instead of failing.
 */
export function noticeBranding(env: Record<string, string | undefined>, fallback: { senderName?: string; supportEmail: string; origin?: string; mailingAddress?: string }): { branding: Branding; complete: boolean } {
  const branding: Branding = {
    senderName: env.DIGEST_SENDER_NAME?.trim() || fallback.senderName || 'CalgaryWatch',
    mailingAddress: fallback.mailingAddress || env.DIGEST_MAILING_ADDRESS?.trim() || '',
    supportEmail: env.DIGEST_SUPPORT_EMAIL?.trim() || fallback.supportEmail,
    origin: (env.DIGEST_ORIGIN?.trim() || fallback.origin || 'https://calgarywatch.ca').replace(/\/$/, ''),
  };
  const complete = !!branding.mailingAddress && !/YOUR_|EXAMPLE|TODO|CHANGEME/i.test(branding.mailingAddress);
  return { branding, complete };
}

/** Plain-text part only (no HTML, no images), for a sender whose branding is incomplete. */
export function noticePlain(spec: NoticeSpec, branding: Branding): string {
  return noticeText(spec, branding, noticeLinks(branding.origin, spec.footer.links));
}

/**
 * What a sender puts on the wire: the full paper email when branding is
 * complete, otherwise the plain-text part alone. `html` is undefined then.
 */
export function noticeMail(spec: NoticeSpec, identity: { branding: Branding; complete: boolean }): { subject: string; text: string; html?: string; inline: InlineImage[] } {
  if (!identity.complete) return { subject: spec.subject, text: noticePlain(spec, identity.branding), inline: [] };
  return renderNotice(spec, identity.branding);
}
