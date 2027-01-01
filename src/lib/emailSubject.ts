/**
 * One safe subject line from text that may carry user- or feed-written fields
 * (a listing title, a market name, a form field, an event title).
 *
 * Control characters (CR/LF included), bidi overrides and invisible format
 * characters become spaces or are dropped, runs of space collapse, and the
 * line is bounded. Resend sets the header, so this is about what the reader
 * sees (no spoofed "gnp.exe", no subject that wraps into a second line), not
 * header injection.
 */
export const SUBJECT_MAX = 150;

const FORMAT_CHARS = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

export function subjectLine(text: string, max = SUBJECT_MAX): string {
  const clean = Array.from(String(text ?? ''), (ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code < 0x20 || (code >= 0x7f && code < 0xa0) ? ' ' : ch;
  })
    .join('')
    .replace(FORMAT_CHARS, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}
