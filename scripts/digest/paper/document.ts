/**
 * The document shell: head (lang en-CA, title = subject, colour-scheme metas,
 * Outlook settings, fonts, the kit stylesheet), preheader, the table ground and
 * the 600px sheet. `body` is the rows from components.ts, in reading order.
 */

import type { Register } from './register.js';
import { INK, groundFor, tokensFor } from './tokens.js';
import { FONT_LINK, paperCss } from './css.js';
import { preheader as preheaderHtml } from './components.js';
import { esc, table } from './html.js';

export interface PaperDocumentOptions {
  /** The subject line (A11Y.md rule 1: <title> equals the subject). */
  title: string;
  /** Inbox preview, <=90 characters. */
  preheader: string;
  register: Register;
  /** Rows from components.ts. */
  body: string[] | string;
  /**
   * Site origin that serves /fonts/email/bricolage-condensed-800.ttf. When set,
   * clients with web fonts (Apple Mail, iOS) get the condensed record
   * headlines; everyone else gets the Arial Narrow fallback, sized to break on
   * the same words.
   */
  fontsOrigin?: string;
  /** Load Inter + Bricolage from Google Fonts (the site's own). Default true. */
  googleFonts?: boolean;
}

/** Gmail clips a message whose HTML is over about 102 KB. The kit's budget. */
export const GMAIL_CLIP_BYTES = 100 * 1024;

export function paperDocument(options: PaperDocumentOptions): string {
  const body = Array.isArray(options.body) ? options.body.join('') : options.body;
  const ground = groundFor(options.register);
  const radius = tokensFor(options.register).register === 'events' ? 24 : 14;
  const fonts = options.googleFonts === false ? '' : `<!--[if !mso]><!--><link href="${esc(FONT_LINK)}" rel="stylesheet" type="text/css"><!--<![endif]-->`;
  return '<!DOCTYPE html>'
    + '<html lang="en-CA" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">'
    + '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no">'
    + '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">'
    + `<title>${esc(options.title)}</title>`
    + '<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>h1,h2,h3,p,td,div,span,a{font-family:Arial,sans-serif!important}</style><![endif]-->'
    + fonts
    + `<style>${paperCss({ fontsOrigin: options.fontsOrigin })}</style></head>`
    + `<body class="cw-table" style="margin:0;padding:0;background:${INK.table}">`
    + preheaderHtml(options.preheader)
    + `${table({ bg: INK.table, cls: 'cw-table' })}<tr><td align="center" class="cw-pad" style="padding:28px 12px">`
    + '<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td><![endif]-->'
    + `${table({ bg: ground, cls: 'cw-sheet', style: `width:100%;max-width:600px;border-radius:${radius}px;overflow:hidden` })}`
    + body
    + '</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>';
}

/** UTF-8 byte size, for the Gmail clip check. */
export const htmlBytes = (html: string): number => Buffer.byteLength(html, 'utf8');
