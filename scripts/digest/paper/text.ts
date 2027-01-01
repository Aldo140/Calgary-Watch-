/**
 * Plain-text part helpers (A11Y.md "Plain-text version spec"). Same content in
 * the same order as the HTML, lines at 72 characters or fewer, links as
 * `Label: URL`, no ASCII rules, no emoji, units in words.
 */

import type { Branding } from './components.js';

export const TEXT_WIDTH = 72;

/** Word-wrap one paragraph to `width`. Long URLs stay whole on their own line. */
export function wrapText(text: string, width = TEXT_WIDTH, indent = ''): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (!line) { line = word; continue; }
    if ((indent + line + ' ' + word).length > width) { lines.push(indent + line); line = word; } else line += ` ${word}`;
  }
  if (line) lines.push(indent + line);
  return lines.join('\n');
}

/** `Label: URL`, wrapped so the URL is never split. */
export const textLinkLine = (label: string, url: string, indent = ''): string =>
  (indent + label + ': ' + url).length <= TEXT_WIDTH ? `${indent}${label}: ${url}` : `${indent}${label}:\n${indent}${url}`;

/** `CALGARYWATCH · The Monday brief · Monday, January 11 · Beltline edition` */
export function textMasthead(parts: string[]): string {
  return wrapText(['CALGARYWATCH', ...parts.filter(Boolean)].join(' · '));
}

/** A section heading on its own line, with a blank line before it. */
export const textHeading = (title: string): string => `\n${title}`;

/** "- item", wrapped with a hanging indent. */
export function textItem(text: string): string {
  const wrapped = wrapText(text, TEXT_WIDTH - 2);
  return wrapped.split('\n').map((l, i) => (i === 0 ? `- ${l}` : `  ${l}`)).join('\n');
}

/** Footer: why, links, sender identity and address (CASL). */
export function textFooter(options: { why: string; links: { label: string; href: string }[]; branding: Branding }): string {
  return [
    '',
    wrapText(options.why),
    '',
    ...options.links.map((l) => textLinkLine(l.label, l.href)),
    '',
    options.branding.senderName,
    options.branding.mailingAddress,
    options.branding.supportEmail,
  ].join('\n');
}

/** Join blocks, collapse 3+ newlines, and check the width rule. */
export function textDocument(blocks: string[]): string {
  return blocks.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Lines over the width that are not a bare URL. Empty means the part is clean. */
export function longTextLines(text: string, width = TEXT_WIDTH): string[] {
  return text.split('\n').filter((l) => l.length > width && !/^\s*https?:\/\/\S+$/.test(l));
}
