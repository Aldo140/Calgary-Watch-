/**
 * Calgary Watch — the weekly digest, as an email.
 *
 * ── The constraint ─────────────────────────────────────────────────────────
 * Email is not the web. This renders nested tables with inline styles because
 * Outlook ignores flexbox and grid, Gmail strips <style> blocks in several
 * contexts, and every remote asset is blocked until the reader says otherwise.
 * Everything below therefore has to survive being read as plain rectangles with
 * images switched off — which is the state most of these will first be read in.
 *
 * ── The design ─────────────────────────────────────────────────────────────
 * Set in Calgary's own colours rather than a newsletter's: the prairie-night
 * navy the map's chrome already uses for the masthead, Paskapoo sandstone for
 * the page, Bow River teal for anything actionable. Those are the product's
 * existing tokens, so an email and the map read as one thing.
 *
 * The signature is the DISTANCE RAIL. Each report carries its distance from
 * home in a monospace column down the left edge, so scanning the list gives a
 * proximity ladder — 240 m, 620 m, 880 m, 1.0 km — before a single headline is
 * read. That is the question a resident actually opens this with: not what
 * happened, but how close. A reader who only gives us a community name has no
 * distance to show, so their rail carries the weekday instead; it is never
 * padded with a fake radius.
 *
 * The count is the headline, set large in the display face. One number about
 * one place is the entire value of the message, and burying it under a greeting
 * would be pretending otherwise.
 *
 * Type follows the site's three roles — Bricolage Grotesque for display, IBM
 * Plex Mono for data and eyebrows, Inter for body — named first in each stack
 * for readers who have them installed, falling back to heavy Helvetica/Arial.
 * No web font is fetched: an external stylesheet would tell a third party
 * when somebody opened their email, and the tests forbid it.
 *
 * Every message is rendered twice, HTML and text. The text part is not a
 * courtesy: a message with no text/plain alternative scores worse with spam
 * filters, and watch and screen-reader clients often prefer it.
 */

import {
  DIGEST_CATEGORY_LABEL,
  deltaSentence,
  displayAreaName,
  digestSubject,
  formatDigestDistance,
  type DigestSummary,
  type ScoredIncident,
} from '../../src/lib/digest.js';
import {
  CONTRIBUTION_STYLE_COPY,
  contributionAppliesToScope,
  digestBodyPlainText,
  parseDigestBody,
  type DigestInlineToken,
  type DigestContribution,
} from '../../src/lib/digestPlanner.js';
import type { IncidentCategory } from '../../src/types/index.js';
import { eventsEmailMode, eventsIntro, eventsSubject } from '../../src/lib/eventsDigest.js';
import { interestLabel, pickDistance, pickWhen, type EventInterestId, type EventPicks, type PickItem } from '../../src/lib/eventPicks.js';
import { digestWeekKey } from '../../src/lib/digest.js';
import { PIN_TONE, posterTag, type Poster } from './posters.js';
import { CID } from './art.js';
import {
  areasHeading,
  CTA_LABEL,
  locationPrompt,
  CTA_LABEL_QUIET,
  greeting,
  categoriesNote,
  combinedLead,
  combinedSubject,
  combinedSubline,
  COMBINED_FALLBACK,
  COMBINED_GOING_ONLY,
  COMBINED_HELLO,
  COMBINED_REASON,
  mondaySubline,
  leadParagraph,
  listHeading,
  WELCOME,
} from './copy.js';
import { calgaryDateTimeFormat } from '../../src/lib/calgaryTz.js';
import { digestAngles, picksGlance, weekDays, type DigestAngle, type DayCount } from '../../src/lib/digestInsights.js';

/**
 * The product's tokens, not a palette invented for email.
 *
 * `gold` is a step lighter than the app's #B0793C because it is used on navy
 * here rather than on sandstone, and the darker value fails contrast there.
 */
/**
 * Set on Live navy, and the artwork is plated on the same navy.
 *
 * The marks carry a baked plate, because CSS behind an image cannot survive a
 * client that repaints backgrounds. That solved the vanishing, but introduced
 * the fault this palette answers: the plate was #121413 — dark, and not the
 * value the page was — so every mark showed its own rectangle. Blending two
 * near-blacks is not something you can eyeball into place; they either share a
 * constant or they do not.
 *
 * The first fix was to move the page to the plate: both #000000, and the seam
 * genuinely could not exist. It also cost the email the ground it was designed
 * on, to satisfy an image pipeline. The reason the plate had to be crude was
 * that the process icons arrived with their ground baked in and their ink
 * derived from a luminance curve; cut-out sources removed that constraint, so
 * the direction reverses. The plate moves to the page.
 *
 * PAGE here and PLATE in scripts/prepare-email-art.ts are both #06162F,
 * exactly. Not near, not tuned — the same constant, so the seam cannot exist.
 * If one changes, the other must change with it, and a test asserts they still
 * agree.
 *
 * The page is CalgaryWatch Live navy, the ground the site uses for everything
 * live, with the site's sun yellow for the one action and its cyan for links,
 * so an email reads as the same product as the page it links to. Every value
 * is checked against the surface it lands on by `npm run digest:contrast`.
 */
const C = {
  /** CalgaryWatch Live navy. Must equal PLATE in scripts/prepare-email-art.ts. */
  page: '#06162F',
  /** Cards, lifted just enough to read as a surface. */
  card: '#0E2242',
  /** The distance/date rail, one step further up. */
  rail: '#15305A',
  line: '#22406C',
  edge: '#2E5287',
  /** Headings and anything that must not be missed: the site's paper white. */
  ink: '#F2EFE8',
  /** Running text: the site's on-navy body colour. */
  body: '#C9D6E4',
  /** Secondary text. */
  soft: '#9DB2C9',
  /** Links: the site's cyan, as used on navy. */
  bow: '#87DCE8',
  /** Eyebrows and rules: the site's sun yellow. */
  gold: '#FFDF4F',
  /** The one solid button: sun yellow with navy ink, as on the site. */
  button: '#FFDF4F',
  buttonInk: '#06162F',
  /** Brand blue, the Monday cover. White type on it is 6.5:1. */
  blue: '#1554D1',
  /** Brand red, the instant-alert cover. Navy type on it is 5.9:1. */
  coral: '#FF5A4E',
  /** Paper, the welcome cover. */
  paper: '#F2EFE8',
  white: '#FFFFFF',
} as const;

/** Shared with the alert email so every message reads as one product. */
export const EMAIL_TOKENS = C;

/**
 * The app's category colours, lifted for this ground.
 *
 * `DIGEST_CATEGORY_COLOUR` is tuned against sandstone, where #2F5F52 reads as
 * a considered teal. On the spruce card it is a smudge — 1.6:1 against the
 * surface it sits on. These are the same hues moved up until they separate
 * from the card and from each other, which is the entire job of a category
 * colour in a list somebody scans rather than reads.
 *
 * They are never used behind text. Every one of them appears as a bar, a
 * swatch or a 3px edge, so the contrast audit has nothing to fail and no
 * reader gets a label they cannot make out.
 */
const TONE: Record<IncidentCategory, string> = {
  emergency: '#D2705C',
  crime: '#D2705C',
  traffic: '#FFC94D',
  infrastructure: '#4FD1C5',
  weather: '#A9B9CC',
};

export const DISPLAY = "'Bricolage Grotesque','Helvetica Neue',Helvetica,Arial,sans-serif";
export const MONO = "'IBM Plex Mono','SF Mono',SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";
export const BODY = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,Helvetica,sans-serif";

export interface DigestBranding {
  /**
   * CASL requires a physical mailing address in every commercial message.
   * There is no default and no placeholder — see `assertBrandingComplete`.
   */
  mailingAddress: string;
  senderName: string;
  origin: string;
  supportEmail: string;
}

/**
 * Refuses to build an email that would be unlawful to send.
 *
 * Canada's Anti-Spam Legislation requires the sender to be identified, to give
 * a physical mailing address, and to offer a working unsubscribe. The first two
 * are static configuration, which means they are exactly the kind of thing that
 * ships empty and is noticed months later by a regulator rather than by a test.
 * So a missing or placeholder address is a hard failure at render time, before
 * a single message is handed to the provider.
 */
export function assertBrandingComplete(branding: DigestBranding): void {
  const missing: string[] = [];
  if (!branding.mailingAddress.trim()) missing.push('DIGEST_MAILING_ADDRESS');
  if (!branding.senderName.trim()) missing.push('DIGEST_SENDER_NAME');
  if (!branding.supportEmail.trim()) missing.push('DIGEST_SUPPORT_EMAIL');
  if (missing.length > 0) {
    throw new Error(
      `Refusing to send: CASL requires sender identification and a physical mailing `
      + `address in every commercial email. Missing: ${missing.join(', ')}.`,
    );
  }
  if (/YOUR_|EXAMPLE|TODO|CHANGEME/i.test(branding.mailingAddress)) {
    throw new Error(
      `Refusing to send: DIGEST_MAILING_ADDRESS is still a placeholder `
      + `(${JSON.stringify(branding.mailingAddress)}). CASL requires a real address.`,
    );
  }
}

/** Anything interpolated into HTML goes through here. Titles are user input. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function firstName(displayName: string | undefined): string {
  const first = (displayName ?? '').trim().split(/\s+/)[0];
  return first && first.length <= 30 ? first : 'neighbour';
}

function fmt(timestamp: number, opts: Intl.DateTimeFormatOptions): string {
  return calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', ...opts })
    .format(new Date(timestamp));
}

const dateLabel = (t: number) => fmt(t, { weekday: 'short', day: 'numeric', month: 'short' });
/** Three letters for the rail, where the column is only wide enough for that. */
const dayShort = (t: number) => fmt(t, { weekday: 'short' }).slice(0, 3);

/** Where a report came from, phrased as the briefing phrases it. */
function sourceLabel(item: ScoredIncident): string {
  const { incident } = item;
  if (incident.data_source === 'community') return 'A neighbour';
  return incident.source_name?.trim() || 'City of Calgary';
}

/**
 * The line under a headline — deliberately not repeating the rail.
 *
 * The rail already carries the distance (or the weekday, when there is no
 * distance to carry), so restating it here would spend the only other line this
 * row has on a number the eye has just read. Each variant therefore names what
 * the rail does not: with a distance on the rail, the day; with a weekday on
 * the rail, the community.
 */
function itemSubtitle(item: ScoredIncident): string {
  const bits = [sourceLabel(item)];
  if (item.distanceM !== null) {
    // The rail carries the distance, so this line carries the day.
    bits.push(dateLabel(item.incident.timestamp));
  } else {
    // No rail: this line carries everything the reader would otherwise lose.
    if (item.incident.neighborhood) bits.push(displayAreaName(item.incident.neighborhood));
    bits.push(dateLabel(item.incident.timestamp));
  }
  return bits.join(' · ');
}

/** The window, as "13–19 Aug 2026". */
function dateRange(summary: DigestSummary): string {
  const from = fmt(summary.since, { day: 'numeric', month: 'short' });
  const to = fmt(summary.until, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${from} – ${to}`;
}

// ── HTML ────────────────────────────────────────────────────────────────────

const SHELL_W = 560;

/**
 * The Calgary Watch logo lockup.
 *
 * The primary plane mark is a real inline attachment and the wordmark remains live text.
 * That gives the brand its proper mark when images are available without
 * turning the whole identity into an empty rectangle when a client blocks
 * images. It is embedded with the message, never fetched from a hosted URL.
 */
function masthead(dateLine: string, kicker = 'Monday brief', slim = false): string {
  if (slim) {
    // The poster below carries the mark and the edition; this line keeps the
    // name in live text for a reader with images off.
    return `
  <tr><td style="padding:28px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
      <tr>
        <td class="cw-ink" style="font:800 15px/1 ${DISPLAY};color:${C.ink};letter-spacing:-0.2px;vertical-align:middle;">CALGARY<span style="font-weight:600;">WATCH</span><span style="color:${C.bow};">&nbsp;&#8226;</span></td>
        <td align="right" class="cw-soft" style="font:600 12px/1 ${BODY};color:${C.soft};vertical-align:middle;">${escapeHtml(dateLine)}</td>
      </tr>
    </table>
  </td></tr>`;
  }
  return `
  <tr><td style="padding:30px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
      <tr>
        <td width="44" style="width:44px;padding-right:12px;vertical-align:middle;">
          <!-- Inline part, not a hosted URL — see scripts/digest/art.ts. The
               wordmark beside it is live text, so a reader with images off
               still gets a masthead rather than an empty box. -->
          <img src="cid:${CID.logo}" width="44" height="44" alt=""
               style="display:block;width:44px;height:44px;border:0;border-radius:50%;">
        </td>
        <td style="vertical-align:middle;">
          <div class="cw-ink" style="font:800 16px/1 ${DISPLAY};color:${C.ink};letter-spacing:-0.2px;">
            CALGARY<span style="font-weight:600;">WATCH</span><span style="color:${C.bow};">&nbsp;&#8226;</span>
          </div>
          <div class="cw-soft" style="font:500 12px/1 ${BODY};color:${C.soft};padding-top:7px;">
            ${escapeHtml(dateLine)}
          </div>
        </td>
        <td align="right" style="vertical-align:middle;">
          <span style="display:inline-block;padding:8px 13px;border-radius:999px;background:${C.gold};color:${C.buttonInk};font:800 12px/1 ${BODY};white-space:nowrap;">
            ${escapeHtml(kicker)}
          </span>
        </td>
      </tr>
    </table>
  </td></tr>`;
}

/**
 * The skyline, as a full-width band closing the letter.
 *
 * It went full width to hide a problem: while the plate was true black and the
 * page was not, a 230px version read as a black slab dropped into the gap
 * above the footer, and the only way to make the slab look intentional was to
 * make it the width of the column.
 *
 * The plate is the page now, so the slab is gone and the width is no longer
 * load-bearing. It stays anyway, because the wide version turned out to be the
 * better drawing — the city reads as a horizon rather than a stamp, and the
 * band does the separating a hairline used to do, which is why the hairline is
 * gone and not coming back.
 */
function skylineRule(): string {
  return `
  <tr><td style="padding:26px 36px 0;">
    <img src="cid:${CID.skyline}" width="488" height="111" alt=""
         style="display:block;width:100%;max-width:488px;height:auto;border:0;">
  </td></tr>`;
}

/** A paragraph in the body voice. One place, so leading never drifts. */
function p(text: string, opts: { top?: number; color?: string; size?: number } = {}): string {
  const { top = 14, color = C.body, size = 15.5 } = opts;
  const tone = color === C.soft ? 'cw-soft' : 'cw-body';
  return `<p class="${tone}" style="margin:${top}px 0 0;font:400 ${size}px/1.62 ${BODY};`
    + `color:${color};">${text}</p>`;
}

/** The greeting, in the display face — the one place the serif goes large. */
function categoryLine(categories: readonly IncidentCategory[] | undefined, origin: string): string {
  const note = categoriesNote((categories ?? []).map((c) => DIGEST_CATEGORY_LABEL[c]).filter(Boolean));
  return note ? p(`${escapeHtml(note)} <a href="${escapeHtml(origin)}/map?settings=alerts" style="color:${C.bow};text-decoration:none;font-weight:700;">Change topics&nbsp;→</a>`, { top: 8, color: C.soft, size: 13 }) : '';
}

function salutation(name: string, at: number, subline?: string): string {
  return `<div class="cw-ink" style="font:800 30px/1.12 ${DISPLAY};color:${C.ink};letter-spacing:-0.6px;">
    ${escapeHtml(greeting(at))}, ${escapeHtml(name)}.
  </div>${subline ? `
  <div style="font:800 30px/1.12 ${DISPLAY};color:${C.gold};letter-spacing:-0.6px;">${escapeHtml(subline)}</div>` : ''}`;
}

/** "2026-W33" → "No. 33": the edition number on every cover. */
function editionNo(weekKey: string): string {
  const m = weekKey.match(/W(\d{1,2})$/);
  return m ? `No. ${Number(m[1])}` : weekKey;
}

export type CoverTone = 'monday' | 'quiet' | 'city' | 'thursday' | 'welcome' | 'week' | 'alert';

/**
 * Each edition gets its own cover colour, the way a playlist gets its own art.
 *
 * A reader on two lists, or one who has been getting the Monday brief for a
 * year, can tell which email this is from the thumbnail before reading a word:
 * blue for Monday, cyan for a quiet week, yellow for Thursday picks, paper for
 * the first letter, red for an alert. Every pairing is measured by the
 * contrast audit, and none uses the cw-ink class, which a light-scheme client
 * would force to cream.
 */
const COVER: Record<CoverTone, { bg: string; ink: string; eyebrow: string }> = {
  monday: { bg: C.blue, ink: C.white, eyebrow: C.gold },
  quiet: { bg: C.bow, ink: C.page, eyebrow: C.page },
  city: { bg: C.rail, ink: C.ink, eyebrow: C.gold },
  thursday: { bg: C.gold, ink: C.page, eyebrow: C.page },
  welcome: { bg: C.paper, ink: C.page, eyebrow: C.blue },
  week: { bg: C.blue, ink: C.white, eyebrow: C.gold },
  alert: { bg: C.coral, ink: C.page, eyebrow: C.page },
};

export function cover(options: {
  tone: CoverTone;
  eyebrow: string;
  title: string;
  sub?: string;
  figure?: { value: string; label: string };
}): string {
  const t = COVER[options.tone];
  const fig = options.figure ? `
        <td width="150" class="cw-cover-fig" style="width:150px;padding:22px 22px 22px 0;vertical-align:bottom;text-align:right;">
          <div style="font:800 64px/0.9 ${DISPLAY};color:${t.ink};letter-spacing:-2.5px;">${escapeHtml(options.figure.value)}</div>
          <div style="font:700 10.5px/1.35 ${BODY};color:${t.ink};padding-top:9px;">${escapeHtml(options.figure.label)}</div>
        </td>` : '';
  return `
  <tr><td style="padding:22px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           class="cw-cover cw-cover-${options.tone}" style="background:${t.bg};border-radius:14px;">
      <tr>
        <td style="padding:22px 22px 24px 24px;vertical-align:top;">
          <div style="font:700 10.5px/1.3 ${BODY};color:${t.eyebrow};">${escapeHtml(options.eyebrow)}</div>
          <div style="font:800 32px/1.04 ${DISPLAY};color:${t.ink};letter-spacing:-1px;padding-top:14px;">${escapeHtml(options.title)}</div>
          ${options.sub ? `<div style="font:500 14px/1.45 ${BODY};color:${t.ink};padding-top:10px;">${escapeHtml(options.sub)}</div>` : ''}
        </td>${fig}
      </tr>
    </table>
  </td></tr>`;
}

/** The per-reader cover art, linked, in place of the HTML cover. */
function posterBlock(poster: Poster, href: string): string {
  return `
  <tr><td style="padding:18px 36px 0;">
    <a href="${escapeHtml(href)}" style="text-decoration:none;display:block;">${posterTag(poster)}</a>
  </td></tr>`;
}

/** "+3 vs last week" when there is a like-for-like baseline, else nothing. */
function deltaPhrase(summary: DigestSummary): string {
  if (summary.widenedToCity) return '';
  if (summary.previousTotal === 0 && summary.total === 0) return '';
  if (summary.delta === 0) return 'Same as last week';
  return `${summary.delta > 0 ? '+' : '−'}${Math.abs(summary.delta)} vs last week`;
}

/** The Monday cover: the place, the count, and how it compares. */
function mondayCover(summary: DigestSummary, kicker = 'Monday brief'): string {
  const named = summary.areaName && summary.areaName !== 'your area';
  const area = summary.scope === 'city' ? 'Calgary' : named ? displayAreaName(summary.areaName) : 'Near home';
  const tone: CoverTone = summary.quiet ? 'quiet' : summary.scope === 'city' ? 'city' : 'monday';
  const where = summary.scope === 'city' ? 'across Calgary' : summary.ringLabel;
  const delta = deltaPhrase(summary);
  return cover({
    tone,
    eyebrow: `${kicker} · ${editionNo(summary.weekKey)} · ${area}`,
    title: summary.quiet ? 'A quiet week' : summary.scope === 'city' ? 'Calgary’s week'
      : named ? `${area}’s week`.replace(/s’s week$/, 's’ week') : 'Your week',
    sub: summary.quiet
      ? `Nothing reported ${where}.${summary.previousTotal ? ` Last week: ${summary.previousTotal}.` : ''}`
      : [`Reports ${where}`, delta].filter(Boolean).join(' · '),
    figure: { value: String(summary.total), label: summary.total === 1 ? 'report' : 'reports' },
  });
}

/**
 * The week, day by day, and what kind of reports it was.
 *
 * The count lives on the cover now, so this panel answers the two questions the
 * count raises: when, and what. Seven columns read left to right as the week
 * did, with the busiest day picked out in yellow; the category bar under it
 * keeps the old panel's mix. Everything is table cells with background
 * colours, which every client renders and no image blocker can remove.
 */
function dayStrip(days: DayCount[], unit: string): string {
  const max = Math.max(1, ...days.map((d) => d.count));
  // Only a day that genuinely stood out gets the yellow; a tie picks nothing.
  const top = days.filter((d) => d.count === max);
  const busiest = top.length === 1 && max > 1 ? top[0] : null;
  const cols = days.map((d) => {
    const h = d.count ? Math.max(6, Math.round((d.count / max) * 44)) : 2;
    const tone = d.count === 0 ? C.line : d === busiest ? C.gold : C.edge;
    return `
      <td width="${Math.floor(100 / days.length)}%" align="center" style="width:${(100 / days.length).toFixed(2)}%;vertical-align:bottom;padding:0 3px;">
        <div class="${d.count ? 'cw-ink' : 'cw-soft'}" style="font:700 11.5px/1 ${BODY};color:${d.count ? C.ink : C.soft};padding-bottom:6px;">${d.count}</div>
        <div style="height:${h}px;background:${tone};border-radius:3px 3px 0 0;font-size:0;line-height:0;">&nbsp;</div>
        <div class="cw-soft" style="font:600 10px/1 ${BODY};color:${C.soft};padding-top:7px;">${escapeHtml(d.label)}</div>
      </td>`;
  }).join('');
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" aria-label="${escapeHtml(unit)} by day">
      <tr>${cols}</tr>
    </table>`;
}

function weekBand(summary: DigestSummary): string {
  if (summary.quiet || summary.total === 0) return '';

  // ── The mix, as one bar ───────────────────────────────────────────────────
  // Percentages are rounded, and rounding does not sum to 100. The remainder
  // goes to the largest slice, where a percentage point is invisible, rather
  // than to the last one, where it can double a small segment's width.
  const mix = (() => {
    if (summary.byCategory.length === 0) return '';
    const parts = summary.byCategory.map((c) => ({
      ...c,
      // A single report out of 160 rounds to 0% and disappears from a bar it
      // belongs in. Four percent is the narrowest slice that still reads as a
      // slice at 490px, and the width it borrows comes off the largest.
      pct: Math.max(4, Math.round((c.count / summary.total) * 100)),
    }));
    const largest = parts.reduce((a, b) => (a.pct >= b.pct ? a : b));
    largest.pct += 100 - parts.reduce((n, c) => n + c.pct, 0);

    const segments = parts.map((c, i) => `
      <td style="width:${c.pct}%;background:${TONE[c.category]};height:9px;font-size:0;
                 line-height:0;${i < parts.length - 1 ? `border-right:2px solid ${C.card};` : ''}">&nbsp;</td>`).join('');

    // cw-legend flows the legend below 480px, where five categories across
    // cannot fit and would otherwise crush the labels.
    const legend = parts.map((c) => `
      <td style="padding:0 16px 0 0;vertical-align:middle;white-space:nowrap;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td width="9" style="width:9px;vertical-align:middle;">
              <div style="width:9px;height:9px;background:${TONE[c.category]};
                          border-radius:2px;font-size:0;line-height:0;">&nbsp;</div>
            </td>
            <td style="padding-left:7px;">
              <span class="cw-soft" style="font:400 12px/1.4 ${BODY};color:${C.soft};">
                ${escapeHtml(c.label)}
              </span>
              <span class="cw-ink" style="font:700 12px/1.4 ${BODY};color:${C.ink};">
                &nbsp;${c.count}
              </span>
            </td>
          </tr>
        </table>
      </td>`).join('');

    return `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
             style="border-radius:2px;overflow:hidden;">
        <tr>${segments}</tr>
      </table>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" class="cw-legend"
             style="padding-top:11px;">
        <tr>${legend}</tr>
      </table>`;
  })();

  return `
  <tr><td style="padding:22px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           class="cw-card" style="background:${C.card};border:1px solid ${C.line};border-radius:10px;">
      <tr><td style="padding:16px 18px 18px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="vertical-align:middle;">
              <div style="font:800 13px/1.2 ${BODY};color:${C.gold};">Day by day</div>
            </td>
            <td align="right" style="vertical-align:middle;">
              <div class="cw-soft" style="font:400 10.5px/1 ${BODY};color:${C.soft};">
                ${escapeHtml(dateRange(summary))}
              </div>
            </td>
          </tr>
        </table>
        <div style="height:16px;font-size:0;line-height:0;">&nbsp;</div>
        ${dayStrip(weekDays(summary), 'Reports')}
        <div style="height:18px;font-size:0;line-height:0;">&nbsp;</div>
        ${mix}
      </td></tr>
    </table>
  </td></tr>`;
}

const ANGLE_TONE = { gold: C.gold, bow: C.bow, coral: '#D2705C', soft: '#5C7699' } as const;

/** The small picture under an angle: a split bar, a walk, or a before/after. */
function angleVisual(angle: DigestAngle): string {
  const v = angle.visual;
  if (!v) return '';
  if (v.kind === 'segments') {
    const total = v.parts.reduce((n, p) => n + p.count, 0) || 1;
    const shown = v.parts.filter((p) => p.count > 0);
    const cells = shown.map((p, i) => `<td style="width:${Math.max(6, Math.round((p.count / total) * 100))}%;height:10px;background:${ANGLE_TONE[p.tone]};font-size:0;line-height:0;${i < shown.length - 1 ? `border-right:2px solid ${C.rail};` : ''}">&nbsp;</td>`).join('');
    const legend = v.parts.map((p) => `<td style="padding:0 14px 0 0;white-space:nowrap;"><span style="display:inline-block;width:8px;height:8px;background:${ANGLE_TONE[p.tone]};border-radius:2px;"></span><span class="cw-soft" style="font:400 11.5px/1.4 ${BODY};color:${C.soft};">&nbsp;${escapeHtml(p.label)}</span><span class="cw-ink" style="font:700 11.5px/1.4 ${BODY};color:${C.ink};">&nbsp;${p.count}</span></td>`).join('');
    return `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:16px;border-radius:3px;overflow:hidden;"><tr>${cells}</tr></table>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" class="cw-legend" style="padding-top:10px;"><tr>${legend}</tr></table>`;
  }
  if (v.kind === 'walk') {
    // A 20-minute walk is the far end of the ruler; anything past it pins there.
    const pct = Math.max(4, Math.min(100, Math.round((v.minutes / 20) * 100)));
    return `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:18px;">
        <tr>
          <td style="width:${pct}%;height:6px;background:${C.gold};font-size:0;line-height:0;border-radius:3px 0 0 3px;">&nbsp;</td>
          <td width="14" style="width:14px;"><div style="width:14px;height:14px;border-radius:50%;background:${C.gold};border:3px solid ${C.rail};font-size:0;line-height:0;">&nbsp;</div></td>
          <td style="height:6px;background:${C.line};font-size:0;line-height:0;border-radius:0 3px 3px 0;">&nbsp;</td>
        </tr>
      </table>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="padding-top:8px;">
        <tr>
          <td class="cw-soft" style="font:600 10.5px/1 ${BODY};color:${C.soft};">Home</td>
          <td align="right" class="cw-soft" style="font:600 10.5px/1 ${BODY};color:${C.soft};">20-min walk</td>
        </tr>
      </table>`;
  }
  const max = Math.max(1, v.before, v.after);
  const bar = (label: string, n: number, tone: string) => `
        <tr>
          <td width="84" class="cw-soft" style="width:84px;font:600 10.5px/1 ${BODY};color:${C.soft};padding:5px 0;">${escapeHtml(label)}</td>
          <td style="padding:5px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>
            <td style="width:${n ? Math.max(4, Math.round((n / max) * 100)) : 1}%;height:10px;background:${n ? tone : C.line};font-size:0;line-height:0;border-radius:2px;">&nbsp;</td><td style="font-size:0;line-height:0;">&nbsp;</td>
          </tr></table></td>
          <td width="34" align="right" class="cw-ink" style="width:34px;font:700 12px/1 ${BODY};color:${C.ink};">${n}</td>
        </tr>`;
  return `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:14px;">
        ${bar(v.beforeLabel, v.before, '#5C7699')}${bar(v.afterLabel, v.after, C.gold)}
      </table>`;
}

/**
 * The CW pick: the one angle on this reader's week worth leading with, and two
 * more in a line each. See src/lib/digestInsights.ts for how it is chosen.
 */
function angleBlock(summary: DigestSummary): string {
  const [lead, ...rest] = digestAngles(summary, 3);
  if (!lead) return '';
  const more = rest.map((a) => `
        <tr>
          <td width="18" style="width:18px;vertical-align:top;font:700 14px/1.5 ${BODY};color:${C.gold};">•</td>
          <td class="cw-body" style="padding:0 0 6px;font:400 13px/1.5 ${BODY};color:${C.body};"><strong class="cw-ink" style="color:${C.ink};">${escapeHtml(a.headline)}.</strong> ${escapeHtml(a.body)}</td>
        </tr>`).join('');
  return `
  <tr><td style="padding:24px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           class="cw-angle" style="background:${C.rail};border:1px solid ${C.line};border-radius:10px;">
      <tr><td style="padding:18px 20px 20px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td><span style="display:inline-block;padding:5px 9px;border-radius:999px;background:${C.gold};color:${C.buttonInk};font:700 10px/1 ${BODY};">CW pick</span></td>
            <td align="right" class="cw-soft" style="font:600 10.5px/1 ${BODY};color:${C.soft};">${escapeHtml(lead.kicker)}</td>
          </tr>
        </table>
        <div class="cw-ink" style="font:800 25px/1.12 ${DISPLAY};color:${C.ink};letter-spacing:-0.6px;padding-top:14px;">${escapeHtml(lead.headline)}</div>
        ${p(escapeHtml(lead.body), { top: 8, size: 14.5 })}
        ${angleVisual(lead)}
        ${more ? `
        <div style="height:1px;background:${C.line};font-size:0;line-height:0;margin:18px 0 12px;">&nbsp;</div>
        <div style="font:800 13px/1.2 ${BODY};color:${C.gold};padding-bottom:10px;">Also worth noticing</div>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${more}</table>` : ''}
      </td></tr>
    </table>
  </td></tr>`;
}

/** Plain-text version of the CW pick, so the text part says the same thing. */
function angleText(summary: DigestSummary): string[] {
  const [lead, ...rest] = digestAngles(summary, 3);
  if (!lead) return [];
  return [
    `CW PICK: ${lead.kicker.toUpperCase()}`,
    lead.headline,
    wrap(lead.body),
    ...rest.map((a) => wrap(`• ${a.headline}. ${a.body}`)),
    '',
  ];
}

/** Small caps heading above a block. Quiet, warm, not a system label. */
function heading(text: string): string {
  return `<div class="cw-ink" style="font:800 21px/1.15 ${DISPLAY};color:${C.ink};letter-spacing:-0.4px;padding-bottom:14px;">${escapeHtml(text)}</div>`;
}

function contributionInline(tokens: DigestInlineToken[]): string {
  return tokens.map((token) => {
    if (token.type === 'strong') return `<strong style="font-weight:700;color:${C.ink};">${escapeHtml(token.text)}</strong>`;
    if (token.type === 'link') return `<a href="${escapeHtml(token.url)}" style="color:${C.bow};font-weight:700;text-decoration:underline;">${escapeHtml(token.text)}</a>`;
    return escapeHtml(token.text).replace(/\n/g, '<br>');
  }).join('');
}

function contributionContent(body: string): string {
  return parseDigestBody(body).map((block, index) => {
    if (block.type === 'heading') {
      return `<div class="cw-ink" style="font:700 17px/1.35 ${DISPLAY};color:${C.ink};padding-top:${index ? 17 : 11}px;">${contributionInline(block.content)}</div>`;
    }
    if (block.type === 'quote') {
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:${index ? 15 : 11}px;"><tr><td width="3" style="width:3px;background:${C.gold};font-size:0;line-height:0;">&nbsp;</td><td class="cw-body" style="padding-left:13px;font:italic 400 14.5px/1.62 ${DISPLAY};color:${C.body};">${contributionInline(block.content)}</td></tr></table>`;
    }
    if (block.type === 'list') {
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:${index ? 13 : 10}px;">${block.items.map((item) => `<tr><td width="18" style="width:18px;vertical-align:top;font:700 15px/1.6 ${BODY};color:${C.gold};">•</td><td class="cw-body" style="padding:0 0 5px;font:400 14.5px/1.6 ${BODY};color:${C.body};">${contributionInline(item)}</td></tr>`).join('')}</table>`;
    }
    return p(contributionInline(block.content), { top: index === 0 ? 10 : 12, size: 14.5 });
  }).join('');
}

function contributionExtras(contribution: DigestContribution): string {
  const byline = contribution.byline?.trim()
    ? `<div class="cw-soft" style="font:600 12.5px/1.5 ${BODY};color:${C.soft};padding-top:15px;">${escapeHtml(contribution.byline.trim())}</div>`
    : '';
  const cta = contribution.ctaLabel?.trim() && contribution.ctaUrl?.trim()
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:17px;"><tr><td style="background:${C.button};border-radius:999px;"><a href="${escapeHtml(contribution.ctaUrl)}" style="display:inline-block;padding:11px 17px;font:700 13px/1 ${BODY};color:${C.buttonInk};text-decoration:none;">${escapeHtml(contribution.ctaLabel)}&nbsp;→</a></td></tr></table>`
    : '';
  return byline + cta;
}

/**
 * Optional editor-written note. It is deliberately the first content block.
 *
 * These are editorial formats inside the weekly template—not three competing
 * email templates. Their structures differ because each has a different job:
 * a neighbour note reads like a short team message, a news brief exposes its
 * edition metadata, and a personal story gets quieter letter-like treatment.
 */
function contributionBlock(contribution: DigestContribution | undefined): string {
  if (!contribution?.body.trim()) return '';
  const copy = CONTRIBUTION_STYLE_COPY[contribution.style];
  const title = contribution.headline.trim() || copy.label;
  const content = contributionContent(contribution.body);
  const extras = contributionExtras(contribution);

  if (contribution.style === 'news-brief') {
    return `
    <tr><td style="padding:22px 36px 0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
             class="cw-card cw-contribution-news-brief" style="background:${C.card};border:1px solid ${C.line};border-radius:3px;">
        <tr><td style="padding:16px 20px 18px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
            <tr>
              <td style="font:800 13px/1.2 ${BODY};color:${C.gold};">
                ${escapeHtml(copy.emailLabel)}
              </td>
              <td align="right" style="font:400 10.5px/1 ${BODY};color:${C.soft};">
                ${escapeHtml(contribution.weekKey)}
              </td>
            </tr>
          </table>
          <div class="cw-ink" style="font:700 20px/1.3 ${DISPLAY};color:${C.ink};padding-top:12px;">
            ${escapeHtml(title)}
          </div>
          ${content}${extras}
        </td></tr>
      </table>
    </td></tr>`;
  }

  if (contribution.style === 'personal-story') {
    return `
    <tr><td style="padding:25px 36px 0;">
      <div style="height:1px;background:${C.edge};font-size:0;line-height:0;">&nbsp;</div>
      <div class="cw-contribution-personal-story" style="padding:19px 4px 20px;">
        ${heading(copy.emailLabel)}
        <div class="cw-ink" style="font:700 23px/1.3 ${DISPLAY};color:${C.ink};max-width:430px;">
          ${escapeHtml(title)}
        </div>
        ${content}${extras || '<div class="cw-soft" style="font:600 12.5px/1.5 '+BODY+';color:'+C.soft+';padding-top:15px;">From your neighbours at CalgaryWatch</div>'}
      </div>
      <div style="height:1px;background:${C.edge};font-size:0;line-height:0;">&nbsp;</div>
    </td></tr>`;
  }

  return `
    <tr><td style="padding:22px 36px 0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
             class="cw-card cw-contribution-neighbour-note" style="background:${C.card};border:1px solid ${C.line};border-radius:6px;">
        <tr><td style="padding:19px 20px 20px;">
          ${heading(copy.emailLabel)}
          <div class="cw-ink" style="font:700 21px/1.3 ${DISPLAY};color:${C.ink};">
            ${escapeHtml(title)}
          </div>
          ${content}${extras}
        </td></tr>
      </table>
    </td></tr>`;
}

/**
 * The busiest communities, as a ranked bar list.
 *
 * Shown only on a city-wide digest, where it does the job the distance rail
 * does for everybody else: turns a number nobody can hold — 159 — into a shape
 * they can read in two seconds, and gives a reader with no saved location the
 * one thing they can still act on, which is recognising their own
 * neighbourhood in the list.
 *
 * The bar is a table cell with a width percentage rather than a graphic: it
 * renders in Outlook, needs no image, and cannot break.
 */
function topAreasBlock(summary: DigestSummary): string {
  if (summary.topAreas.length === 0) return '';
  const max = summary.topAreas[0].count || 1;
  const rows = summary.topAreas.map((area) => {
    const pct = Math.max(6, Math.round((area.count / max) * 100));
    return `
    <tr>
      <td style="padding:0 10px 7px 0;width:41%;">
        <span class="cw-body" style="font:400 12.5px/1.4 ${BODY};color:${C.body};">
          ${escapeHtml(area.name)}
        </span>
      </td>
      <td style="padding:0 8px 7px 0;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr><td style="width:${pct}%;background:${C.bow};height:7px;font-size:0;
                     line-height:0;border-radius:2px;">&nbsp;</td>
              <td style="font-size:0;line-height:0;">&nbsp;</td></tr>
        </table>
      </td>
      <td align="right" style="padding:0 0 7px 0;width:30px;">
        <span class="cw-ink" style="font:700 12px/1.4 ${BODY};color:${C.ink};">${area.count}</span>
      </td>
    </tr>`;
  }).join('');
  return `
  <tr><td style="padding:28px 36px 0;">
    ${heading(areasHeading(summary))}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
      ${rows}
    </table>
  </td></tr>`;
}

/**
 * A report, with its distance on the rail.
 *
 * The rail is the layout's one strong idea: a fixed-width column the eye reads
 * downward as a proximity ladder — 240 m, 620 m, 880 m, 1.0 km — before it
 * reads a single headline. How close it was is the question people open this
 * with. Somebody who gave us only a community name has no distance to show, so
 * their rail carries the weekday; it is never padded with a radius we did not
 * measure.
 */
function reportRow(item: ScoredIncident, origin: string, n: number): string {
  // The number matches the pin on the cover map, in the same category colour,
  // so the list and the map read as one thing. The distance sits on the right
  // in the display face: how close it was is the question people open with.
  const tone = PIN_TONE[item.incident.category];
  const old = Boolean(item.contextOnly);
  const distance = item.distanceM !== null ? formatDigestDistance(item.distanceM) : '';
  return `
  <tr><td style="padding-bottom:10px;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           class="cw-card" style="background:${C.card};border:1px solid ${C.line};border-radius:14px;">
      <tr>
        <td width="34" style="width:34px;padding:15px 0 15px 15px;vertical-align:top;">
          <div style="width:30px;height:30px;border-radius:50%;background:${old ? C.card : tone};border:2px solid ${tone};text-align:center;font:800 14px/30px ${BODY};color:${old ? tone : C.page};">${n}</div>
        </td>
        <td style="padding:14px 16px 15px 12px;vertical-align:top;">
          <a href="${escapeHtml(origin)}/map?i=${encodeURIComponent(item.incident.id)}"
             style="font:700 15.5px/1.38 ${DISPLAY};color:${C.ink};text-decoration:none;">${escapeHtml(item.incident.title)}</a>
          <div class="cw-soft" style="font:400 12.5px/1.45 ${BODY};color:${C.soft};padding-top:5px;">${distance ? `<strong class="cw-ink" style="color:${C.ink};font-weight:800;">${escapeHtml(distance)} away</strong> · ` : ''}${escapeHtml(itemSubtitle(item))}</div>
        </td>
      </tr>
    </table>
  </td></tr>`;
}

/** The report list, or nothing at all on a quiet week. */
function reportList(summary: DigestSummary, origin: string): string {
  if (summary.highlights.length === 0) return '';
  return `
  <tr><td style="padding:30px 36px 0;">
    ${heading(listHeading(summary))}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
      ${summary.highlights.map((i, n) => reportRow(i, origin, n + 1)).join('')}
    </table>
    ${summary.total > summary.currentHighlightCount
      ? p(`${summary.total - summary.currentHighlightCount} more from this week are on the map.`,
          { top: 10, color: C.soft, size: 13 })
      : ''}
  </td></tr>`;
}

/**
 * Table-and-padding button: the shape Outlook renders correctly.
 *
 * One filled button, and one plain link under it. The button is what the week
 * was about; the link is the other half of the product, and it is the reason
 * there is anything to send next Monday. A map fed only by official feeds is a
 * feed reader — the reports from neighbours are what makes it worth opening,
 * and this is the only moment in the week when somebody is already thinking
 * about what happened on their block.
 *
 * It is deliberately not a second button. Two buttons of equal weight is how a
 * reader ends up choosing neither.
 */
function cta(origin: string, label: string): string {
  return `
  <tr><td style="padding:24px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="background:${C.button};border-radius:999px;">
        <a href="${escapeHtml(origin)}/map"
           style="display:inline-block;padding:16px 28px;font:800 15px/1 ${BODY};
                  color:${C.buttonInk};text-decoration:none;">
          ${escapeHtml(label)}&nbsp;→
        </a>
      </td></tr>
    </table>
    <div class="cw-soft" style="font:400 12.5px/1.5 ${BODY};color:${C.soft};padding-top:13px;">
      Something happen on your block?
      <a href="${escapeHtml(origin)}/map" style="color:${C.bow};text-decoration:none;
         font-weight:700;">Add a report&nbsp;→</a>
    </div>
  </td></tr>`;
}

/**
 * CASL footer.
 *
 * Sender identity, a real mailing address and a working unsubscribe are legal
 * requirements, not design elements — nothing here is safe to trim for
 * tidiness. The unsubscribe is styled to be found rather than hidden in grey: a
 * link somebody cannot see is what makes them press the spam button instead,
 * and that costs far more than the unsubscribe would have.
 */
function footer(unsubscribeUrl: string, branding: DigestBranding, adminPreview = false, reason?: string): string {
  if (adminPreview) {
    return `
    <tr><td style="padding:16px 36px 30px;">
      ${p(`Internal preview for CalgaryWatch administrators. This test was generated from the email planner and was not sent to subscribers.`, { top: 4, color: C.soft, size: 12 })}
      ${p(`<a href="${escapeHtml(branding.origin)}/admin" style="color:${C.bow};font-weight:700;text-decoration:underline;">Open the email planner</a>`, { top: 13, color: C.soft, size: 12 })}
    </td></tr>`;
  }
  return `
  <tr><td style="padding:16px 36px 30px;">
    ${p(reason ? escapeHtml(reason) : `You're getting this because you turned on the Monday brief on CalgaryWatch. `
      + `It's built from your saved area and public reports on the map, nothing else. `
      + `Change what you get any time on <a href="${escapeHtml(branding.origin)}/plans" style="color:${C.bow};text-decoration:none;">Your CalgaryWatch</a>.`, { top: 4, color: C.soft, size: 12 })}
    ${p(`<strong style="color:${C.body};">${escapeHtml(branding.senderName)}</strong><br>`
      + `${escapeHtml(branding.mailingAddress)}<br>`
      + `<a href="mailto:${escapeHtml(branding.supportEmail)}" `
      + `style="color:${C.bow};text-decoration:none;">${escapeHtml(branding.supportEmail)}</a>`,
      { top: 15, color: C.soft, size: 12 })}
    ${p(`<a href="${escapeHtml(unsubscribeUrl)}" style="color:${C.bow};font-weight:700;`
      + `text-decoration:underline;">Unsubscribe</a>`
      + `<span style="color:${C.soft};">&nbsp;&nbsp;·&nbsp;&nbsp;</span>`
      + `<a href="${escapeHtml(branding.origin)}/privacy" style="color:${C.bow};`
      + `text-decoration:none;">Privacy</a>`, { top: 15, color: C.soft, size: 12 })}
  </td></tr>`;
}

/**
 * The one line asking somebody to tell us where they live.
 *
 * Only rendered for an account with no location at all — never for somebody
 * whose neighbourhood simply had a quiet week, who would read it as being
 * blamed for our empty list. Set apart from the body so it is clearly an aside
 * rather than part of the week's news.
 */
function locationPromptBlock(summary: DigestSummary, origin = 'https://calgarywatch.ca'): string {
  const prompt = locationPrompt(summary);
  if (!prompt) return '';
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
         class="cw-card cw-make-it-yours" style="background:${C.card};border:1px solid ${C.line};border-radius:10px;margin-top:18px;">
    <tr><td height="4" style="height:4px;background:${C.bow};font-size:0;line-height:0;border-radius:10px 10px 0 0;">&nbsp;</td></tr>
    <tr><td style="padding:16px 18px 18px;">
      <div style="font:700 10.5px/1 ${BODY};color:${C.bow};">Make it yours</div>
      <div class="cw-ink" style="font:800 19px/1.25 ${DISPLAY};color:${C.ink};padding-top:9px;">Next Monday could be about your blocks</div>
      <div class="cw-body" style="font:400 13.5px/1.55 ${BODY};color:${C.body};padding-top:6px;">${escapeHtml(prompt)}</div>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;">
        <tr><td style="background:${C.button};border-radius:999px;">
          <a href="${escapeHtml(origin)}/plans#area" style="display:inline-block;padding:11px 18px;font:700 13px/1 ${BODY};color:${C.buttonInk};text-decoration:none;">Add your neighbourhood&nbsp;→</a>
        </td></tr>
      </table>
    </td></tr>
  </table>`;
}

/**
 * How the map is fed, as three illustrated steps.
 *
 * A table rather than stacked blocks so the three read as one row on a desktop
 * client and stack cleanly on a phone. The icons are decorative — every step
 * carries its own words — so their alt text is empty and a reader with images
 * off loses nothing but the drawing.
 */
function processRow(): string {
  const icons = [CID.stepSignal, CID.stepCommunity, CID.stepMegaphone];
  const cells = WELCOME.steps.map((step, i) => `
    <td width="33%" class="cw-step" style="width:33.33%;padding:0 7px;vertical-align:top;text-align:center;">
      <img src="cid:${icons[i]}" width="44" height="44" alt=""
           style="display:block;margin:0 auto 10px;width:44px;height:44px;border:0;">
      <div class="cw-ink" style="font:700 12.5px/1.3 ${BODY};color:${C.ink};">
        ${escapeHtml(step.title)}
      </div>
      <div class="cw-soft" style="font:400 11.5px/1.5 ${BODY};color:${C.soft};padding-top:5px;">
        ${escapeHtml(step.body)}
      </div>
    </td>`).join('');
  return `
  <tr><td style="padding:28px 29px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="cw-stack">
      <tr>${cells}</tr>
    </table>
  </td></tr>`;
}

/**
 * The Bow emblem, under the sign-off, where a seal would sit.
 *
 * Small and centred. It closes the letter rather than decorating it, which is
 * why it appears once and only in the message that is actually a letter.
 */
function emblem(): string {
  return `
  <tr><td style="padding:26px 36px 0;" align="center">
    <img src="cid:${CID.emblem}" width="52" height="52" alt=""
         style="display:block;width:52px;height:52px;border:0;">
  </td></tr>`;
}

/** The document shell. Both emails are the same page with a different middle. */
function shell(options: {
  title: string; preheader: string; inner: string;
}): string {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${escapeHtml(options.title)}</title>
<style>
  /*
   * Dark mode, handled rather than suffered.
   *
   * Declaring "light only" does not stop Gmail: it inverts the page anyway,
   * and because it leaves transparent PNGs alone, the letterhead ended up at
   * 1.06:1 against its own background and disappeared. Two fixes, because no
   * single one covers every client:
   *
   *   1. The artwork is tinted brand gold, which holds contrast on sandstone
   *      AND on a dark ground — so even a client that force-inverts and
   *      ignores everything below still shows a readable letterhead.
   *   2. These rules, for the clients that do honour prefers-color-scheme
   *      (Apple Mail, Outlook.com, Thunderbird), so they get a designed dark
   *      version instead of an automatic approximation.
   *
   * !important is required: everything else in this document is an inline
   * style, and inline styles otherwise win.
   */
  /*
   * Narrow screens.
   *
   * The distance rail is a fixed 76px column. On a 600px client that is a
   * gutter; on a 360px phone it is a fifth of the screen, and it squeezed
   * "Water main break — expect low pressure until Thursday afternoon" into six
   * lines. The three process icons had the same problem in thirds.
   *
   * Both stack below 480px: the rail becomes a slim label above its headline,
   * and the steps become full-width rows. Outlook on Windows ignores media
   * queries entirely, which is fine — it is never 360px wide.
   */
  @media only screen and (max-width: 480px) {
    .cw-stack, .cw-stack > tbody > tr, .cw-stack td {
      display: block !important;
      width: 100% !important;
      /* Without this the cell's own padding is added to a full-width box and
         the text runs out past the card border it is supposed to sit inside. */
      box-sizing: border-box !important;
    }
    .cw-rail {
      border-right: 0 !important;
      border-bottom: 1px solid #22406C !important;
      text-align: left !important;
      padding: 8px 14px !important;
    }
    .cw-edge { height: 3px !important; padding: 0 !important; }
    /* The legend flows instead of stacking: five categories down the page is a
       list, and the point of a legend is that it reads as one object. The
       child combinator matters: cw-stack uses a plain descendant td, which
       reaches into the swatch tables and puts every dot on its own line. */
    .cw-legend > tbody > tr > td {
      display: inline-block !important;
      padding: 0 15px 7px 0 !important;
    }
    /* The chip drops under the count rather than crushing the ring label into
       three lines next to it. */
    .cw-count > tbody > tr > td {
      display: block !important;
      width: 100% !important;
      text-align: left !important;
    }
    .cw-count > tbody > tr > td + td { padding-top: 13px !important; }
    .cw-step { padding: 0 0 18px 0 !important; }
    .cw-tile { padding: 0 3px !important; }
    .cw-tile-in { padding: 11px 9px 12px !important; }
    .cw-tile-n { font-size: 28px !important; }
    .cw-tile-l { font-size: 9px !important; letter-spacing: .4px !important; }
    .cw-tile-s { font-size: 10.5px !important; }
    .cw-step img { margin-bottom: 6px !important; }
    /* Covers: the figure drops under the title, left-aligned, so a long
       area name keeps the full width instead of wrapping beside a 64px digit. */
    .cw-cover-fig { text-align: left !important; padding: 0 24px 22px !important; border-radius: 0 0 14px 14px !important; }
    .cw-hero-pick-title { font-size: 20px !important; }
  }

  /*
   * The page is already dark, so there is no dark variant to switch to.
   * These rules exist for the opposite case: a client that decides to render a
   * dark email on a light ground would otherwise put cream type on white. They
   * restate the surfaces so the message survives that too — and they restate
   * them in the same values the marks are plated with, so a repainted page
   * still meets the artwork at its own edge.
   */
  @media (prefers-color-scheme: light) {
    .cw-page, .cw-shell { background: #06162F !important; }
    .cw-angle { background: #15305A !important; border-color: #22406C !important; }
    .cw-card { background: #0E2242 !important; border-color: #22406C !important; }
    .cw-rail { background: #15305A !important; border-color: #22406C !important; }
    .cw-ink, .cw-ink a { color: #F2EFE8 !important; }
    .cw-soft { color: #9DB2C9 !important; }
    .cw-body { color: #C9D6E4 !important; }
    .cw-hair { background: #22406C !important; }
  }
</style>
</head>
<body class="cw-page" style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;">
<!-- Preheader: the grey line an inbox shows beside the subject. Hidden in the
     message itself so it is not repeated at the top of the page. -->
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">
  ${escapeHtml(options.preheader)}
</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
       class="cw-page" style="background:${C.page};">
<tr><td align="center" style="padding:26px 12px 32px;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${SHELL_W}"
         class="cw-shell" style="width:100%;max-width:${SHELL_W}px;background:${C.page};">
    ${options.inner}
  </table>
</td></tr>
</table>
</body></html>`;
}

export function renderDigestHtml(options: {
  summary: DigestSummary;
  displayName?: string;
  unsubscribeUrl: string;
  branding: DigestBranding;
  contribution?: DigestContribution;
  adminPreview?: boolean;
  /** Not on the Thursday list: offer it once at the bottom. */
  offerThursday?: boolean;
  /** Topics the reader limited their Monday email to; empty = everything. */
  categories?: readonly IncidentCategory[];
  /** Per-reader cover art (posters.tsx); the HTML cover when absent. */
  poster?: Poster | null;
}): string {
  const { summary, unsubscribeUrl, branding } = options;
  const poster = options.poster ?? null;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const name = firstName(options.displayName);
  const contribution = contributionAppliesToScope(options.contribution, summary.scope)
    ? options.contribution
    : undefined;

  return shell({
    title: digestSubject(summary),
    preheader: contribution?.preheader?.trim() || leadParagraph(summary),
    inner: `
    ${masthead(dateRange(summary), 'Monday brief', Boolean(poster))}
    ${poster ? posterBlock(poster, `${origin}/map`) : mondayCover(summary)}
    ${contributionBlock(contribution)}
    <tr><td style="padding:26px 36px 0;">
      ${salutation(name, summary.until)}
      ${p(escapeHtml(leadParagraph(summary)), { top: 12 })}
      ${categoryLine(options.categories, origin)}
      ${locationPromptBlock(summary, origin)}
    </td></tr>
    ${poster ? '' : weekBand(summary)}
    ${angleBlock(summary)}
    ${poster ? '' : topAreasBlock(summary)}
    ${reportList(summary, origin)}
    ${cta(origin, summary.quiet ? CTA_LABEL_QUIET : CTA_LABEL)}
    ${options.offerThursday ? crossPromoHtml(origin, 'thursday') : ''}
    ${skylineRule()}
    ${footer(unsubscribeUrl, branding, options.adminPreview)}`,
  });
}

/**
 * How this reader's Mondays are set up, as a checklist.
 *
 * The welcome used to explain the product to everybody the same way. What a
 * new subscriber actually needs to know is what *their* email will be: about
 * their blocks or the whole city, every topic or a few, Thursday picks or not.
 * Each row says what is set, and anything unset carries the one link that
 * fixes it, so nobody has to find a settings page to make the next one better.
 */
function setupChecklist(summary: DigestSummary, origin: string, offerThursday: boolean): string {
  const area = summary.areaName && summary.areaName !== 'your area' ? displayAreaName(summary.areaName) : '';
  const link = (href: string, label: string) => ` <a href="${escapeHtml(origin)}${href}" style="color:${C.bow};font-weight:700;text-decoration:none;">${label}&nbsp;→</a>`;
  const rows: Array<{ done: boolean; title: string; body: string }> = [
    summary.needsLocation
      ? { done: false, title: 'Your area', body: `Not set yet, so your Mondays cover all of Calgary.${link('/plans#area', 'Add your neighbourhood')}` }
      : { done: true, title: area ? `Your area: ${escapeHtml(area)}` : 'Your area', body: summary.scope === 'home' ? 'Reports within a walk, 3 km and 10 km of home, closest first.' : summary.scope === 'community' ? `Reports named in ${escapeHtml(area || 'your community')}, newest first.` : 'Your area was quiet, so this first one widens to the city.' },
    { done: true, title: 'Every Monday, 9 a.m.', body: 'Quiet weeks get sent too, because knowing nothing happened is useful.' },
    { done: true, title: 'Every topic', body: `Crime, traffic, infrastructure and weather.${link('/map?settings=alerts', 'Narrow it')}` },
    offerThursday
      ? { done: false, title: 'Thursday picks', body: `Off. Weekend picks for what you’re into, near home first.${link('/plans?email=thursday#emails', 'Add them')}` }
      : { done: true, title: 'Thursday picks', body: 'On. This email is your hello for both, so nothing extra comes Thursday. From next Monday, one email carries your week and your picks.' },
  ];
  const cells = rows.map((r) => `
      <tr>
        <td width="34" style="width:34px;vertical-align:top;padding:2px 0 14px;">
          ${r.done
            ? `<div style="width:24px;height:24px;border-radius:50%;background:${C.gold};text-align:center;font:800 13px/24px ${BODY};color:${C.buttonInk};">✓</div>`
            : `<div style="width:20px;height:20px;border-radius:50%;border:2px solid ${C.bow};text-align:center;font:800 14px/20px ${BODY};color:${C.bow};">+</div>`}
        </td>
        <td style="vertical-align:top;padding:0 0 14px;">
          <div class="cw-ink" style="font:700 14.5px/1.35 ${DISPLAY};color:${C.ink};">${r.title}</div>
          <div class="cw-soft" style="font:400 12.5px/1.5 ${BODY};color:${C.soft};padding-top:3px;">${r.body}</div>
        </td>
      </tr>`).join('');
  return `
  <tr><td style="padding:26px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           class="cw-card cw-setup" style="background:${C.card};border:1px solid ${C.line};border-radius:10px;">
      <tr><td style="padding:18px 20px 6px;">
        ${heading('How your Mondays are set up')}
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${cells}</table>
      </td></tr>
    </table>
  </td></tr>`;
}

/**
 * The first email, sent once.
 *
 * Same shell and same digest underneath, so nobody has to learn a second
 * format — but it opens with a note explaining who this is and what will
 * arrive, and closes by asking what people want from it. A digest arriving
 * cold from a half-remembered signup is indistinguishable from spam; this is
 * the message that makes the next twelve months of them welcome.
 */
export function renderWelcomeHtml(options: {
  summary: DigestSummary;
  displayName?: string;
  unsubscribeUrl: string;
  branding: DigestBranding;
  /** Not on the Thursday list: offer it once at the bottom. */
  offerThursday?: boolean;
}): string {
  const { summary, unsubscribeUrl, branding } = options;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const name = firstName(options.displayName);

  const note = WELCOME.paragraphs
    .map((text, i) => p(escapeHtml(text), { top: i === 0 ? 13 : 14 }))
    .join('');

  return shell({
    title: WELCOME.subject,
    preheader: WELCOME.paragraphs[0],
    inner: `
    ${masthead(dateRange(summary), 'Welcome')}
    ${cover({
      tone: 'welcome',
      eyebrow: `Your first Monday · ${editionNo(summary.weekKey)}`,
      title: 'Welcome to the Monday brief',
      sub: summary.needsLocation
        ? 'One short email a week about what happened around Calgary.'
        : `One short email a week about what happened around ${summary.areaName && summary.areaName !== 'your area' ? displayAreaName(summary.areaName) : 'home'}.`,
    })}
    <tr><td style="padding:26px 36px 0;">
      ${salutation(name, summary.until)}
      <!-- Why it arrived, in the first line rather than the small print.
           Somebody who does not remember signing up reaches for the spam
           button long before they reach the footer. -->
      <div class="cw-soft" style="font:400 12.5px/1.5 ${BODY};color:${C.soft};padding-top:11px;">
        ${escapeHtml(WELCOME.reason)}
      </div>
      ${note}
    </td></tr>
    ${setupChecklist(summary, origin, Boolean(options.offerThursday))}
    ${processRow()}

    <!-- The ask. Boxed so it reads as a question and not as another paragraph
         somebody can skim past — it is the only thing in the message that
         wants something back. -->
    <tr><td style="padding:26px 36px 0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
             class="cw-card" style="background:${C.card};border:1px solid ${C.line};
                    border-left:3px solid ${C.bow};border-radius:3px;">
        <tr><td style="padding:18px 20px;">
          ${heading(WELCOME.askHeading)}
          ${p(escapeHtml(WELCOME.ask), { top: 0, color: C.body, size: 14.5 })}
        </td></tr>
      </table>
      ${p(escapeHtml(WELCOME.thanks), { top: 18 })}
      ${p(`<span style="font:700 15.5px/1.5 ${DISPLAY};color:${C.ink};">— `
        + `${escapeHtml(WELCOME.signOff)}</span><br>`
        + `<span style="color:${C.soft};font-size:13px;">${escapeHtml(WELCOME.signOffRole)}</span>`,
        { top: 10 })}
    </td></tr>
    ${emblem()}

    <tr><td style="padding:32px 36px 0;">
      <div style="height:1px;background:${C.edge};font-size:0;line-height:0;">&nbsp;</div>
      ${p(escapeHtml(WELCOME.sampleIntro), { top: 20, color: C.soft, size: 13.5 })}
    </td></tr>
    ${mondayCover(summary, 'Sample')}
    <tr><td style="padding:18px 36px 0;">
      ${p(escapeHtml(leadParagraph(summary)), { top: 0 })}
    </td></tr>
    ${weekBand(summary)}
    ${angleBlock(summary)}
    ${topAreasBlock(summary)}
    ${reportList(summary, origin)}
    ${cta(origin, summary.quiet ? CTA_LABEL_QUIET : CTA_LABEL)}
    ${options.offerThursday ? crossPromoHtml(origin, 'thursday') : ''}
    ${skylineRule()}
    ${footer(unsubscribeUrl, branding)}`,
  });
}

// ── Plain text ──────────────────────────────────────────────────────────────

export function renderDigestText(options: {
  summary: DigestSummary;
  displayName?: string;
  unsubscribeUrl: string;
  branding: DigestBranding;
  contribution?: DigestContribution;
  adminPreview?: boolean;
  /** Not on the Thursday list: offer it once at the bottom. */
  offerThursday?: boolean;
  /** Topics the reader limited their Monday email to; empty = everything. */
  categories?: readonly IncidentCategory[];
}): string {
  const { summary, unsubscribeUrl, branding } = options;
  assertBrandingComplete(branding);
  const name = firstName(options.displayName);
  const delta = deltaSentence(summary);
  const shownContribution = contributionAppliesToScope(options.contribution, summary.scope)
    ? options.contribution
    : undefined;

  const lines: string[] = [
    'CALGARY WATCH — WEEKLY BRIEF',
    `${summary.weekKey}  ·  ${dateRange(summary)}`,
    summary.areaName.toUpperCase(),
    '',
  ];

  if (shownContribution?.body.trim()) {
    const contribution = shownContribution;
    lines.push(
      CONTRIBUTION_STYLE_COPY[contribution.style].emailLabel.toUpperCase(),
      contribution.headline.trim() || CONTRIBUTION_STYLE_COPY[contribution.style].label,
      '',
      wrap(digestBodyPlainText(contribution.body.trim())),
      ...(contribution.byline?.trim() ? ['', contribution.byline.trim()] : []),
      ...(contribution.ctaLabel?.trim() && contribution.ctaUrl?.trim()
        ? ['', `${contribution.ctaLabel.trim()}: ${contribution.ctaUrl.trim()}`]
        : []),
      '',
      '--------------------------------------------------------------',
      '',
    );
  }

  lines.push(`${greeting(summary.until)}, ${name}.`, mondaySubline(summary), '');
  const topics = categoriesNote((options.categories ?? []).map((c) => DIGEST_CATEGORY_LABEL[c]).filter(Boolean));
  if (topics) lines.push(topics, '');
  lines.push(...angleText(summary));

  if (summary.quiet) {
    lines.push(
      'A quiet week.',
      `Nothing was reported ${summary.ringLabel}. That is worth knowing too.`,
    );
    if (summary.highlights.length > 0) {
      lines.push('', listHeading(summary).toUpperCase(), '');
      for (const item of summary.highlights) {
        const rail = (item.distanceM !== null
          ? formatDigestDistance(item.distanceM)
          : dayShort(item.incident.timestamp)).padEnd(9);
        lines.push(`${rail}${item.incident.title}`, `${' '.repeat(9)}${itemSubtitle(item)}`, '');
      }
    }
  } else {
    lines.push(
      `${summary.total} ${summary.total === 1 ? 'report' : 'reports'} ${summary.ringLabel}.`,
    );
    if (delta) lines.push(delta);
    lines.push(
      '',
      summary.byCategory.map((c) => `${c.count} ${DIGEST_CATEGORY_LABEL[c.category].toLowerCase()}`).join('  ·  '),
      '',
      listHeading(summary).toUpperCase(),
      '',
    );
    for (const item of summary.highlights) {
      // The rail, kept as a left column so the text part scans the same way.
      const rail = (item.distanceM !== null
        ? formatDigestDistance(item.distanceM)
        : dayShort(item.incident.timestamp)).padEnd(9);
      lines.push(`${rail}${item.incident.title}`, `${' '.repeat(9)}${itemSubtitle(item)}`, '');
    }
    if (summary.total > summary.currentHighlightCount) {
      lines.push(`${summary.total - summary.currentHighlightCount} more from this week on the map.`, '');
    }
  }

  if (options.adminPreview) {
    lines.push(
      '',
      `See it on the map: ${branding.origin}/map`,
      '',
      '--------------------------------------------------------------',
      'Internal preview for CalgaryWatch administrators.',
      'This test was not sent to subscribers.',
      `Open the email planner: ${branding.origin}/admin`,
    );
    return lines.join('\n');
  }

  lines.push(
    '',
    `See it on the map: ${branding.origin}/map`,
    '',
    ...(options.offerThursday ? crossPromoText(branding.origin, 'thursday') : []),
    '--------------------------------------------------------------',
    'You are getting this because you turned on the Monday brief on',
    'CalgaryWatch. It is built only from your saved area and public',
    `reports on the map. Change what you get: ${branding.origin}/plans`,
    '',
    branding.senderName,
    branding.mailingAddress,
    branding.supportEmail,
    '',
    `Unsubscribe: ${unsubscribeUrl}`,
    `Privacy: ${branding.origin}/privacy`,
  );
  return lines.join('\n');
}

/**
 * The welcome, as plain text.
 *
 * Kept in step with the HTML by construction: both read the same strings from
 * copy.ts, so a wording change lands in both parts or neither. A message whose
 * text alternative says something different from its HTML is worse than one
 * with no alternative at all.
 */
export function renderWelcomeText(options: {
  summary: DigestSummary;
  displayName?: string;
  unsubscribeUrl: string;
  branding: DigestBranding;
  /** Not on the Thursday list: offer it once at the bottom. */
  offerThursday?: boolean;
}): string {
  const { summary, unsubscribeUrl, branding } = options;
  assertBrandingComplete(branding);
  const name = firstName(options.displayName);

  const lines: string[] = [
    'CALGARY WATCH',
    dateRange(summary),
    '',
    `${greeting(summary.until)}, ${name}.`,
    '',
    ...WELCOME.paragraphs.flatMap((text) => [wrap(text), '']),
    WELCOME.askHeading.toUpperCase(),
    wrap(WELCOME.ask),
    '',
    WELCOME.thanks,
    '',
    `— ${WELCOME.signOff}`,
    WELCOME.signOffRole,
    '',
    '--------------------------------------------------------------',
    '',
    WELCOME.sampleIntro,
    '',
    wrap(leadParagraph(summary)),
  ];

  if (!summary.quiet || summary.highlights.length > 0) {
    lines.push(
      '',
      summary.byCategory
        .map((c) => `${c.count} ${DIGEST_CATEGORY_LABEL[c.category].toLowerCase()}`)
        .join('  ·  '),
      '',
      listHeading(summary).toUpperCase(),
      '',
    );
    for (const item of summary.highlights) {
      const rail = (item.distanceM !== null
        ? formatDigestDistance(item.distanceM)
        : dayShort(item.incident.timestamp)).padEnd(9);
      lines.push(`${rail}${item.incident.title}`, `${' '.repeat(9)}${itemSubtitle(item)}`, '');
    }
    if (summary.total > summary.currentHighlightCount) {
      lines.push(`${summary.total - summary.currentHighlightCount} more from this week are on the map.`, '');
    }
  }

  lines.push(
    '',
    `${CTA_LABEL}: ${branding.origin}/map`,
    '',
    ...(options.offerThursday ? crossPromoText(branding.origin, 'thursday') : []),
    '--------------------------------------------------------------',
    "You're getting this because you turned on the Monday brief on",
    `CalgaryWatch. Change what you get: ${branding.origin}/plans`,
    '',
    branding.senderName,
    branding.mailingAddress,
    branding.supportEmail,
    '',
    `Unsubscribe: ${unsubscribeUrl}`,
    `Privacy: ${branding.origin}/privacy`,
  );
  return lines.join('\n');
}

/** Hard-wraps a paragraph at 62 columns, the width the text part is set to. */
function wrap(text: string, width = 62): string {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (line && (line + ' ' + word).length > width) { out.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out.join('\n');
}

// ── Thursday events email ───────────────────────────────────────────────────
//
// The same letter as the Monday digest: same masthead, same navy page, same
// CASL footer. Only the middle differs, and the footer says which list this is
// so nobody confuses the two when deciding what to keep.

const EVENTS_REASON = "You're getting this because you asked for Thursday event picks on your "
  + 'CalgaryWatch plans page. They are chosen from your interests and saved area, nothing else. '
  + 'The Monday neighbourhood email is a separate list.';

function eventRow(item: PickItem, origin: string): string {
  const sub = [item.venue || item.neighbourhood, pickDistance(item.distanceM), item.free ? 'Free' : null]
    .filter(Boolean).join(' · ');
  const tags = item.matched.filter((m) => m !== 'free').slice(0, 2).map((m) => interestLabel(m));
  // A ticket: the stub carries the date set large, a perforation, then the
  // show. Reads as "an event" at a glance, before a word is read.
  const start = Date.parse(item.start);
  const when = (opts: Intl.DateTimeFormatOptions) => fmt(start, opts);
  const time = pickWhen(item.start).split(' · ')[1] ?? '';
  return `
  <tr><td style="padding-bottom:10px;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           class="cw-card" style="background:${C.card};border:1px solid ${C.line};border-radius:14px;">
      <tr>
        <td width="74" class="cw-stub" style="width:74px;background:${C.rail};border-right:2px dashed ${C.edge};border-radius:14px 0 0 14px;
                   padding:14px 4px;text-align:center;vertical-align:middle;">
          <div style="font:800 12px/1 ${BODY};color:${C.gold};">${escapeHtml(when({ weekday: 'short' }))}</div>
          <div class="cw-ink" style="font:800 34px/1 ${DISPLAY};color:${C.ink};letter-spacing:-1px;padding-top:4px;">${escapeHtml(when({ day: 'numeric' }))}</div>
          <div class="cw-soft" style="font:600 11.5px/1.2 ${BODY};color:${C.soft};padding-top:4px;">${escapeHtml(when({ month: 'short' }))}${time ? `<br>${escapeHtml(time)}` : ''}</div>
        </td>
        <td style="padding:15px 16px;vertical-align:middle;">
          <a href="${escapeHtml(origin)}${escapeHtml(item.path)}"
             style="font:700 15.5px/1.38 ${DISPLAY};color:${C.ink};text-decoration:none;">${escapeHtml(item.title)}</a>
          ${sub ? `<div class="cw-soft" style="font:400 12.5px/1.45 ${BODY};color:${C.soft};padding-top:5px;">${escapeHtml(sub)}</div>` : ''}
          ${tags.length ? `<div style="padding-top:8px;">${tags.map((t) => `<span style="display:inline-block;margin:0 5px 0 0;padding:4px 9px;border-radius:999px;background:${C.rail};font:700 11px/1.2 ${BODY};color:${C.bow};">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
          ${item.lineup?.summary ? `<div class="cw-body" style="font:400 12.5px/1.45 ${BODY};color:${C.body};padding-top:6px;">${escapeHtml(item.lineup.summary)}</div>` : ''}
          ${item.lineup?.note ? `<div style="font:italic 400 12.5px/1.45 ${BODY};color:${C.bow};padding-top:4px;">“${escapeHtml(item.lineup.note.slice(0, 180))}”</div>` : ''}
        </td>
      </tr>
    </table>
  </td></tr>`;
}

function eventSection(title: string, items: PickItem[], origin: string): string {
  if (!items.length) return '';
  return `
  <tr><td style="padding:30px 36px 0;">
    ${heading(title)}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
      ${items.map((i) => eventRow(i, origin)).join('')}
    </table>
  </td></tr>`;
}

function plansButton(origin: string, reminderDay = 'Thursday'): string {
  return `
  <tr><td style="padding:24px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="background:${C.button};border-radius:999px;">
        <a href="${escapeHtml(origin)}/plans"
           style="display:inline-block;padding:16px 28px;font:800 15px/1 ${BODY};color:${C.buttonInk};text-decoration:none;">
          See all your plans&nbsp;→
        </a>
      </td></tr>
    </table>
    <div class="cw-soft" style="font:400 12.5px/1.5 ${BODY};color:${C.soft};padding-top:13px;">
      Tap “I’m going” on any event to get a reminder here next ${reminderDay}.
      <a href="${escapeHtml(origin)}/plans" style="color:${C.bow};text-decoration:none;font-weight:700;">Change your interests&nbsp;→</a>
    </div>
  </td></tr>`;
}

/**
 * The first pick, given a cover of its own.
 *
 * A list of eight equal rows asks the reader to do the choosing. The top pick
 * is the one the ranking is most sure of, so it is set large with its reasons
 * spelled out, and the rest follow as the usual rows.
 */
function heroPick(item: PickItem, origin: string, label = 'CW pick of the week', onPoster = false): string {
  if (onPoster) {
    // The cover already shows the ticket; this is the bit the art can't hold.
    return `
  <tr><td style="padding:22px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           class="cw-card" style="background:${C.card};border:1px solid ${C.line};border-radius:14px;">
      <tr><td style="padding:18px 20px 20px;">
        <div style="font:800 13px/1.2 ${BODY};color:${C.gold};">${escapeHtml(label)} · ${escapeHtml(pickWhen(item.start))}</div>
        <a href="${escapeHtml(origin)}${escapeHtml(item.path)}" class="cw-hero-pick-title"
           style="display:block;font:800 22px/1.15 ${DISPLAY};color:${C.ink};text-decoration:none;letter-spacing:-0.4px;padding-top:8px;">${escapeHtml(item.title)}</a>
        ${item.summary ? p(escapeHtml(item.summary.slice(0, 220)), { top: 8, size: 14 }) : ''}
        ${item.lineup?.summary ? p(escapeHtml(item.lineup.summary), { top: 8, size: 13.5 }) : ''}
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;">
          <tr><td style="background:${C.button};border-radius:999px;">
            <a href="${escapeHtml(origin)}${escapeHtml(item.path)}" style="display:inline-block;padding:12px 20px;font:800 13.5px/1 ${BODY};color:${C.buttonInk};text-decoration:none;">See the details&nbsp;→</a>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </td></tr>`;
  }
  const where = [item.venue || item.neighbourhood, pickDistance(item.distanceM)].filter(Boolean).join(' · ');
  const why = item.matched.filter((m) => m !== 'free').slice(0, 2).map((m) => interestLabel(m));
  const reasons = [
    why.length ? `Because you like ${why.join(' and ').toLowerCase()}` : '',
    item.free ? 'Free' : '',
    item.distanceM !== null && item.distanceM < 3000 ? 'Close to home' : '',
  ].filter(Boolean);
  return `
  <tr><td style="padding:26px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           class="cw-card cw-hero-pick" style="background:${C.card};border:1px solid ${C.line};border-radius:12px;">
      <tr><td height="5" style="height:5px;background:${C.gold};font-size:0;line-height:0;border-radius:12px 12px 0 0;">&nbsp;</td></tr>
      <tr><td style="padding:18px 20px 20px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td><span style="display:inline-block;padding:5px 9px;border-radius:999px;background:${C.gold};color:${C.buttonInk};font:700 10px/1 ${BODY};">${escapeHtml(label)}</span></td>
            <td align="right" class="cw-ink" style="font:700 11.5px/1.3 ${BODY};color:${C.ink};">${escapeHtml(pickWhen(item.start))}</td>
          </tr>
        </table>
        <a href="${escapeHtml(origin)}${escapeHtml(item.path)}" class="cw-hero-pick-title"
           style="display:block;font:800 24px/1.15 ${DISPLAY};color:${C.ink};text-decoration:none;letter-spacing:-0.5px;padding-top:14px;">${escapeHtml(item.title)}</a>
        ${where ? `<div class="cw-soft" style="font:400 13px/1.45 ${BODY};color:${C.soft};padding-top:6px;">${escapeHtml(where)}</div>` : ''}
        ${item.summary ? p(escapeHtml(item.summary.slice(0, 220)), { top: 10, size: 14 }) : ''}
        ${item.lineup?.summary ? p(escapeHtml(item.lineup.summary), { top: 8, size: 13.5 }) : ''}
        ${reasons.length ? `<div style="padding-top:12px;">${reasons.map((r) => `<span style="display:inline-block;margin:0 6px 6px 0;padding:6px 10px;border-radius:999px;border:1px solid ${C.edge};font:600 11.5px/1 ${BODY};color:${C.bow};">${escapeHtml(r)}</span>`).join('')}</div>` : ''}
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px;">
          <tr><td style="background:${C.button};border-radius:999px;">
            <a href="${escapeHtml(origin)}${escapeHtml(item.path)}" style="display:inline-block;padding:11px 18px;font:700 13px/1 ${BODY};color:${C.buttonInk};text-decoration:none;">See the details&nbsp;→</a>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </td></tr>`;
}

/** The next seven days of picks as a strip, plus two numbers worth knowing. */
function picksGlanceBlock(picks: EventPicks, list: PickItem[], at: number): string {
  const g = picksGlance(picks, list, at);
  if (g.total < 2) return '';
  const tile = (n: number, label: string) => `
          <td width="50%" style="width:50%;padding:0 4px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="cw-angle" style="background:${C.rail};border-radius:8px;">
              <tr><td style="padding:10px 12px;">
                <span class="cw-ink" style="font:800 22px/1 ${DISPLAY};color:${C.ink};">${n}</span>
                <span class="cw-soft" style="font:600 10.5px/1.3 ${BODY};color:${C.soft};">&nbsp;${escapeHtml(label)}</span>
              </td></tr>
            </table>
          </td>`;
  return `
  <tr><td style="padding:22px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           class="cw-card" style="background:${C.card};border:1px solid ${C.line};border-radius:10px;">
      <tr><td style="padding:16px 18px 18px;">
        <div style="font:800 13px/1.2 ${BODY};color:${C.gold};padding-bottom:16px;">Your next seven days</div>
        ${dayStrip(g.days, 'Picks')}
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:16px;">
          <tr>${tile(g.free, 'free to go')}${tile(g.nearby, 'within 3 km')}</tr>
        </table>
      </td></tr>
    </table>
  </td></tr>`;
}

/**
 * The other list, offered once at the bottom — only to someone who isn't on
 * it. It links to the sign-up page with that email pre-ticked; nothing is
 * switched on from the email itself.
 */
export function crossPromoHtml(origin: string, offer: 'monday' | 'thursday'): string {
  const copy = offer === 'monday'
    ? { day: 'Monday', title: 'What happened near home this week', body: 'A short recap of public safety reports within a walk, 3 km and 10 km of home.', cta: 'Add the Monday email' }
    : { day: 'Thursday', title: 'Weekend picks for what you’re into', body: 'Up to eight events for the next ten days, near home first.', cta: 'Add Thursday picks' };
  return `
  <tr><td style="padding:24px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           class="cw-card" style="background:${C.card};border:1px solid ${C.line};border-radius:3px;">
      <tr><td style="padding:16px 18px;">
        <div style="font:800 13px/1.2 ${BODY};color:${C.gold};">Also free · ${copy.day}</div>
        <div class="cw-ink" style="font:700 16px/1.35 ${DISPLAY};color:${C.ink};padding-top:7px;">${escapeHtml(copy.title)}</div>
        <div class="cw-body" style="font:400 13px/1.5 ${BODY};color:${C.body};padding-top:4px;">${escapeHtml(copy.body)}</div>
        <a href="${escapeHtml(origin)}/plans?email=${offer}#emails" style="display:inline-block;margin-top:10px;font:700 13px/1 ${BODY};color:${C.bow};text-decoration:none;">${copy.cta}&nbsp;→</a>
      </td></tr>
    </table>
  </td></tr>`;
}

export function crossPromoText(origin: string, offer: 'monday' | 'thursday'): string[] {
  return offer === 'monday'
    ? ['ALSO FREE: THE MONDAY EMAIL', 'What happened near home this week.', `${origin}/plans?email=monday`, '']
    : ['ALSO FREE: THURSDAY PICKS', 'Weekend picks for what you’re into, near home first.', `${origin}/plans?email=thursday`, ''];
}

export interface EventsEmailOptions {
  picks: EventPicks;
  /** "What else is on" when nothing matched; used only in fallback mode. */
  fallback?: EventPicks | null;
  interests: readonly EventInterestId[];
  area: string;
  displayName?: string;
  unsubscribeUrl: string;
  branding: DigestBranding;
  at: number;
  /** This reader's first Thursday email: opens with a short hello. */
  first?: boolean;
  /** Not on the Monday list: offer it once at the bottom. */
  offerMonday?: boolean;
  /** Per-reader cover art (posters.tsx); the HTML cover when absent. */
  poster?: Poster | null;
}

/** "Here's what's on near Beltline." in the brand yellow under the greeting. */
function thursdaySubline(area: string): string {
  return area && area !== 'home' ? `Here’s what’s on near ${displayAreaName(area)}.` : 'Here’s what’s on this week.';
}

const FIRST_HELLO = 'Welcome to Thursday picks. Each week, up to eight things for the next ten days, chosen from the interests you picked and every listing we’ve checked with its organizer. Tap “I’m going” on anything and it comes back here as a reminder.';
const FALLBACK_LINE = 'Nothing we’ve checked with an organizer matches your interests in the next ten days. Rather than send nothing, here’s what else is on.';
const GOING_ONLY_LINE = 'No new picks matched this week, but here’s your reminder.';
const NO_AREA_LINE = 'Tell us your neighbourhood and picks near home come first.';

export function eventsEmailContent(options: EventsEmailOptions) {
  const mode = eventsEmailMode(options.picks, options.fallback ?? null);
  const list = mode === 'fallback' ? options.fallback!.picks : options.picks.picks;
  const lead = mode === 'fallback' ? FALLBACK_LINE : mode === 'going-only' ? GOING_ONLY_LINE : eventsIntro(options.interests, options.area);
  return {
    mode,
    list,
    lead,
    listTitle: mode === 'fallback' ? 'Also on in Calgary' : 'Picked for you',
    subject: eventsSubject(options.picks, options.interests, { mode, first: options.first, fallbackCount: options.fallback?.picks.length }),
  };
}

/** Hero and cover copy for a Thursday email; shared by the HTML cover and the poster. */
function eventsCover(options: EventsEmailOptions) {
  const { picks } = options;
  const c = eventsEmailContent(options);
  // The hero is the strongest new pick. A fallback week has no "pick" — it is
  // what else is on — so it keeps the plain list; a reminder-only week leads
  // with the plan itself.
  const hero = c.mode === 'picks' ? c.list[0] : c.mode === 'going-only' ? picks.going[0] : undefined;
  const area = options.area && options.area !== 'home' ? displayAreaName(options.area) : '';
  const coverCopy = c.mode === 'fallback'
    ? { title: 'Something different', sub: 'Nothing matched your interests, so here’s what else is on.', figure: { value: String(c.list.length), label: c.list.length === 1 ? 'thing on' : 'things on' } }
    : c.mode === 'going-only'
      ? { title: 'Don’t forget', sub: `You said you’re going to ${picks.going[0]?.title ?? 'something'}.`, figure: { value: String(picks.going.length), label: 'on your plans' } }
      : { title: options.first ? 'Your first picks' : area ? `What’s on near ${area}` : 'Your next ten days', sub: area ? 'The next ten days, near home first' : 'The next ten days, across Calgary', figure: { value: String(c.list.length), label: c.list.length === 1 ? 'pick for you' : 'picks for you' } };
  return { c, hero, area, coverCopy, label: c.mode === 'going-only' ? 'You’re going' : 'CW pick of the week' };
}

/** What posters.tsx needs to draw this reader's Thursday cover. */
export function eventsPosterInput(options: EventsEmailOptions) {
  const { c, hero, coverCopy, label } = eventsCover(options);
  const glance = picksGlance(options.picks, c.list, options.at);
  return {
    hero: hero ?? null,
    label,
    title: coverCopy.title,
    sub: coverCopy.sub.replace(/\.$/, ''),
    count: Number(coverCopy.figure.value),
    countLabel: coverCopy.figure.label,
    days: glance.total >= 2 ? glance.days : [],
    at: options.at,
  };
}

export function renderEventsHtml(options: EventsEmailOptions): string {
  const { picks, branding, at } = options;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const { c, hero, area, coverCopy } = eventsCover(options);
  const rest = c.mode === 'picks' ? c.list.slice(1) : c.list;
  const going = c.mode === 'going-only' ? picks.going.slice(1) : picks.going;
  return shell({
    title: c.subject,
    preheader: options.first ? 'Your first Thursday picks, chosen from what you’re into.' : c.lead,
    inner: `
    ${masthead(dateLabel(at), 'Thursday picks', Boolean(options.poster))}
    ${options.poster ? posterBlock(options.poster, hero ? `${origin}${hero.path}` : `${origin}/plans`) : cover({ tone: 'thursday', eyebrow: `Thursday picks · ${editionNo(digestWeekKey(at))}${area ? ` · ${area}` : ''}`, ...coverCopy })}
    <tr><td style="padding:26px 36px 0;">
      ${salutation(firstName(options.displayName), at)}
      ${options.first ? p(escapeHtml(FIRST_HELLO), { top: 12 }) : ''}
      ${p(escapeHtml(c.lead), { top: options.first ? 10 : 12 })}
      ${!options.area ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="cw-card" style="background:${C.card};border:1px solid ${C.line};border-left:3px solid ${C.bow};border-radius:3px;margin-top:16px;"><tr><td style="padding:14px 16px;"><div class="cw-body" style="font:400 13px/1.55 ${BODY};color:${C.body};">${escapeHtml(NO_AREA_LINE)} <a href="${escapeHtml(origin)}/plans" style="color:${C.bow};font-weight:700;text-decoration:none;">Add it&nbsp;→</a></div></td></tr></table>` : ''}
    </td></tr>
    ${hero ? heroPick(hero, origin, c.mode === 'going-only' ? 'You’re going' : 'CW pick of the week', Boolean(options.poster)) : ''}
    ${options.poster ? '' : picksGlanceBlock(picks, c.list, at)}
    ${eventSection('You’re going', going, origin)}
    ${eventSection(c.mode === 'picks' && hero ? 'More picked for you' : c.listTitle, rest, origin)}
    ${c.mode === 'fallback' ? `<tr><td style="padding:0 36px;">${p(`<a href="${escapeHtml(origin)}/events" style="color:${C.bow};font-weight:700;text-decoration:none;">Everything on in Calgary&nbsp;→</a>`, { top: 6 })}</td></tr>` : ''}
    ${plansButton(origin)}
    ${options.offerMonday ? crossPromoHtml(origin, 'monday') : ''}
    ${skylineRule()}
    ${footer(options.unsubscribeUrl, branding, false, EVENTS_REASON)}`,
  });
}

export function renderEventsText(options: EventsEmailOptions): string {
  const { picks, branding, at } = options;
  assertBrandingComplete(branding);
  const c = eventsEmailContent(options);
  const line = (i: PickItem) => [
    `${pickWhen(i.start)}  ${i.title}`,
    `   ${[i.venue || i.neighbourhood, pickDistance(i.distanceM), i.free ? 'Free' : null].filter(Boolean).join(' · ')}`,
    ...(i.lineup?.summary ? [`   ${i.lineup.summary}`] : []),
    ...(i.lineup?.note ? [`   "${i.lineup.note.slice(0, 180)}"`] : []),
    `   ${branding.origin}${i.path}`,
    '',
  ];
  const lines = [
    'CALGARY WATCH',
    `Thursday picks · ${dateLabel(at)}`,
    '',
    `${greeting(at)}, ${firstName(options.displayName)}.`,
    '',
    ...(options.first ? [wrap(FIRST_HELLO), ''] : []),
    wrap(c.lead),
    '',
    ...(!options.area ? [wrap(`${NO_AREA_LINE} ${branding.origin}/plans`), ''] : []),
  ];
  if (picks.going.length) lines.push('YOU’RE GOING', '', ...picks.going.flatMap(line));
  if (c.list.length) lines.push(c.listTitle.toUpperCase(), '', ...c.list.flatMap(line));
  if (c.mode === 'fallback') lines.push(`Everything on in Calgary: ${branding.origin}/events`, '');
  lines.push(`See all your plans: ${branding.origin}/plans`, '');
  if (options.offerMonday) lines.push(...crossPromoText(branding.origin, 'monday'));
  lines.push(
    '--------------------------------------------------------------',
    wrap(EVENTS_REASON),
    '',
    branding.senderName,
    branding.mailingAddress,
    branding.supportEmail,
    '',
    `Unsubscribe: ${options.unsubscribeUrl}`,
    `Privacy: ${branding.origin}/privacy`,
  );
  return lines.join('\n');
}

// ── The combined "your week" email ──────────────────────────────────────────
//
// For readers on both lists. One Monday letter in two chapters: what happened
// near home, then what's worth leaving the house for. It opens with the week
// at a glance, three numbers, so the whole email is legible before a single
// headline is read. The Thursday run skips anybody this email reached.

export interface CombinedEmailOptions {
  summary: DigestSummary;
  picks: EventPicks;
  fallback?: EventPicks | null;
  interests: readonly EventInterestId[];
  /** Neighbourhood for event ranking copy; "home" for address-only readers. */
  area: string;
  displayName?: string;
  branding: DigestBranding;
  contribution?: DigestContribution;
  categories?: readonly IncidentCategory[];
  /** First combined email: explain once that two emails became one. */
  firstCombined?: boolean;
  /** Stops both lists; this is the message's List-Unsubscribe too. */
  unsubscribeAllUrl: string;
  unsubscribeMondayUrl: string;
  unsubscribeEventsUrl: string;
  /** Per-reader cover art (posters.tsx); the HTML cover when absent. */
  poster?: Poster | null;
}

export function combinedEmailContent(options: CombinedEmailOptions) {
  const ev = eventsEmailContent({
    picks: options.picks, fallback: options.fallback, interests: options.interests, area: options.area,
    unsubscribeUrl: options.unsubscribeEventsUrl, branding: options.branding, at: options.summary.until,
  });
  const facts = {
    summary: options.summary,
    going: options.picks.going.map((g) => g.title),
    listed: ev.list.length,
    fallback: ev.mode === 'fallback',
  };
  const eventsLead = ev.mode === 'fallback' ? COMBINED_FALLBACK : ev.mode === 'going-only' ? COMBINED_GOING_ONLY : ev.lead;
  return {
    ...ev,
    eventsLead,
    subject: combinedSubject(facts),
    subline: combinedSubline(facts),
    lead: combinedLead(facts),
  };
}

/** Three numbers across the top: reported, picked, going. Stacks on a phone. */
function glance(options: CombinedEmailOptions, listed: number, fallback: boolean): string {
  const { summary, picks } = options;
  const delta = summary.widenedToCity || (summary.previousTotal === 0 && summary.total === 0) ? ''
    : summary.delta === 0 ? 'Same as last week'
      : `${summary.delta > 0 ? '+' : '&minus;'}${Math.abs(summary.delta)} vs last week`;
  const next = picks.going[0];
  const tiles = [
    {
      accent: summary.quiet ? C.bow : TONE.crime,
      n: summary.total,
      label: summary.scope === 'city' ? 'Reported in Calgary' : 'Reported nearby',
      sub: summary.quiet ? 'A quiet week' : delta || 'Last seven days',
    },
    {
      accent: C.gold,
      n: listed,
      label: fallback ? 'On this week' : 'Picks for you',
      sub: 'Next seven days',
    },
    {
      accent: C.bow,
      n: picks.going.length,
      label: 'You’re going',
      sub: next ? `Next: ${escapeHtml(pickWhen(next.start).split(' · ')[0])}` : 'Tap “I’m going” to add',
    },
  ];
  const cells = tiles.map((t, i) => `
      <td width="33%" class="cw-tile" style="width:33.33%;vertical-align:top;padding:0 ${i === 2 ? 0 : 5}px 0 ${i === 0 ? 0 : 5}px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
               class="cw-card" style="background:${C.card};border:1px solid ${C.line};border-radius:3px;">
          <tr><td style="height:3px;background:${t.accent};font-size:0;line-height:0;border-radius:3px 3px 0 0;">&nbsp;</td></tr>
          <tr><td class="cw-tile-in" style="padding:13px 14px 14px;">
            <div class="cw-ink cw-tile-n" style="font:800 34px/1 ${DISPLAY};color:${t.n ? C.ink : C.soft};letter-spacing:-1px;">${t.n}</div>
            <div class="cw-tile-l" style="font:700 10.5px/1.3 ${BODY};color:${t.accent};padding-top:9px;">${t.label}</div>
            <div class="cw-soft cw-tile-s" style="font:400 11.5px/1.4 ${BODY};color:${C.soft};padding-top:4px;">${t.sub}</div>
          </td></tr>
        </table>
      </td>`).join('');
  return `
  <tr><td style="padding:24px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="cw-glance">
      <tr>${cells}</tr>
    </table>
  </td></tr>`;
}

/** A chapter opener: numbered disc, title, and a mono line saying what it covers. */
function chapter(title: string, meta: string, tone: string): string {
  return `
  <tr><td style="padding:40px 36px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
      <tr>
        <td width="12" style="width:12px;vertical-align:middle;">
          <div style="width:12px;height:12px;border-radius:50%;background:${tone};font-size:0;line-height:0;">&nbsp;</div>
        </td>
        <td style="vertical-align:middle;padding-left:12px;">
          <div class="cw-ink" style="font:800 28px/1.05 ${DISPLAY};color:${C.ink};letter-spacing:-0.7px;">${escapeHtml(title)}</div>
        </td>
      </tr>
    </table>
    <div class="cw-soft" style="font:500 13px/1.4 ${BODY};color:${C.soft};padding-top:6px;">${escapeHtml(meta)}</div>
  </td></tr>`;
}

function combinedFooter(options: CombinedEmailOptions): string {
  const { branding } = options;
  const link = (href: string, label: string, strong = false) =>
    `<a href="${escapeHtml(href)}" style="color:${C.bow};${strong ? 'font-weight:700;text-decoration:underline;' : 'text-decoration:none;'}">${label}</a>`;
  const dot = `<span style="color:${C.soft};">&nbsp;&nbsp;·&nbsp;&nbsp;</span>`;
  return `
  <tr><td style="padding:16px 36px 30px;">
    ${p(`${escapeHtml(COMBINED_REASON)} Change what you get any time on ${link(`${branding.origin}/plans`, 'Your CalgaryWatch')}.`, { top: 4, color: C.soft, size: 12 })}
    ${p(`<strong style="color:${C.body};">${escapeHtml(branding.senderName)}</strong><br>`
      + `${escapeHtml(branding.mailingAddress)}<br>`
      + link(`mailto:${branding.supportEmail}`, escapeHtml(branding.supportEmail)), { top: 15, color: C.soft, size: 12 })}
    ${p(link(options.unsubscribeAllUrl, 'Unsubscribe from both', true)
      + dot + link(options.unsubscribeMondayUrl, 'Only stop safety reports')
      + dot + link(options.unsubscribeEventsUrl, 'Only stop event picks')
      + dot + link(`${branding.origin}/privacy`, 'Privacy'), { top: 15, color: C.soft, size: 12 })}
  </td></tr>`;
}

export function renderCombinedHtml(options: CombinedEmailOptions): string {
  const { summary, picks, branding } = options;
  assertBrandingComplete(branding);
  const { origin } = branding;
  const c = combinedEmailContent(options);
  const contribution = contributionAppliesToScope(options.contribution, summary.scope) ? options.contribution : undefined;
  const where = summary.scope === 'city' ? 'Across Calgary' : displayAreaName(summary.areaName);
  return shell({
    title: c.subject,
    preheader: contribution?.preheader?.trim() || c.lead,
    inner: `
    ${masthead(dateRange(summary), 'Your week', Boolean(options.poster))}
    ${options.poster ? posterBlock(options.poster, `${origin}/map`) : cover({
      tone: 'week',
      eyebrow: `Your week · ${editionNo(summary.weekKey)} · ${where}`,
      title: c.subline.replace(/^Here’s /, '').replace(/\.$/, '').replace(/^./, (x) => x.toUpperCase()),
      sub: picks.going.length ? `Next up: ${picks.going[0].title}` : 'Near home, then out and about',
    })}
    ${contributionBlock(contribution)}
    <tr><td style="padding:26px 36px 0;">
      ${salutation(firstName(options.displayName), summary.until)}
      ${p(escapeHtml(c.lead), { top: 12 })}
      ${options.firstCombined ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="cw-card" style="background:${C.card};border:1px solid ${C.line};border-left:3px solid ${C.gold};border-radius:3px;margin-top:16px;"><tr><td style="padding:13px 16px;"><div class="cw-body" style="font:400 13px/1.55 ${BODY};color:${C.body};">${escapeHtml(COMBINED_HELLO)}</div></td></tr></table>` : ''}
    </td></tr>
    ${options.poster ? '' : glance(options, c.list.length, c.mode === 'fallback')}

    ${chapter('Near home', `Last 7 days · ${where}`, C.bow)}
    <tr><td style="padding:16px 36px 0;">
      ${p(escapeHtml(leadParagraph(summary)), { top: 0 })}
      ${categoryLine(options.categories, origin)}
      ${locationPromptBlock(summary, origin)}
    </td></tr>
    ${options.poster ? '' : weekBand(summary)}
    ${angleBlock(summary)}
    ${options.poster ? '' : topAreasBlock(summary)}
    ${reportList(summary, origin)}
    ${cta(origin, summary.quiet ? CTA_LABEL_QUIET : CTA_LABEL)}

    ${chapter('Out & about', 'Next 7 days · Picked for you', C.gold)}
    <tr><td style="padding:16px 36px 0;">
      ${p(escapeHtml(c.eventsLead), { top: 0 })}
    </td></tr>
    ${c.mode === 'picks' && c.list[0] ? heroPick(c.list[0], origin) : ''}
    ${eventSection('You’re going', picks.going, origin)}
    ${eventSection(c.mode === 'picks' && c.list[0] ? 'More picked for you' : c.listTitle, c.mode === 'picks' ? c.list.slice(1) : c.list, origin)}
    ${c.mode === 'fallback' ? `<tr><td style="padding:0 36px;">${p(`<a href="${escapeHtml(origin)}/events" style="color:${C.bow};font-weight:700;text-decoration:none;">Everything on in Calgary&nbsp;→</a>`, { top: 6 })}</td></tr>` : ''}
    ${plansButton(origin, 'Monday')}

    ${skylineRule()}
    ${combinedFooter(options)}`,
  });
}

export function renderCombinedText(options: CombinedEmailOptions): string {
  const { summary, picks, branding } = options;
  assertBrandingComplete(branding);
  const c = combinedEmailContent(options);
  const delta = deltaSentence(summary);
  const rail = (item: ScoredIncident) => (item.distanceM !== null ? formatDigestDistance(item.distanceM) : dayShort(item.incident.timestamp)).padEnd(9);
  const event = (i: PickItem) => [
    `${pickWhen(i.start)}  ${i.title}`,
    `   ${[i.venue || i.neighbourhood, pickDistance(i.distanceM), i.free ? 'Free' : null].filter(Boolean).join(' · ')}`,
    ...(i.lineup?.summary ? [`   ${i.lineup.summary}`] : []),
    ...(i.lineup?.note ? [`   "${i.lineup.note.slice(0, 180)}"`] : []),
    `   ${branding.origin}${i.path}`,
    '',
  ];
  const lines = [
    'CALGARYWATCH — YOUR WEEK',
    dateRange(summary),
    '',
    `${greeting(summary.until)}, ${firstName(options.displayName)}.`,
    c.subline,
    '',
    wrap(c.lead),
    '',
    ...(options.firstCombined ? [wrap(COMBINED_HELLO), ''] : []),
    `${summary.total} reported ${summary.scope === 'city' ? 'in Calgary' : 'nearby'}  ·  ${c.list.length} ${c.mode === 'fallback' ? 'on this week' : 'picks for you'}  ·  ${picks.going.length} going`,
    '',
    '01  NEAR HOME',
    '--------------------------------------------------------------',
    wrap(leadParagraph(summary)),
  ];
  if (delta && !summary.quiet) lines.push(delta);
  const topics = categoriesNote((options.categories ?? []).map((cat) => DIGEST_CATEGORY_LABEL[cat]).filter(Boolean));
  if (topics) lines.push(topics);
  lines.push('', ...angleText(summary));
  if (summary.highlights.length) {
    lines.push(listHeading(summary).toUpperCase(), '');
    for (const item of summary.highlights) lines.push(`${rail(item)}${item.incident.title}`, `${' '.repeat(9)}${itemSubtitle(item)}`, '');
  }
  lines.push(`See it on the map: ${branding.origin}/map`, '', '02  OUT & ABOUT', '--------------------------------------------------------------', wrap(c.eventsLead), '');
  if (picks.going.length) lines.push('YOU’RE GOING', '', ...picks.going.flatMap(event));
  if (c.list.length) lines.push(c.listTitle.toUpperCase(), '', ...c.list.flatMap(event));
  if (c.mode === 'fallback') lines.push(`Everything on in Calgary: ${branding.origin}/events`, '');
  lines.push(
    `See all your plans: ${branding.origin}/plans`,
    '',
    '--------------------------------------------------------------',
    wrap(COMBINED_REASON),
    `Change what you get: ${branding.origin}/plans`,
    '',
    branding.senderName,
    branding.mailingAddress,
    branding.supportEmail,
    '',
    `Unsubscribe from both: ${options.unsubscribeAllUrl}`,
    `Only stop safety reports: ${options.unsubscribeMondayUrl}`,
    `Only stop event picks: ${options.unsubscribeEventsUrl}`,
    `Privacy: ${branding.origin}/privacy`,
  );
  return lines.join('\n');
}
