/**
 * The letterhead.
 *
 * Two marks from the site — the primary plane logo and the skyline rule — read from
 * disk once per run and attached to every message as inline parts. They are not
 * linked from calgarywatch.ca on purpose: a hosted image is one missed deploy
 * or one renamed path away from a broken rectangle in every message already
 * sent, and mail cannot be re-issued. An inline part is immune to that.
 *
 * Both are re-tinted to the email's warm ink and sized at 2x for retina by
 * scripts/prepare-email-art.ts; the HTML sets the logical half.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { InlineImage } from './send.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const CID = {
  logo: 'cw-logo',
  shield: 'cw-shield',
  skyline: 'cw-skyline',
  stepSignal: 'cw-step-signal',
  stepCommunity: 'cw-step-community',
  stepMegaphone: 'cw-step-megaphone',
  emblem: 'cw-emblem',
} as const;

function load(cid: string, relativePath: string): InlineImage {
  return {
    cid,
    filename: relativePath.split('/').pop() ?? 'image.png',
    contentType: 'image/png',
    base64: readFileSync(join(ROOT, relativePath)).toString('base64'),
  };
}

/**
 * Read once, reused for every recipient in the run.
 *
 * Re-reading and re-encoding per message would turn a 90 KB constant into work
 * proportional to the size of the list, for a byte-identical result.
 */
const cache = new Map<string, InlineImage[]>();

/** The primary logo and skyline every message carries. */
export function letterheadImages(): InlineImage[] {
  if (!cache.has('letterhead')) {
    cache.set('letterhead', [
      load(CID.logo, 'public/images/email/logo.png'),
      load(CID.skyline, 'public/images/email/skyline.png'),
    ]);
  }
  return cache.get('letterhead')!;
}

/**
 * The three step icons, carried only by the welcome.
 *
 * Attaching them to every weekly digest would add ~85 KB to a message that
 * never shows them — every week, to every subscriber, for nothing. The emblem
 * is in here for the same reason: it is the seal under the sign-off, and only
 * the welcome has a sign-off to seal.
 */
export function welcomeImages(): InlineImage[] {
  if (!cache.has('welcome')) {
    cache.set('welcome', [
      ...letterheadImages(),
      load(CID.emblem, 'public/images/email/emblem.png'),
      load(CID.stepSignal, 'public/images/email/step-signal.png'),
      load(CID.stepCommunity, 'public/images/email/step-community.png'),
      load(CID.stepMegaphone, 'public/images/email/step-megaphone.png'),
    ]);
  }
  return cache.get('welcome')!;
}

/**
 * What a message with a per-reader cover carries: the cover, plus the skyline.
 * The cover draws the mark itself, so the letterhead logo would ship unused.
 */
export function posterImages(poster: { image: InlineImage } | null | undefined, base: InlineImage[] = letterheadImages()): InlineImage[] {
  if (!poster) return base;
  return [...base.filter((i) => i.cid !== CID.logo), poster.image];
}

/** Posters are on unless DIGEST_POSTERS=off (a kill switch if a client misbehaves). */
export const POSTERS_ON = (process.env.DIGEST_POSTERS ?? '').trim().toLowerCase() !== 'off';
