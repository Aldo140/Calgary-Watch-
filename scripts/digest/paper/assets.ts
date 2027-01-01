/**
 * The paper kit's art: covers, marks, and the one function that turns a
 * rendered email into the inline attachments it needs.
 *
 * Every image in a CalgaryWatch email is an inline `cid:` part (see images.ts
 * for why). The kit never hands a sender a list of attachments to keep in
 * step with the HTML by hand: `paperImages(html)` reads the cids the HTML
 * actually uses and returns exactly those parts, so `validateImages` can never
 * see a missing or an unused attachment from kit art.
 *
 * Files are committed under brand/email-covers (JPEG, 1056x704, under
 * COVER_BUDGET_BYTES) and brand/email-marks (PNG, light + night twins). They are
 * rebuilt by build-assets.ts; senders only ever read them.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { InlineImage } from '../send.js';
import type { EmailKind, Lists } from './register.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Hard ceiling per cover. The kit rule is <120 KB per image; covers aim lower. */
export const COVER_BUDGET_BYTES = 110 * 1024;
/** Hard ceiling per mark. */
export const MARK_BUDGET_BYTES = 40 * 1024;
/** Every kit cid starts with this, so `paperImages` can find them in any HTML. */
export const CID_PREFIX = 'cw-paper-';

export interface CoverAsset {
  /** Repo-relative path of the committed JPEG. */
  path: string;
  /** Source file in the approved set (gen/), for build-assets.ts. Envelope grades have none. */
  source?: string;
  /** Pixel size of the file (2x of the slot). */
  width: number;
  height: number;
  /** What is in the picture. Covers are meaningful art, so they carry alt text. */
  alt: string;
}

export type CoverKey =
  | 'envelope-winter' | 'envelope-spring' | 'envelope-summer' | 'envelope-autumn' | 'envelope-bright'
  | 'monday-quiet' | 'monday-city' | 'thursday' | 'your-week'
  | 'welcome-safety' | 'welcome-events'
  | 'claim-approved' | 'vendor-receipt' | 'lead-receipt' | 'pick-followup' | 'webinar' | 'account-verify';

const ENVELOPE_ALT = 'An open envelope on a café table, with Calgary cut from paper rising out of it: the Tower, the Bow River and the mountains.';

const cover = (file: string, alt: string, source?: string): CoverAsset => ({
  path: `brand/email-covers/${file}.jpg`, source, width: 1056, height: 704, alt,
});

export const COVERS: Record<CoverKey, CoverAsset> = {
  'envelope-winter': cover('envelope-winter', ENVELOPE_ALT),
  'envelope-spring': cover('envelope-spring', ENVELOPE_ALT),
  'envelope-summer': cover('envelope-summer', ENVELOPE_ALT),
  'envelope-autumn': cover('envelope-autumn', ENVELOPE_ALT),
  'envelope-bright': cover('envelope-bright', ENVELOPE_ALT),
  'monday-quiet': cover('monday-quiet', 'A snowy inner-city street cut from paper, set in an open box on a café table: porches, bare trees and the Tower behind, on a calm morning.', 'cw-email-monday-quiet-v1.jpg'),
  'monday-city': cover('monday-city', 'A folded paper map of Calgary on a café table, the downtown skyline and the Bow River cut from paper, with a magnifying glass beside it.', 'cw-email-monday-city-v1.jpg'),
  thursday: cover('thursday', 'A paper ticket stub with Calgary at night rising out of it: the Tower, the Peace Bridge and string lights over the Bow River.', 'cw-email-thursday-v1.jpg'),
  'your-week': cover('your-week', 'A pop-up paper newspaper open on a café table: a sunny neighbourhood morning on the left page, the skyline and Peace Bridge at night on the right.', 'cw-email-your-week-v1.jpg'),
  'welcome-safety': cover('welcome-safety', 'A front porch cut from paper, with a rolled newspaper waiting on the doormat and the Calgary skyline behind.', 'cw-email-welcome-safety-v1.jpg'),
  'welcome-events': cover('welcome-events', 'Paper tickets fanned on a café table, with a band shell, string lights, a food truck and the Calgary skyline rising behind them.', 'cw-email-welcome-events-v1.jpg'),
  'claim-approved': cover('claim-approved', 'A paper storefront with a striped awning and a lit window, and a brass key on the table in front of it.', 'cw-email-claim-approved-v1.jpg'),
  'vendor-receipt': cover('vendor-receipt', 'A paper market stall set on a clipboard, with jars, crates of produce and a blank tag tied on with string.', 'cw-email-vendor-receipt-v1.jpg'),
  'lead-receipt': cover('lead-receipt', 'A navy paper mailbox with its flag up and an envelope inside, the Calgary skyline behind it.', 'cw-email-lead-receipt-v1.jpg'),
  'pick-followup': cover('pick-followup', 'A pop-up paper postcard of a Calgary street, stamped and postmarked, with a fountain pen beside it.', 'cw-email-pick-followup-v1.jpg'),
  webinar: cover('webinar', 'A paper laptop showing the Calgary skyline, with a megaphone and speech bubbles popping out of the screen.', 'cw-email-webinar-v1.jpg'),
  'account-verify': cover('account-verify', 'A cream envelope closed with a blue wax seal pressed with the Calgary Tower, the skyline rising behind it.', 'cw-email-account-verify-v1.jpg'),
};

export interface MarkAsset {
  path: string;
  /** Pixel size of the file. */
  width: number;
  height: number;
}

const mark = (file: string, width: number, height: number): MarkAsset => ({
  path: `brand/email-marks/${file}.png`, width, height,
});

/** Light/night twins share a stem; the night file is `<stem>-night`. */
export const MARKS = {
  'lockup-record': mark('lockup-record', 717, 262),
  'lockup-record-night': mark('lockup-record-night', 715, 260),
  'lockup-h': mark('lockup-h', 513, 120),
  'lockup-h-night': mark('lockup-h-night', 511, 118),
  'flag-weekend': mark('flag-weekend', 1200, 384),
  'flag-weekend-night': mark('flag-weekend-night', 1200, 384),
  'byline-record': mark('byline-record', 112, 112),
  'byline-record-night': mark('byline-record-night', 112, 112),
  'byline-weekend': mark('byline-weekend', 112, 112),
  'byline-weekend-night': mark('byline-weekend-night', 112, 112),
  'byline-blend': mark('byline-blend', 196, 112),
  'byline-blend-night': mark('byline-blend-night', 196, 112),
  'seal-desk': mark('seal-desk', 240, 240),
  'seal-desk-night': mark('seal-desk-night', 240, 240),
  'plane-weekend': mark('plane-weekend', 240, 160),
  'plane-weekend-night': mark('plane-weekend-night', 240, 160),
  'skyline-footer': mark('skyline-footer', 1200, 242),
  'skyline-footer-night': mark('skyline-footer-night', 1200, 242),
  'stamp-cw-pick': mark('stamp-cw-pick', 232, 280),
  'stub-skyline': mark('stub-skyline', 1000, 227),
  'stub-skyline-night': mark('stub-skyline-night', 1000, 227),
  'stamp-record': mark('stamp-record', 220, 176),
  'stamp-weekend': mark('stamp-weekend', 220, 176),
  'stamp-both': mark('stamp-both', 434, 176),
  'badge-seal': mark('badge-seal', 112, 112),
  'seal-approved': mark('seal-approved', 240, 240),
  'seal-approved-night': mark('seal-approved-night', 240, 240),
  'postmark-cw-pick': mark('postmark-cw-pick', 300, 200),
  'postmark-cw-pick-night': mark('postmark-cw-pick-night', 300, 200),
  'horizon-fri': mark('horizon-fri', 360, 219),
  'horizon-sat': mark('horizon-sat', 360, 135),
  'horizon-sun': mark('horizon-sun', 360, 92),
  'stop-emblem-white': mark('stop-emblem-white', 96, 96),
  'stop-band-skyline': mark('stop-band-skyline', 1200, 228),
  'stop-siren': mark('stop-siren', 240, 240),
} satisfies Record<string, MarkAsset>;

export type MarkKey = keyof typeof MARKS;

/** The cid a cover or mark is referenced by in HTML. */
export const coverCid = (key: CoverKey): string => `${CID_PREFIX}cover-${key}`;
export const markCid = (key: MarkKey): string => `${CID_PREFIX}${key}`;

/** Height for a display width, from the file's real aspect (validateImages checks it). */
export function markHeight(key: MarkKey, displayWidth: number): number {
  const m = MARKS[key];
  return Math.round((displayWidth * m.height) / m.width);
}

// ---------------------------------------------------------------------------
// Choosers
// ---------------------------------------------------------------------------

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';

/** Month (0-11, Calgary time) to the envelope grade. Dec-Feb winter, Mar-May spring, Jun-Aug summer. */
export function seasonFor(month: number): Season {
  if (month === 11 || month <= 1) return 'winter';
  if (month <= 4) return 'spring';
  if (month <= 7) return 'summer';
  return 'autumn';
}

export function envelopeCover(month: number): CoverKey {
  return `envelope-${seasonFor(month)}` as CoverKey;
}

export interface CoverContext {
  /** Calgary-time month of the send, 0-11. Picks the envelope grade. */
  month: number;
  /** Monday: a quiet week. */
  quiet?: boolean;
  /** Monday: city scope / no saved area. */
  cityEdition?: boolean;
  /** Welcome: which lists the reader just joined. */
  lists?: Lists;
}

/**
 * The cover for an email, per gen/INDEX.md. Alerts have none (stop press stays
 * typographic), so this returns null for them.
 */
export function coverFor(kind: EmailKind, context: CoverContext): CoverKey | null {
  switch (kind) {
    case 'digest':
      if (context.cityEdition) return 'monday-city';
      if (context.quiet) return 'monday-quiet';
      return envelopeCover(context.month);
    case 'events': return 'thursday';
    case 'events-welcome': return 'welcome-events';
    case 'combined': return 'your-week';
    case 'welcome':
      if (context.lists?.safety && context.lists?.events) return 'your-week';
      if (context.lists?.events && !context.lists?.safety) return 'welcome-events';
      return 'welcome-safety';
    case 'claim': return 'claim-approved';
    case 'vendor': return 'vendor-receipt';
    case 'feature-lead': return 'lead-receipt';
    case 'pick-followup': return 'pick-followup';
    case 'webinar': return 'webinar';
    case 'verify': return 'account-verify';
    case 'alert': return null;
  }
}

// ---------------------------------------------------------------------------
// Attachments
// ---------------------------------------------------------------------------

const cache = new Map<string, InlineImage>();

function load(cid: string, path: string, contentType: string): InlineImage {
  const hit = cache.get(cid);
  if (hit) return hit;
  const image: InlineImage = {
    cid,
    filename: path.split('/').pop() ?? 'image',
    contentType,
    base64: readFileSync(join(ROOT, path)).toString('base64'),
  };
  cache.set(cid, image);
  return image;
}

const BY_CID = new Map<string, { path: string; type: string }>([
  ...(Object.keys(COVERS) as CoverKey[]).map((k) => [coverCid(k), { path: COVERS[k].path, type: 'image/jpeg' }] as const),
  ...(Object.keys(MARKS) as MarkKey[]).map((k) => [markCid(k), { path: MARKS[k].path, type: 'image/png' }] as const),
]);

/** Every distinct cid referenced by `src="cid:..."` in the HTML, in first-seen order. */
export function cidsIn(html: string): string[] {
  const seen = new Set<string>();
  for (const m of html.matchAll(/src="cid:([^"]+)"/gi)) seen.add(m[1]);
  return [...seen];
}

/**
 * The inline attachments a rendered email needs: every kit cover and mark its
 * HTML references, plus any of `extra` (listing photos, legacy letterhead) it
 * references. Nothing unreferenced is returned, so the result always passes
 * `validateImages(html, result)` for kit art.
 *
 * Throws on a `cid:` that is neither kit art nor in `extra`: that would ship a
 * broken image, and failing at render time is the only time it can be caught.
 */
export function paperImages(html: string, extra: InlineImage[] = []): InlineImage[] {
  const out: InlineImage[] = [];
  for (const cid of cidsIn(html)) {
    const own = BY_CID.get(cid);
    if (own) { out.push(load(cid, own.path, own.type)); continue; }
    const given = extra.find((image) => image.cid === cid);
    if (given) { out.push(given); continue; }
    throw new Error(`paperImages: cid:${cid} is referenced but is neither kit art nor in extra`);
  }
  return out;
}

/** Same shape Resend takes (send.ts postToResend, scripts/ops/lib/resend.ts). */
export function toResendAttachments(images: InlineImage[]): { filename: string; content: string; content_id: string; content_type: string }[] {
  return images.map((img) => ({ filename: img.filename, content: img.base64, content_id: img.cid, content_type: img.contentType }));
}

/** JPEG pixel size from the SOF marker (validateImages only reads PNG). */
export function jpegSize(base64: string): { width: number; height: number } | null {
  const buf = Buffer.from(base64, 'base64');
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

/**
 * For browser previews only: swap every kit `cid:` for a data URI (a browser
 * cannot resolve cid:). `extra` supplies non-kit parts such as listing photos.
 * Never use on mail that is sent.
 */
export function inlineForPreview(html: string, extra: InlineImage[] = []): string {
  const images = paperImages(html, extra);
  return html.replace(/src="cid:([^"]+)"/g, (whole, cid: string) => {
    const image = images.find((i) => i.cid === cid);
    return image ? `src="data:${image.contentType};base64,${image.base64}"` : whole;
  });
}
