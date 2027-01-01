/**
 * Low-level HTML helpers for the paper kit: escaping, trusted fragments,
 * safe links, images, distances. Everything interpolated by components.ts goes
 * through here, so plain strings are always escaped and only an explicit
 * `raw()` fragment reaches the page unescaped.
 */

import { FONT } from './tokens.js';
import { MARKS, markCid, markHeight, type MarkKey } from './assets.js';

/** A fragment the caller vouches for (built by the kit, or already escaped). */
export interface RawHtml { readonly __raw: true; readonly html: string }
/** Plain text (escaped on output) or a trusted fragment. */
export type Text = string | RawHtml;

export const raw = (html: string): RawHtml => ({ __raw: true, html });
export const isRaw = (value: unknown): value is RawHtml =>
  typeof value === 'object' && value !== null && (value as RawHtml).__raw === true;

/** Same rules as render.ts escapeHtml: titles and names are user input. */
export function esc(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Render a Text: escape strings, pass trusted fragments through. */
export const t = (value: Text | undefined | null): string =>
  value == null ? '' : isRaw(value) ? value.html : esc(value);

/** Join trusted fragments. */
export const join = (...parts: (Text | undefined | null | false)[]): RawHtml =>
  raw(parts.filter((p): p is Text => Boolean(p)).map((p) => t(p)).join(''));

/**
 * A link target. Only web, mail, phone, in-page and site-relative targets are
 * allowed: a `javascript:` or `data:` href from a listing field must never
 * reach an inbox. Throws rather than silently rewriting, so the bad value is
 * found at render time.
 */
export function href(url: string): string {
  const value = url.trim();
  if (!/^(https?:\/\/|mailto:|tel:|#|\/(?!\/))/i.test(value)) {
    throw new Error(`paper kit: refusing link target ${JSON.stringify(value.slice(0, 60))}`);
  }
  return esc(value);
}

/** `font:` shorthand value. */
export const font = (weight: number, size: number, line: number | string, family: string = FONT.body): string =>
  `font:${weight} ${size}px/${typeof line === 'number' ? `${line}px` : line} ${family}`;

/** Empty spacer row content. */
export const spacer = (height: number): string =>
  `<div style="height:${height}px;line-height:${height}px;font-size:0" aria-hidden="true">&nbsp;</div>`;

/** Layout table open tag. Every layout table is role=presentation (A11Y.md rule 2). */
export function table(options: { cls?: string; bg?: string; style?: string; width?: string; attrs?: string } = {}): string {
  const bg = options.bg ? ` bgcolor="${options.bg}"` : '';
  const cls = options.cls ? ` class="${options.cls}"` : '';
  const style = options.style || options.bg ? ` style="${options.bg ? `background:${options.bg};` : ''}${options.style ?? ''}"` : '';
  return `<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="${options.width ?? '100%'}"${bg}${cls}${style}${options.attrs ? ` ${options.attrs}` : ''}>`;
}

export interface ImageOptions {
  cid: string;
  /** Display size in CSS px (the file is 2x). */
  width: number;
  height: number;
  /** Required. "" for decorative art. */
  alt: string;
  cls?: string;
  style?: string;
  /** Alt-text styling so images-off still reads on brand (A11Y.md rule 8). */
  altStyle?: string;
}

/** A cid image with declared dimensions and alt, as validateImages requires. */
export function img(options: ImageOptions): string {
  const altStyle = options.altStyle ?? `${font(600, 15, 22)};color:#13213B`;
  return `<img src="cid:${esc(options.cid)}" width="${options.width}" height="${options.height}" alt="${esc(options.alt)}"`
    + `${options.cls ? ` class="${options.cls}"` : ''} style="display:block;border:0;width:${options.width}px;max-width:100%;height:auto;${altStyle};${options.style ?? ''}">`;
}

/**
 * A mark with its night twin. The light image shows by default; the dark
 * stylesheet swaps in the night one. Outlook for Windows (mso) never sees the
 * night twin at all.
 */
export function twin(key: MarkKey, width: number, options: { alt?: string; cls?: string; style?: string; altStyle?: string; fluid?: boolean } = {}): string {
  const night = `${key}-night` as MarkKey;
  // Fixed images still shrink with the column when a client strips <style> (QA round 2: a 528 px cover held the sheet at 533 px).
  const fluid = options.fluid ? 'width:100%;max-width:' : 'max-width:100%;width:';
  const mk = (k: MarkKey, cls: string, hidden: boolean) => {
    const h = markHeight(k, width);
    const classes = [cls, options.cls].filter(Boolean).join(' ');
    return `<img src="cid:${markCid(k)}" width="${width}" height="${h}" alt="${esc(options.alt ?? '')}"${classes ? ` class="${classes}"` : ''}`
      + ` style="${hidden ? 'display:none;max-height:0;overflow:hidden;mso-hide:all;' : 'display:block;'}border:0;${fluid}${width}px;height:auto;${options.altStyle ?? ''}${options.style ?? ''}">`;
  };
  if (!(night in MARKS)) return mk(key, '', false);
  return mk(key, 'cw-img-ink', false) + `<!--[if !mso]><!-->${mk(night, 'cw-img-night', true)}<!--<![endif]-->`;
}

/** A single mark (no night twin). */
export function markImg(key: MarkKey, width: number, options: { alt?: string; cls?: string; style?: string } = {}): string {
  return img({ cid: markCid(key), width, height: markHeight(key, width), alt: options.alt ?? '', cls: options.cls, style: options.style, altStyle: `${font(800, 13, 16)};color:#13213B` });
}

/**
 * A distance a screen reader says properly (A11Y.md rule 10):
 * `<span role="img" aria-label="240 metres">240 m</span>`.
 */
export function distance(metres: number): RawHtml {
  const { short, words } = distanceParts(metres);
  return raw(`<span role="img" aria-label="${words}">${short}</span>`);
}

export function distanceParts(metres: number): { short: string; words: string } {
  if (!Number.isFinite(metres) || metres < 0) throw new Error(`paper kit: bad distance ${metres}`);
  if (metres < 1000) {
    const m = Math.max(10, Math.round(metres / 10) * 10);
    return { short: `${m} m`, words: `${m} metres` };
  }
  const km = Math.round(metres / 100) / 10;
  const n = Number.isInteger(km) ? String(km) : km.toFixed(1);
  return { short: `${n} km`, words: `${n} ${km === 1 ? 'kilometre' : 'kilometres'}` };
}

/** Plain-text distance ("400 metres", "1.4 kilometres"). */
export const distanceWords = (metres: number): string => distanceParts(metres).words;

/**
 * Escape `text` and wrap the first occurrence of `phrase` in the highlighter.
 * The highlighted fact must also be the grammatical subject, so meaning
 * survives with no colour (DIRECTION S3); Windows high contrast maps it to
 * Mark/MarkText via `.cw-hl`.
 */
export function highlight(text: string, phrase: string | undefined, style: string): RawHtml {
  if (!phrase) return raw(esc(text));
  const at = text.indexOf(phrase);
  if (at < 0) return raw(esc(text));
  return raw(`${esc(text.slice(0, at))}<span class="cw-hl" style="${style}">${esc(phrase)}</span>${esc(text.slice(at + phrase.length))}`);
}
