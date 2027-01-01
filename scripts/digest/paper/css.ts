/**
 * The kit's one <style> block: dark mode (three ways), Windows high contrast,
 * mobile, 200% zoom reflow and reduced motion (A11Y.md rules 5, 6 and 11).
 *
 * Inline styles carry the light design, so an email whose <style> is stripped
 * (Gmail when anything in it fails to parse, some webmail) still renders the
 * approved light page. Everything here is progressive.
 */

import { INK, NIGHT } from './tokens.js';

/**
 * Dark rules as data. Each is emitted three times, per A11Y.md rule 5:
 * `@media (prefers-color-scheme:dark)` (Apple Mail, iOS, Outlook.com/Mac),
 * `[data-ogsc]` (Outlook.com text) and `[data-ogsb]` (Outlook.com backgrounds).
 * Any element whose text turns light also turns its own background dark.
 */
export const DARK_RULES: { selector: string; decl: string; kind: 'text' | 'bg' }[] = [
  { selector: '.cw-table', decl: `background:${NIGHT.table}`, kind: 'bg' },
  { selector: '.cw-sheet,.cw-ground,.cw-ground-wk,.cw-paper', decl: `background:${NIGHT.ground}`, kind: 'bg' },
  { selector: '.cw-card', decl: `background:${NIGHT.card};border-color:${NIGHT.card}`, kind: 'bg' },
  { selector: '.cw-tint', decl: `background:${NIGHT.tint};border-color:${NIGHT.tint}`, kind: 'bg' },
  { selector: '.cw-ink,.cw-navy', decl: `color:${NIGHT.ink}`, kind: 'text' },
  { selector: '.cw-body', decl: `color:${NIGHT.body}`, kind: 'text' },
  { selector: '.cw-mut', decl: `color:${NIGHT.muted}`, kind: 'text' },
  { selector: '.cw-lnk', decl: `color:${NIGHT.link}`, kind: 'text' },
  { selector: '.cw-chip-rec,.cw-tab-rec', decl: `background:${NIGHT.ink};color:${INK.navy}`, kind: 'bg' },
  { selector: '.cw-btn-rec,.cw-cell-rec', decl: `background:${NIGHT.ink};color:${INK.navy};border-color:${NIGHT.ink}`, kind: 'bg' },
  { selector: '.cw-btn-wk,.cw-cell-wk', decl: `background:${INK.yellow};color:${INK.navy};border-color:${INK.yellow}`, kind: 'bg' },
  { selector: '.cw-slab', decl: `background:${INK.navy}`, kind: 'bg' },
  { selector: '.cw-slabhead', decl: `color:${INK.yellow}`, kind: 'text' },
  { selector: '.cw-slabtxt', decl: `color:${NIGHT.ink}`, kind: 'text' },
  { selector: '.cw-heat0', decl: `background:${NIGHT.block};color:${NIGHT.muted}`, kind: 'bg' },
  { selector: '.cw-heat1', decl: `background:#5A6B86;color:${NIGHT.ink}`, kind: 'bg' },
  { selector: '.cw-heat2', decl: `background:#A9B6CA;color:${INK.navy}`, kind: 'bg' },
  { selector: '.cw-heat3', decl: `background:${NIGHT.ink};color:${INK.navy}`, kind: 'bg' },
  { selector: '.cw-stamp', decl: `background:${NIGHT.card}`, kind: 'bg' },
  { selector: '.cw-notch', decl: `background:${NIGHT.ground}`, kind: 'bg' },
];

const important = (decl: string) => decl.split(';').map((d) => `${d}!important`).join(';');

export function darkCss(): string {
  const media = DARK_RULES.map((r) => `${r.selector}{${important(r.decl)}}`).join('');
  const swap = '.cw-img-ink{display:none!important}.cw-img-night{display:block!important;max-height:none!important;overflow:visible!important}';
  const ogsc = DARK_RULES.filter((r) => r.kind === 'text')
    .map((r) => `${r.selector.split(',').map((s) => `[data-ogsc] ${s}`).join(',')}{${important(r.decl)}}`).join('');
  const ogsb = DARK_RULES.filter((r) => r.kind === 'bg')
    .map((r) => `${r.selector.split(',').map((s) => `[data-ogsb] ${s}`).join(',')}{${important(r.decl)}}`).join('');
  return `@media (prefers-color-scheme:dark){${media}${swap}}${ogsc}${ogsb}`;
}

const BASE = `
:root{color-scheme:light dark;supported-color-schemes:light dark}
body{margin:0!important;padding:0!important;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;word-spacing:normal}
table,td{mso-table-lspace:0pt;mso-table-rspace:0pt}
img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic}
h1,h2,h3{mso-line-height-rule:exactly}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
.cw-img-night{display:none;max-height:0;overflow:hidden;mso-hide:all}
h1,h2,h3,p,td,th,div,span,a,li,strong{overflow-wrap:break-word;word-break:break-word}
img{word-break:normal!important;overflow-wrap:normal!important}
.cw-chip,.cw-tab{white-space:normal!important}
.cw-word{word-break:normal!important;overflow-wrap:normal!important}
`;

const MOBILE = `
@media only screen and (max-width:480px){
.cw-pad{padding:0!important}
.cw-sheet{border-radius:0!important}
.cw-px{padding-left:20px!important;padding-right:20px!important}
.cw-hide-m{display:none!important;max-height:0!important;overflow:hidden!important;mso-hide:all}
.cw-stack,.cw-stack>tbody,.cw-stack>tbody>tr{display:block!important;width:100%!important}
.cw-stack>tbody>tr>td{display:block!important;width:100%!important;box-sizing:border-box!important;text-align:left!important}
.cw-stack>tbody>tr>td.cw-gap{height:8px!important;font-size:0!important;line-height:0!important}
.cw-xl{font-size:58px!important;line-height:56px!important;letter-spacing:-0.8px!important}
.cw-xl-wk{font-size:44px!important;line-height:46px!important;letter-spacing:-1.6px!important}
.cw-xl-stop{font-size:40px!important;line-height:42px!important}
.cw-l{font-size:34px!important;line-height:36px!important}
.cw-m{font-size:21px!important;line-height:25px!important}
.cw-stat{font-size:38px!important;line-height:38px!important}
.cw-word{font-size:76px!important;line-height:70px!important}
.cw-deck{font-size:17px!important;line-height:26px!important}
.cw-lock{width:100%!important;max-width:280px!important;height:auto!important}
.cw-lock-h{width:168px!important;height:auto!important}
.cw-flagpad{padding:0!important}
.cw-flag,.cw-flag img{border-radius:0!important}
.cw-foot{border-radius:0!important;padding:24px 20px 30px!important}
.cw-btnw,.cw-btnw td{width:100%!important}
.cw-btnw a{display:block!important;box-sizing:border-box}
.cw-seal{width:84px!important;height:84px!important}
.cw-sealcell{width:84px!important}
.cw-sohead{font-size:24px!important;line-height:28px!important}
.cw-wkhead{font-size:32px!important;line-height:34px!important}
.cw-slab,.cw-slabtd{border-radius:20px!important}
.cw-slabtd{padding:24px 22px 26px!important}
.cw-cp{padding:22px 20px!important}
.cw-brk{display:block!important}
.cw-brk-sep{display:none!important}
.cw-slip-act{padding:2px 16px 6px!important;white-space:normal!important;text-align:left!important}
.cw-slip-main{padding:14px 16px 0!important}

.cw-stack>tbody>tr>td.cw-wsent{padding:8px 0 0!important}
.cw-wsent,.cw-wcol{max-width:none!important}
.cw-wsent{padding:8px 0 0!important}
.cw-hero-h{font-size:28px!important;line-height:30px!important;letter-spacing:-0.8px!important}
.cw-hero-stamp{width:60px!important;padding-left:8px!important}
.cw-hero-stampimg{width:56px!important;height:auto!important}

}
@media only screen and (max-width:360px){
.cw-aside{width:64px!important;padding-left:8px!important}
.cw-aside img{width:64px!important;height:auto!important}
.cw-cal-stub{width:68px!important;padding:12px 4px!important}
.cw-cal-day{font-size:34px!important;line-height:36px!important}
.cw-cal-info{padding:12px!important}
.cw-urlbar{font-size:12px!important}
.cw-rr-tile{width:56px!important}
.cw-rr-word{min-width:44px!important;padding:0 6px!important;font-size:12px!important}
.cw-rr-main{padding-left:10px!important}
.cw-rr-title{font-size:16px!important;line-height:21px!important}
.cw-rr-where{font-size:14px!important;padding-left:6px!important}
.cw-pl-gw{padding:4px 2px!important}
.cw-pl-go{padding:7px 5px 8px!important}
.cw-pl-e{padding:8px 6px!important}
.cw-pl-t{font-size:13px!important;line-height:17px!important}
.cw-nrow,.cw-nrow>tbody,.cw-nrow>tbody>tr{display:block!important;width:100%!important}
.cw-nrow>tbody>tr>td{display:block!important;width:100%!important;text-align:left!important;padding:0 0 10px!important}
img{max-width:100%!important}
}
@media only screen and (max-width:300px){
.cw-xl{font-size:40px!important;line-height:40px!important}
.cw-xl-wk{font-size:34px!important;line-height:36px!important}
.cw-word{font-size:40px!important;line-height:40px!important}
.cw-px{padding-left:12px!important;padding-right:12px!important}
.cw-stack-z,.cw-stack-z>tbody,.cw-stack-z>tbody>tr,.cw-stack-z>tbody>tr>td{display:block!important;width:100%!important;box-sizing:border-box!important}
.cw-stack-z>tbody>tr>td.cw-gap{height:8px!important}
.cw-so,.cw-so>tbody,.cw-so>tbody>tr{display:block!important;width:100%!important}
.cw-so>tbody>tr>td{display:block!important;width:100%!important;box-sizing:border-box!important;padding:0 0 12px!important}
.cw-sohead{font-size:21px!important;line-height:25px!important}
.cw-wkhead{font-size:26px!important;line-height:29px!important}
.cw-btn-rec,.cw-btn-wk,.cw-cell-rec,.cw-cell-wk{border-radius:26px!important}
.cw-tabs,.cw-tabs>tbody,.cw-tabs>tbody>tr,.cw-tabs>tbody>tr>td{display:block!important;width:100%!important}
.cw-tabs>tbody>tr>td.cw-tabgap{height:8px!important}
}
@media only screen and (max-width:260px){
table,tbody,tr{display:block!important;width:100%!important;max-width:100%!important;height:auto!important;box-sizing:border-box!important}
td,th{display:block!important;width:auto!important;max-width:100%!important;height:auto!important;box-sizing:border-box!important;text-align:left!important}
img{max-width:100%!important;height:auto!important}
h1{font-size:32px!important;line-height:35px!important;letter-spacing:-0.5px!important}
h2{font-size:26px!important;line-height:29px!important}
}
`;

const FORCED = `
@media (forced-colors:active){
.cw-sheet,.cw-card,.cw-tint,.cw-slab,.cw-slip,.cw-band{border:1px solid CanvasText!important}
.cw-chip,.cw-tab,.cw-tile,.cw-stub{border:1px solid CanvasText!important;forced-color-adjust:none}
.cw-btn-rec,.cw-btn-wk,.cw-btn{border:2px solid ButtonText!important}
.cw-hl{forced-color-adjust:none;background:Mark!important;color:MarkText!important}
}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;

/** Google Fonts for Inter + Bricolage; condensed is self-hosted (Google has no separate family). */
export function fontCss(fontsOrigin?: string): string {
  if (!fontsOrigin) return '';
  const origin = fontsOrigin.replace(/\/$/, '');
  return `@font-face{font-family:'Bricolage Grotesque Condensed';font-weight:800;font-style:normal;src:url(${origin}/fonts/email/bricolage-condensed-800.ttf) format('truetype')}`;
}

export const FONT_LINK = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Inter:wght@400;600;700;800&family=IBM+Plex+Mono:wght@500&display=swap';

/** Collapse whitespace; the stylesheet counts against Gmail's 102 KB clip. */
export const minifyCss = (css: string): string =>
  css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '').replace(/\s*([{};:,>])\s*/g, '$1').replace(/;}/g, '}');

/** The full stylesheet for the head. */
export function paperCss(options: { fontsOrigin?: string } = {}): string {
  return minifyCss(fontCss(options.fontsOrigin) + BASE + MOBILE + darkCss() + FORCED);
}
