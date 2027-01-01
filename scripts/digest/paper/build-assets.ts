/**
 * Rebuilds the paper kit's committed art: brand/email-covers/*.jpg and
 * brand/email-marks/*.png.
 *
 *   CW_EMAIL_ART_SRC=/path/to/emailv4 npx tsx scripts/digest/paper/build-assets.ts
 *
 * The senders never run this. They read the committed files through
 * `paperImages()` in assets.ts, so a send cannot depend on a generator, a
 * network call or a temp folder. This script only exists so the files can be
 * reproduced from their sources:
 *
 *   - Covers: the 12 cut-paper covers Aldo approved (gen/cw-email-*-v1.jpg,
 *     1536x1024) resized to 1056x704 (2x of the 528x352 slot), and the envelope
 *     he liked (public/images/illustration/calgarywatch-brief-v1.webp) in its
 *     five approved grades (crops and colour grades of that one image only).
 *   - Marks: the approved PNG marks from the v4 mockups (nameplates, emblem,
 *     seal, plane, stamps, skylines), light and night twins, copied as-is.
 *
 * Every JPEG is stepped down in quality until it is under COVER_BUDGET, so the
 * 120 KB per-image rule cannot be broken by a rebuild.
 */

import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { COVERS, MARKS, COVER_BUDGET_BYTES } from './assets.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SRC = process.env.CW_EMAIL_ART_SRC ?? '/tmp/emailv4';
const ENVELOPE = join(ROOT, 'public/images/illustration/calgarywatch-brief-v1.webp');

/** The approved grades (sections/S2/src/env.js), reproduced exactly. */
const GRADES: Record<string, { modulate: { brightness: number; saturation: number; hue?: number }; lin: [number, number]; recomb?: [[number, number, number], [number, number, number], [number, number, number]] }> = {
  winter: { modulate: { brightness: 0.97, saturation: 0.86 }, lin: [1.02, -4], recomb: [[0.96, 0.02, 0.02], [0.01, 0.97, 0.03], [0.0, 0.03, 1.02]] },
  spring: { modulate: { brightness: 1.03, saturation: 1.0 }, lin: [1.0, 0] },
  summer: { modulate: { brightness: 1.05, saturation: 1.08 }, lin: [1.0, 2], recomb: [[1.03, 0, 0], [0, 1.0, 0], [0, 0, 0.95]] },
  autumn: { modulate: { brightness: 1.0, saturation: 0.95, hue: -6 }, lin: [1.0, 0], recomb: [[1.03, 0, 0], [0, 1.0, 0], [0, 0, 0.95]] },
  bright: { modulate: { brightness: 1.09, saturation: 1.02 }, lin: [1.04, 4] },
};

/** Mockup asset folder + file for each mark (sections/*, emails/<family>/assets). */
const MARK_SOURCES: Record<string, string> = {
  'lockup-record': 'emails/monday/assets/s1-lockup-record.png',
  'lockup-record-night': 'emails/monday/assets/s1-lockup-record-night.png',
  'lockup-h': 'emails/lifecycle/assets/s1-lockup-h.png',
  'lockup-h-night': 'emails/lifecycle/assets/s1-lockup-h-night.png',
  'flag-weekend': 'emails/thursday/assets/s1-flag-weekend.png',
  'flag-weekend-night': 'emails/thursday/assets/s1-flag-weekend-night.png',
  'byline-record': 'emails/monday/assets/s3-byline-record.png',
  'byline-record-night': 'emails/monday/assets/s3-byline-record-night.png',
  'byline-weekend': 'emails/thursday/assets/s3-byline-weekend.png',
  'byline-weekend-night': 'emails/thursday/assets/s3-byline-weekend-night.png',
  'byline-blend': 'sections/S3/assets/byline-blend.png',
  'byline-blend-night': 'sections/S3/assets/byline-blend-night.png',
  'seal-desk': 'sections/S10/assets/seal-desk.png',
  'seal-desk-night': 'sections/S10/assets/seal-desk-night.png',
  'plane-weekend': 'sections/S10/assets/plane-weekend.png',
  'plane-weekend-night': 'sections/S10/assets/plane-weekend-night.png',
  'skyline-footer': 'sections/S10/assets/skyline-footer.png',
  'skyline-footer-night': 'sections/S10/assets/skyline-footer-night.png',
  'stamp-cw-pick': 'sections/S6/assets/stamp-cw-pick.png',
  'stub-skyline': 'sections/S6/assets/stub-skyline.png',
  'stub-skyline-night': 'sections/S6/assets/stub-skyline-night.png',
  'stamp-record': 'sections/S7/assets/stamp-record.png',
  'stamp-weekend': 'sections/S7/assets/stamp-weekend.png',
  'stamp-both': 'sections/S7/assets/stamp-both.png',
  'badge-seal': 'sections/S7/assets/badge-seal.png',
  'seal-approved': 'sections/S8/assets/seal-approved.png',
  'seal-approved-night': 'sections/S8/assets/seal-approved-night.png',
  'postmark-cw-pick': 'sections/S8/assets/postmark-cw-pick.png',
  'postmark-cw-pick-night': 'sections/S8/assets/postmark-cw-pick-night.png',
  'horizon-fri': 'sections/S4/assets/horizon-fri.png',
  'horizon-sat': 'sections/S4/assets/horizon-sat.png',
  'horizon-sun': 'sections/S4/assets/horizon-sun.png',
  'stop-emblem-white': 'sections/S9/assets/s9-emblem-white.png',
  'stop-band-skyline': 'sections/S9/assets/s9-band-skyline.png',
  'stop-siren': 'sections/S9/assets/s9-siren-roundel.png',
};

async function jpegUnderBudget(pipeline: () => sharp.Sharp, out: string): Promise<number> {
  for (let q = 74; q >= 50; q -= 3) {
    await pipeline().jpeg({ quality: q, mozjpeg: true, progressive: true }).toFile(out);
    if (statSync(out).size <= COVER_BUDGET_BYTES) return q;
  }
  throw new Error(`${out} is still over ${COVER_BUDGET_BYTES} bytes at q50`);
}

async function main(): Promise<void> {
  mkdirSync(join(ROOT, 'brand/email-covers'), { recursive: true });
  mkdirSync(join(ROOT, 'brand/email-marks'), { recursive: true });

  for (const [key, cover] of Object.entries(COVERS)) {
    const out = join(ROOT, cover.path);
    const grade = key.startsWith('envelope-') ? GRADES[key.slice('envelope-'.length)] : undefined;
    let q: number;
    if (grade) {
      q = await jpegUnderBudget(() => {
        let p = sharp(ENVELOPE).extract({ left: 96, top: 22, width: 1120, height: 746 }).resize(1056, 704)
          .modulate(grade.modulate).linear(grade.lin[0], grade.lin[1]);
        if (grade.recomb) p = p.recomb(grade.recomb);
        return p;
      }, out);
    } else {
      const src = join(SRC, 'gen', cover.source ?? '');
      if (!existsSync(src)) throw new Error(`missing cover source ${src}`);
      q = await jpegUnderBudget(() => sharp(src).resize(1056, 704, { fit: 'cover', position: 'centre' }).sharpen({ sigma: 0.5 }), out);
    }
    console.log(`${cover.path}  q${q}  ${(statSync(out).size / 1024).toFixed(1)} KB`);
  }

  for (const [key, mark] of Object.entries(MARKS)) {
    const rel = MARK_SOURCES[key];
    if (!rel) throw new Error(`no source for mark ${key}`);
    copyFileSync(join(SRC, rel), join(ROOT, mark.path));
    console.log(`${mark.path}  ${(statSync(join(ROOT, mark.path)).size / 1024).toFixed(1)} KB`);
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
