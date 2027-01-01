/**
 * The one-time "new year, new look" hello (Aldo, Jan 1 2027; copy and
 * placement in emailv4/newyear/NOTE.md).
 *
 * It opens the first weekly sends in the v4 design: the Monday brief and the
 * combined "Your week" of Mon Jan 4 2027, and Thursday picks of Thu Jan 7 2027.
 * All three are ISO week 2027-W01 in Calgary's clock, so the gate is the send's
 * `digestWeekKey`, never the wall clock at render time: a re-run of that week
 * still carries it, a preview is deterministic, and week 2 never does.
 *
 * If the launch slips, `DIGEST_NEW_LOOK_WEEK` (e.g. "2027-W02") moves it to
 * the week that really is the first in the new design; "off" turns it off.
 *
 * Welcome (first-email) readers do not get it: their first email is already a
 * hello, and "the new look" means nothing to someone who never saw the old one.
 */

import * as paper from './paper/index.js';

export const NEW_LOOK_WEEK_KEY = '2027-W01';

export const NEW_LOOK_NOTE = {
  heading: 'Happy new year. New year, new look.',
  body: 'Hey there. This is our first email in a brand new design, and we’re so grateful to have you as part of the CalgaryWatch community. We hope you like the new look. Tell us what you think by replying right to this email. A real person on our team reads every reply.',
  signoff: 'The CalgaryWatch team',
} as const;

/** The week the hello goes out, after the env override. `null` = off. */
export function newLookWeekKey(env: Record<string, string | undefined> = process.env): string | null {
  const override = env.DIGEST_NEW_LOOK_WEEK?.trim();
  if (!override) return NEW_LOOK_WEEK_KEY;
  if (/^(off|none|0|false)$/i.test(override)) return null;
  if (!/^\d{4}-W\d{2}$/.test(override)) throw new Error(`DIGEST_NEW_LOOK_WEEK must look like 2027-W01 or be "off"; got "${override}".`);
  return override;
}

/** Does this send's week carry the hello? */
export function isNewLookWeek(weekKey: string, env: Record<string, string | undefined> = process.env): boolean {
  return newLookWeekKey(env) === weekKey;
}

/**
 * The card, in the register of the email it opens:
 * safety = calm white card, events = warm yellow card, both = white card with
 * the yellow highlighter on "new look". No chip, no rule, no capitals.
 */
export function newLookRow(register: paper.Register): string {
  const weekend = register === 'events';
  const { font, esc, table, INK, FONT } = paper;
  const D = FONT.display;
  const headingText = register === 'both'
    ? `${esc('Happy new year. New year, ')}<span style="${paper.highlightStyle(register)}">${esc('new look.')}</span>`
    : esc(NEW_LOOK_NOTE.heading);
  // The yellow card keeps its light colours in dark mode (navy on yellow is
  // AA either way), so its text carries no cw-navy/cw-body class.
  const card = weekend
    ? { bg: INK.yellow, cls: 'cw-keep', head: '', body: '', radius: 24 }
    : { bg: INK.card, cls: 'cw-card', head: 'cw-navy', body: 'cw-body', radius: 14 };
  const inner = `${table({ bg: card.bg, cls: `${card.cls} cw-new-look`, style: `border-radius:${card.radius}px;border:1px solid transparent` })}<tr><td class="cw-cp" style="padding:24px 24px 22px">`
    + `<h2${card.head ? ` class="${card.head}"` : ''} style="margin:0;${font(800, 24, 28, D)};letter-spacing:-0.5px;color:${INK.navy}">${headingText}</h2>`
    + `<p${card.body ? ` class="${card.body}"` : ''} style="margin:12px 0 0;${font(400, 16, 25)};color:${weekend ? INK.navy : INK.body}">${esc(NEW_LOOK_NOTE.body)}</p>`
    + `<p${card.head ? ` class="${card.head}"` : ''} style="margin:14px 0 0;${font(700, 15, 20)};color:${INK.navy}">${esc(NEW_LOOK_NOTE.signoff)}</p>`
    + `</td></tr></table>`;
  return paper.sectionRow({ register, top: 28, inner });
}

/** Plain-text version: heading, body, sign-off, blank line. */
export function newLookText(): string[] {
  return [NEW_LOOK_NOTE.heading, '', paper.wrapText(NEW_LOOK_NOTE.body), '', NEW_LOOK_NOTE.signoff, ''];
}
