/**
 * Queue approved, ready-made partner posts (paid Featured partner graphics)
 * on the Instagram publish queue, so ops-hourly posts them at their time.
 *
 *   npx tsx scripts/ops/queue-partner-posts.ts scripts/ops/partner-posts/<file>.json [--apply]
 *
 * Only for posts a person already approved on a preview. The image is used as
 * is (no re-render), the post is marked sponsored and must say "Featured
 * partner" in its first line (checkDraft enforces it at publish time).
 * Reports only without --apply; an id that already exists is left alone.
 */
import { readFile } from 'node:fs/promises';
import { COLLECTIONS, opsDb } from './lib/firebase';
import { brandKit } from './lib/brand';
import { checkDraft } from './lib/posts';
import { DAILY_DESIGN_VERSION } from './lib/renderDaily';
import type { BrandId, OpsPost } from '../../src/types/ops';

interface Spec { id: string; brand: BrandId; scheduledFor: string; relevantUntil: string; image: string; link: string; headline: string; altText: string; caption: string }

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
    const head = await fetch(s.image, { method: 'HEAD' });
    if (!head.ok || !/image\/jpe?g/.test(head.headers.get('content-type') ?? '')) throw new Error(`${s.id}: image must be a live JPEG (${head.status} ${head.headers.get('content-type')})`);
    const imageText = { eyebrow: 'Featured partner', headline: s.headline, details: [], footer: '' };
    const problems = checkDraft({ caption: s.caption, altText: s.altText, imageText }, brandKit(s.brand), { sponsored: true });
    if (problems.length) throw new Error(`${s.id}: ${problems.join(' ')}`);
    const post: OpsPost = {
      id: s.id, brand: s.brand, template: 'partner', status: 'approved', fingerprint: `partner|${s.id}`,
      entityIds: [], entityStarts: {}, sourceUrls: [s.link], facts: 'Ready-made Featured partner graphic, approved by Aldo on a preview.',
      caption: s.caption, altText: s.altText, link: s.link, imageText, imageUrl: s.image, imageUrls: null, videoUrl: null,
      designVersion: DAILY_DESIGN_VERSION, imagePath: null, warnings: [], sponsored: true,
      relevantUntil: Date.parse(s.relevantUntil), suggestedFor: when, scheduledFor: when,
      draftedBy: 'claude', createdAt: now, updatedAt: now, reviewedByEmail: 'aldo (chat approval)', reviewedAt: now,
    };
    const ref = db.collection(COLLECTIONS.posts).doc(s.id);
    if ((await ref.get()).exists) { console.log(`${s.id}: already queued, left alone`); continue; }
    if (!apply) { console.log(`${s.id}: OK, would queue for ${new Date(when).toISOString()}`); continue; }
    await ref.create(post);
    console.log(`${s.id}: queued for ${new Date(when).toISOString()}`);
  }
}
main().catch(error => { console.error(error); process.exit(1); });
