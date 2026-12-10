/**
 * Queue approved, ready-made posts on the Instagram publish queue, so
 * ops-hourly posts them at their time: paid Featured partner graphics, and
 * (with "sponsored": false) our own designed posts, carousels and Reels.
 *
 *   npx tsx scripts/ops/queue-partner-posts.ts scripts/ops/partner-posts/<file>.json [--apply]
 *
 * Only for posts a person already approved on a preview. Images are used as
 * is (no re-render). Sponsored posts (the default) must say "Featured partner"
 * in their first line (checkDraft enforces it at publish time).
 * Optional per spec: "images" (2 to 10 JPEG slides, a carousel; "image" is the
 * first one), "video" (an MP4 Reel; "image" is its cover), "template".
 * Reports only without --apply; an id that already exists is left alone.
 * "replaces": id of an earlier queued post this one corrects; with --apply that
 * post is withdrawn (status rejected) if it has not been published yet.
 */
import { readFile } from 'node:fs/promises';
import { COLLECTIONS, opsDb } from './lib/firebase';
import { brandKit } from './lib/brand';
import { checkDraft } from './lib/posts';
import { DAILY_DESIGN_VERSION } from './lib/renderDaily';
import type { BrandId, OpsPost } from '../../src/types/ops';

interface Spec { id: string; brand: BrandId; scheduledFor: string; relevantUntil: string; image: string; link: string; headline: string; altText: string; caption: string; sponsored?: boolean; images?: string[]; video?: string; template?: OpsPost['template']; facts?: string; replaces?: string }

const live = async (url: string, type: RegExp, id: string) => {
  const head = await fetch(url, { method: 'HEAD' });
  if (!head.ok || !type.test(head.headers.get('content-type') ?? '')) throw new Error(`${id}: ${url} must be live (${head.status} ${head.headers.get('content-type')})`);
};

const file = process.argv[2];
const apply = process.argv.includes('--apply');
if (!file || file.startsWith('--')) throw new Error('Usage: queue-partner-posts.ts <spec.json> [--apply]');

async function main() {
  const specs = JSON.parse(await readFile(file, 'utf8')) as Spec[];
  const db = opsDb();
  const now = Date.now();
  for (const s of specs) {
    const when = Date.parse(s.scheduledFor);
    if (!Number.isFinite(when) || when < now) throw new Error(`${s.id}: scheduledFor must be a future time`);
    const sponsored = s.sponsored ?? true;
    for (const url of [s.image, ...(s.images ?? [])]) await live(url, /image\/jpe?g/, s.id);
    if (s.video) await live(s.video, /video\/mp4/, s.id);
    if (s.images && (s.images.length < 2 || s.images.length > 10)) throw new Error(`${s.id}: a carousel needs 2 to 10 images`);
    const imageText = { eyebrow: sponsored ? 'Featured partner' : '', headline: s.headline, details: [], footer: '' };
    const problems = checkDraft({ caption: s.caption, altText: s.altText, imageText }, brandKit(s.brand), { sponsored });
    if (problems.length) throw new Error(`${s.id}: ${problems.join(' ')}`);
    const post: OpsPost = {
      id: s.id, brand: s.brand, template: s.template ?? (sponsored ? 'partner' : 'slide'), status: 'approved', fingerprint: `${sponsored ? 'partner' : 'custom'}|${s.id}`,
      entityIds: [], entityStarts: {}, sourceUrls: [s.link], facts: s.facts ?? (sponsored ? 'Ready-made Featured partner graphic, approved by Aldo on a preview.' : 'Ready-made post, approved by Aldo on a preview.'),
      caption: s.caption, altText: s.altText, link: s.link, imageText, imageUrl: s.image, imageUrls: s.images ?? null, videoUrl: s.video ?? null,
      designVersion: DAILY_DESIGN_VERSION, imagePath: null, warnings: [], sponsored,
      relevantUntil: Date.parse(s.relevantUntil), suggestedFor: when, scheduledFor: when,
      draftedBy: 'claude', createdAt: now, updatedAt: now, reviewedByEmail: 'aldo (chat approval)', reviewedAt: now,
    };
    if (s.replaces) {
      const old = db.collection(COLLECTIONS.posts).doc(s.replaces);
      const snap = await old.get();
      const status = snap.exists ? String(snap.get('status')) : 'missing';
      if (status === 'published') throw new Error(`${s.id}: ${s.replaces} is already published; fix it on Instagram instead`);
      if (status === 'approved' || status === 'drafted') {
        if (apply) { await old.update({ status: 'rejected', note: `Replaced by ${s.id}.`, updatedAt: now }); console.log(`${s.replaces}: withdrawn (replaced by ${s.id})`); }
        else console.log(`${s.replaces}: would be withdrawn (status ${status})`);
      } else console.log(`${s.replaces}: status ${status}, nothing to withdraw`);
    }
    const ref = db.collection(COLLECTIONS.posts).doc(s.id);
    if ((await ref.get()).exists) { console.log(`${s.id}: already queued, left alone`); continue; }
    if (!apply) { console.log(`${s.id}: OK, would queue for ${new Date(when).toISOString()}`); continue; }
    await ref.create(post);
    console.log(`${s.id}: queued for ${new Date(when).toISOString()}`);
  }
}
main().catch(error => { console.error(error); process.exit(1); });
