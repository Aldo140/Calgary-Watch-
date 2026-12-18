// Instagram post jobs: draft new candidates, re-draft on request, expire stale
// drafts, flag published posts whose listing changed, and publish approved posts.

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Firestore } from 'firebase-admin/firestore';
import type { BrandId, OpsPost, PostTemplate } from '../../../src/types/ops';
import { BRANDS, ROOT, brandKit, playbook, type BrandKit } from '../lib/brand';
import { claudeConfigured, extractBrief, writePost } from '../lib/claude';
import { COLLECTIONS, uploadImage, uploadVideo } from '../lib/firebase';
import { publishCarousel, publishImage, publishReel } from '../lib/instagram';
import { facebookPage, publishFacebookReel, publishFacebookPhotos } from '../lib/facebook';
import { currentToken } from './igTokens';
import { bestCaptions } from './insights';
import { featuredListings, type CoordinatorDoc } from './coordinator';
import { IG_NOTES_DOC, notesForPrompt, type IgNote } from '../lib/igNotes';
import { checkDraft, happenings, roundupHeadline, selectCandidates, templateDraft, reelSlides, type Candidate, type DiscoveryIndex, type Draft } from '../lib/posts';
import { makeReel } from '../lib/reel';
import { renderPost, renderReelBackdrop } from '../lib/render';
import { DAILY_DESIGN_VERSION } from '../lib/renderDaily';
import { calgaryDate, nextSlot } from '../lib/time';
import { calgaryDateTimeFormat } from '../../../src/lib/calgaryTz.js';

type Log = (m: string) => void;
const postId = (fingerprint: string) => `post-${createHash('sha256').update(fingerprint).digest('hex').slice(0, 20)}`;

/** Claude's draft checked against the brand; the template draft when there is no key or it fails. */
async function writeDraft(c: Pick<Candidate, 'template' | 'title' | 'facts' | 'link'> & { items?: Candidate['items']; format?: Candidate['format'] }, kit: BrandKit, base: Draft, note: string, log: Log, direction: string | null = null, notes: string | null = null): Promise<{ draft: Draft; warnings: string[]; by: 'claude' | 'template' }> {
  if (!claudeConfigured()) return { draft: base, warnings: checkDraft(base, kit), by: 'template' };
  try {
    const w = await writePost(kit, {
      kind: c.format === 'reel' ? (c.title.startsWith('Tonight') ? 'Tonight roundup Reel (open with one plain line about tonight; then one line per plan with its time)' : 'weekend roundup Reel (open with one plain line about the weekend; then one line per plan with its day)') : c.template === 'roundup' ? 'roundup of several listings' : c.template === 'update' ? 'news or city update' : 'single listing',
      title: c.title + (note ? `\nReviewer's note for this redraft: ${note}` : ''),
      facts: c.facts, link: c.link, sponsored: c.template === 'partner',
    }, { playbook: playbook(kit.id), direction, notes: kit.id === 'calgarydaily' ? notes : null });
    // The image keeps the plain facts (clean names, times, places) from the template. Listing posts
    // keep the event's own name as the headline; on a roundup Claude's opening line becomes the blurb.
    const listing = c.template === 'roundup' || c.template === 'event';
    const headline = listing ? base.imageText.headline : (w.headline || base.imageText.headline);
    const blurb = c.template === 'roundup' && w.headline && w.headline.length <= 60 ? w.headline : base.imageText.blurb;
    const draft: Draft = { caption: w.caption, altText: w.altText, imageText: { ...base.imageText, headline, blurb } };
    const problems = checkDraft(draft, kit, { sponsored: c.template === 'partner' });
    if (problems.length) {
      log(`  Claude draft failed checks (${problems.join(' ')}); using the template draft.`);
      return { draft: base, warnings: [`Claude's draft was replaced by the template: ${problems.join(' ')}`, ...checkDraft(base, kit)], by: 'template' };
    }
    return { draft, warnings: [], by: 'claude' };
  } catch (e) {
    log(`  Claude unavailable (${e instanceof Error ? e.message : e}); using the template draft.`);
    return { draft: base, warnings: [`Drafted from the template because Claude failed: ${e instanceof Error ? e.message : e}`], by: 'template' };
  }
}

/** Aldo's notes from Telegram (/ig), as prompt lines. */
async function aldosNotes(db: Firestore): Promise<string | null> {
  const doc = (await db.collection(COLLECTIONS.health).doc(IG_NOTES_DOC).get()).data() as { notes?: IgNote[] } | undefined;
  return notesForPrompt(doc?.notes ?? []);
}

async function renderAndStore(id: string, kit: BrandKit, template: PostTemplate, draft: Draft, dryDir: string | null): Promise<{ imageUrl: string | null; imagePath: string | null }> {
  const png = await renderPost(kit, template, draft.imageText);
  if (dryDir) {
    await writeFile(join(dryDir, `${id}.png`), png);
    return { imageUrl: null, imagePath: join(dryDir, `${id}.png`) };
  }
  const path = `ops/posts/${id}-${Date.now()}.png`;
  return { imageUrl: await uploadImage(path, png), imagePath: path };
}

function entityStarts(c: Candidate): Record<string, string> {
  return Object.fromEntries(c.items.map(h => [h.entity.id, new Date(h.start).toISOString()]));
}

export async function draftPosts(db: Firestore | null, index: DiscoveryIndex, now: number, log: Log): Promise<number> {
  const dryDir = db ? null : join(ROOT, 'brand', 'preview', 'dry-run');
  if (dryDir) await mkdir(dryDir, { recursive: true });
  const queued = new Set<string>();
  // Which of today's posting slots already hold a post, per brand (so a second run never double-books).
  const booked = new Map<string, Set<string>>();
  const today = calgaryDate(now);
  if (db) (await db.collection(COLLECTIONS.posts).where('status', 'in', ['drafted', 'approved', 'published']).select('brand', 'scheduledFor', 'suggestedFor', 'publishedAt', 'reviewedByEmail', 'draftedBy', 'fingerprint').get()).forEach(d => {
    if (String(d.get('fingerprint') ?? '').includes('|draft|')) return; // hand-written posts don't use the program's slots
    const at = d.get('scheduledFor') ?? d.get('suggestedFor') ?? d.get('publishedAt');
    if (!at || calgaryDate(at) !== today) return;
    const set = booked.get(d.get('brand')) ?? new Set<string>();
    set.add(calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at)));
    booked.set(d.get('brand'), set);
  });
  const recent = new Map<string, Set<string>>();
  if (db) (await db.collection(COLLECTIONS.posts).select('fingerprint', 'brand', 'entityIds', 'createdAt').get()).forEach(d => {
    queued.add(d.get('fingerprint'));
    if ((d.get('createdAt') ?? 0) > now - 2 * 86_400_000) {
      const set = recent.get(d.get('brand')) ?? new Set<string>();
      for (const id of d.get('entityIds') ?? []) set.add(id);
      recent.set(d.get('brand'), set);
    }
  });

  // The account's best-performing captions join the voice examples, so the writer leans toward what works.
  const published = db ? (await db.collection(COLLECTIONS.posts).where('status', '==', 'published').get()).docs.map(d => d.data() as OpsPost) : [];
  // The week's content plan: direction for the writer and the listings it wants featured.
  const plan = db ? ((await db.collection(COLLECTIONS.health).doc('coordinator').get()).data() as CoordinatorDoc | undefined) ?? null : null;
  const notes = db ? await aldosNotes(db) : null;

  let made = 0;
  for (const brand of BRANDS) {
    const kit = brandKit(brand);
    if (kit.autoDraft === false) continue;
    const best = bestCaptions(published, brand, now);
    const writerKit: BrandKit = best.length ? { ...kit, voice: { ...kit.voice, examples: [...kit.voice.examples, ...best] } } : kit;
    // Leave room for posts already waiting: don't pile up more drafts than a day's worth.
    let waiting = 0;
    if (db) waiting = (await db.collection(COLLECTIONS.posts).where('status', '==', 'drafted').select('brand').get()).docs.filter(d => d.get('brand') === brand).length;
    if (waiting >= kit.postsPerDay * 3) { log(`${brand}: ${waiting} drafts already waiting for review; not adding more.`); continue; }

    const direction = brand === 'calgarydaily' ? plan?.direction ?? null : null;
    for (const c of selectCandidates(index, kit, now, queued, recent.get(brand), booked.get(brand), brand === 'calgarydaily' ? featuredListings(plan) : undefined)) {
      const id = postId(c.fingerprint);
      const { draft, warnings, by } = await writeDraft(c, writerKit, templateDraft(c, kit), '', log, direction, notes);
      let image: { imageUrl: string | null; imagePath: string | null };
      let videoUrl: string | null = null;
      // The cover doubles as the post image (and the site's thumbnail).
      const slides = c.format === 'reel' ? reelSlides(c) : [];
      const pngs = await Promise.all(slides.map(sl => renderPost(kit, sl.template, sl)));
      let mp4: Buffer | null = null;
      if (c.format === 'reel') {
        try { mp4 = await makeReel(pngs, { backdrop: await renderReelBackdrop() }); } catch (e) {
          // A weekend Reel has no image version; Tonight falls back to its usual roundup image.
          log(`  reel failed (${e instanceof Error ? e.message : e})${c.fingerprint.includes('|tonight|') ? '; posting Tonight as an image' : '; skipped'}`);
          if (!c.fingerprint.includes('|tonight|')) continue;
        }
      }
      if (mp4) {
        if (dryDir) {
          await writeFile(join(dryDir, `${id}.mp4`), mp4);
          await writeFile(join(dryDir, `${id}.png`), pngs[0]);
          image = { imageUrl: null, imagePath: join(dryDir, `${id}.png`) };
        } else {
          const path = `ops/reels/${id}-${Date.now()}`;
          videoUrl = await uploadVideo(`${path}.mp4`, mp4);
          image = { imageUrl: await uploadImage(`${path}.png`, pngs[0]), imagePath: `${path}.png` };
        }
        draft.imageText = slides[0];
        log(`  rendered reel: ${slides.length} slides, ${Math.round(mp4.length / 1024)} KB`);
      } else {
        image = await renderAndStore(id, kit, c.template, draft, dryDir);
      }
      const post: OpsPost = {
        id, brand, template: c.template, status: 'drafted', fingerprint: c.fingerprint,
        entityIds: c.items.map(i => i.entity.id), entityStarts: entityStarts(c),
        sourceUrls: [...new Set(c.items.map(i => i.sourceUrl))], facts: c.facts,
        caption: draft.caption, altText: draft.altText, link: c.link, imageText: draft.imageText,
        ...image, ...(videoUrl ? { videoUrl } : {}),
        warnings: kit.confirmed ? warnings : [`${kit.name} brand kit is provisional: ${kit.confirmNote ?? ''}`, ...warnings],
        sponsored: false, relevantUntil: c.relevantUntil, suggestedFor: c.suggestedFor, scheduledFor: null,
        draftedBy: by, createdAt: now, updatedAt: now,
        ...(brand === 'calgarydaily' ? { designVersion: DAILY_DESIGN_VERSION } : {}),
      };
      if (db) await db.collection(COLLECTIONS.posts).doc(id).create(post).catch(e => log(`  skipped ${id}: ${e.message}`));
      else await writeFile(join(dryDir!, `${id}.json`), JSON.stringify(post, null, 2));
      queued.add(c.fingerprint);
      made++;
      log(`${brand}: drafted "${c.title}" (${c.template}, ${by})`);
    }
  }
  return made;
}

/** Re-draft posts a reviewer sent back, and draft CalgaryDaily briefs from a source URL. */
export async function redraftAndBriefs(db: Firestore, now: number, log: Log): Promise<void> {
  const snap = await db.collection(COLLECTIONS.posts).where('status', 'in', ['redraft', 'requested']).get();
  const notes = snap.empty ? null : await aldosNotes(db);
  for (const doc of snap.docs) {
    const p = doc.data() as OpsPost;
    const kit = brandKit(p.brand);
    let facts = p.facts, title = p.imageText?.headline ?? '', template = p.template, sourceUrls = p.sourceUrls;
    const warnings: string[] = [];

    if (p.status === 'requested') {
      if (!p.requestUrl) { await doc.ref.update({ status: 'rejected', note: 'No source URL given.', updatedAt: now }); continue; }
      if (!claudeConfigured()) { log(`brief ${p.id}: waiting for ANTHROPIC_API_KEY`); continue; }
      try {
        const res = await fetch(p.requestUrl, { headers: { 'user-agent': 'CalgaryWatchBot/1.0 (+https://calgarywatch.ca)' }, signal: AbortSignal.timeout(20_000) });
        const text = (await res.text()).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        const brief = await extractBrief(text, p.requestUrl, p.note ?? '');
        if (!brief.usable) { await doc.ref.update({ status: 'rejected', note: `Not drafted: ${brief.reason}`, updatedAt: now }); continue; }
        facts = `${brief.facts}\nSource: ${p.requestUrl}`; title = brief.title; template = 'update'; sourceUrls = [p.requestUrl];
        if (brief.sensitive) warnings.push('Sensitive story (crime, emergency or a private person). Check the wording and the source before approving.');
      } catch (e) {
        await doc.ref.update({ error: `Could not read the source page: ${e instanceof Error ? e.message : e}`, updatedAt: now });
        continue;
      }
    }

    const base: Draft = p.status === 'requested'
      ? { caption: `${title}\n\nSource: ${sourceUrls[0]}\n\n${kit.hashtags.join(' ')}`, altText: title, imageText: { eyebrow: `UPDATE · ${calgaryDate(now)}`, headline: title.slice(0, 60), details: [], footer: kit.site.replace(/^https?:\/\//, '') } }
      : { caption: p.caption, altText: p.altText, imageText: p.imageText };
    const { draft, warnings: w, by } = await writeDraft({ template, title, facts, link: p.link || kit.linkInBio }, kit, base, p.status === 'redraft' ? (p.note ?? '') : '', log, null, notes);
    if (p.status === 'requested' && by === 'claude') {
      // Briefs: the image carries the headline and the source, nothing Claude could embellish.
      draft.imageText.details = [`Source: ${new URL(sourceUrls[0]).hostname.replace(/^www\./, '')}`];
    }
    const image = await renderAndStore(p.id, kit, template, draft, null);
    await doc.ref.update({
      status: 'drafted', template, facts, sourceUrls, caption: draft.caption, altText: draft.altText, imageText: draft.imageText,
      ...image, warnings: [...warnings, ...w], draftedBy: by, link: p.link || kit.linkInBio,
      suggestedFor: nextSlot(now, kit.postingSlots), updatedAt: now, error: null,
    });
    log(`${p.brand}: ${p.status === 'requested' ? 'drafted brief' : 'redrafted'} ${p.id}`);
  }
}

/** Expire drafts whose date passed; flag published posts whose listing changed or was cancelled. */
export async function monitorPosts(db: Firestore, index: DiscoveryIndex, now: number, log: Log): Promise<void> {
  const stale = await db.collection(COLLECTIONS.posts).where('status', 'in', ['drafted', 'approved', 'redraft']).get();
  for (const d of stale.docs) {
    if (!BRANDS.includes(d.get('brand'))) {
      await d.ref.update({ status: 'rejected', note: `${brandKit(d.get('brand')).name} no longer posts on its own account.`, updatedAt: now });
      log(`retired ${d.id} (account switched off)`);
      continue;
    }
    // Automatic listing posts written in an older look and voice are cleared, so the drafting step
    // (which runs next) writes them again. Hand-written and hand-approved posts are left alone.
    const auto = !String(d.get('fingerprint') ?? '').includes('|draft|') && !d.get('videoUrl') && (d.get('status') === 'drafted' || String(d.get('reviewedByEmail') ?? '').startsWith('auto'));
    if (auto && d.get('brand') === 'calgarydaily' && (d.get('designVersion') ?? 1) < DAILY_DESIGN_VERSION) {
      await d.ref.delete();
      log(`cleared ${d.id} to redraft in the current voice and design`);
      continue;
    }
    const until = d.get('relevantUntil');
    if (until && until < now) { await d.ref.update({ status: 'expired', updatedAt: now }); log(`expired ${d.id}`); }
  }
  const current = new Map<string, number[]>();
  for (const h of happenings(index)) current.set(h.entity.id, [...(current.get(h.entity.id) ?? []), h.start]);
  const published = (await db.collection(COLLECTIONS.posts).where('status', '==', 'published').get()).docs.filter(d => (d.get('relevantUntil') ?? 0) > now);
  for (const d of published) {
    const p = d.data() as OpsPost;
    const problems: string[] = [];
    for (const [id, start] of Object.entries(p.entityStarts ?? {})) {
      const starts = current.get(id);
      if (!starts) problems.push(`A listing in this post was removed or cancelled (${id}).`);
      else if (!starts.includes(Date.parse(start))) problems.push(`A listing's time changed from ${start}.`);
    }
    if (problems.length) {
      await d.ref.update({ status: 'needs-correction', correction: problems.join(' '), updatedAt: now });
      log(`needs correction: ${d.id} — ${problems.join(' ')}`);
    }
  }
}

export async function publishDue(db: Firestore, now: number, log: Log): Promise<void> {
  // A manual run can publish approved posts before their slot (OPS_PUBLISH_NOW, ops-hourly.yml input).
  const force = process.env.OPS_PUBLISH_NOW === '1';
  // Single-field queries only, filtered here: the queue is small and this needs no composite indexes.
  const due = (await db.collection(COLLECTIONS.posts).where('status', '==', 'approved').get()).docs.filter(d => force || (d.get('scheduledFor') ?? Infinity) <= now);
  const publishedToday = new Map<BrandId, number>();
  const today = calgaryDate(now);
  const recent = await db.collection(COLLECTIONS.posts).where('publishedAt', '>=', now - 36 * 3_600_000).get();
  for (const d of recent.docs) if (calgaryDate(d.get('publishedAt')) === today) publishedToday.set(d.get('brand'), (publishedToday.get(d.get('brand')) ?? 0) + 1);

  for (const doc of due) {
    const p = doc.data() as OpsPost;
    const kit = brandKit(p.brand);
    const token = await currentToken(db, p.brand);
    const hold = async (error: string) => { await doc.ref.update({ error, updatedAt: now }); log(`held ${p.id}: ${error}`); };
    if (!token) { await hold(`No Instagram token for ${kit.name} yet (IG_TOKEN_${p.brand.toUpperCase()}).`); continue; }
    if (!kit.confirmed) { await hold(`${kit.name} brand kit is still provisional; confirm brand/${p.brand}.json first.`); continue; }
    if (!p.imageUrl) { await hold('No image.'); continue; }
    if (p.relevantUntil && p.relevantUntil < now) { await doc.ref.update({ status: 'expired', updatedAt: now }); continue; }
    if (p.publishingAt && now - p.publishingAt < 30 * 60_000) continue;
    if ((publishedToday.get(p.brand) ?? 0) >= kit.postsPerDay + 3) { await hold(`Daily limit reached (${kit.postsPerDay + 3}); will post next slot.`); await doc.ref.update({ scheduledFor: nextSlot(now, kit.postingSlots) }); continue; }
    // A roundup headline that repeats the date already in its label gets trimmed and re-rendered before it goes out.
    const trimmed = p.template === 'roundup' ? roundupHeadline(p.imageText.headline) : p.imageText.headline;
    if (trimmed !== p.imageText.headline) {
      p.imageText = { ...p.imageText, headline: trimmed };
      const stored = await renderAndStore(p.id, kit, 'roundup', { caption: p.caption, altText: p.altText, imageText: p.imageText }, null);
      if (stored.imageUrl) p.imageUrl = stored.imageUrl;
      await doc.ref.update({ imageText: p.imageText, imageUrl: p.imageUrl });
    }
    // Single-image CalgaryDaily posts drafted in an older look go out in the current one.
    if (p.brand === 'calgarydaily' && (p.designVersion ?? 1) < DAILY_DESIGN_VERSION && !(p.imageUrls?.length) && !p.videoUrl) {
      const stored = await renderAndStore(p.id, kit, p.template, { caption: p.caption, altText: p.altText, imageText: p.imageText }, null);
      if (stored.imageUrl) p.imageUrl = stored.imageUrl;
      await doc.ref.update({ imageUrl: p.imageUrl, designVersion: DAILY_DESIGN_VERSION });
      log(`re-rendered ${p.id} in the current design`);
    }
    const imageUrl = p.imageUrl;
    const problems = checkDraft({ caption: p.caption, altText: p.altText, imageText: p.imageText }, kit, { sponsored: p.sponsored });
    if (problems.length) { await hold(`Fails brand checks: ${problems.join(' ')}`); continue; }

    await doc.ref.update({ publishingAt: now });
    try {
      const r = p.videoUrl
        ? await publishReel(token, kit.handle, p.videoUrl, p.imageUrl, p.caption)
        : (p.imageUrls?.length ?? 0) > 1
          ? await publishCarousel(token, kit.handle, p.imageUrls!, p.caption)
          : await publishImage(token, kit.handle, imageUrl, p.caption, p.altText);
      await doc.ref.update({ status: 'published', publishedAt: Date.now(), igMediaId: r.mediaId, permalink: r.permalink, error: null, publishingAt: null, updatedAt: Date.now() });
      publishedToday.set(p.brand, (publishedToday.get(p.brand) ?? 0) + 1);
      log(`published ${p.id} → ${r.permalink ?? r.mediaId}`);
    } catch (e) {
      const attempts = (p.attempts ?? 0) + 1;
      await doc.ref.update({ attempts, error: e instanceof Error ? e.message : String(e), publishingAt: null, status: attempts >= 3 ? 'failed' : 'approved', updatedAt: Date.now() });
      log(`publish failed for ${p.id} (attempt ${attempts}): ${e instanceof Error ? e.message : e}`);
    }
  }
}

/**
 * Viral reels that went out on Instagram also go to the brand's Facebook Page
 * (brand kit "facebook"). Runs after publishing, so a Facebook problem never
 * holds the Instagram post; it is retried up to 3 times and the error is kept
 * on the post (fbError) for the health report.
 */
export async function crosspostFacebook(db: Firestore, now: number, log: Log): Promise<void> {
  const recent = await db.collection(COLLECTIONS.posts).where('publishedAt', '>=', now - 24 * 3_600_000).get();
  const pages = new Map<string, Promise<{ id: string; token: string }>>();
  for (const doc of recent.docs) {
    const p = doc.data() as OpsPost & { fbVideoId?: string | null; fbPostId?: string | null; fbAttempts?: number; fbError?: string | null };
    const fb = brandKit(p.brand).facebook;
    // Viral reels go up as Page Reels; Arctos educational and "Steal this" carousels ("-edu-"/"-steal-" ids) as photo posts.
    const reel = !!p.videoUrl && p.id.includes('-viral-');
    const photos = !p.videoUrl && (p.id.includes('-edu-') || p.id.includes('-steal-')) && !!(p.imageUrls?.length || p.imageUrl);
    if (!fb || !(reel || photos) || p.fbVideoId || p.fbPostId || (p.fbAttempts ?? 0) >= 3) continue;
    const token = process.env[fb.tokenEnv];
    if (!token) { log(`facebook: ${fb.tokenEnv} not set; ${p.id} not cross-posted.`); continue; }
    const attempts = (p.fbAttempts ?? 0) + 1;
    try {
      const key = `${fb.tokenEnv}|${fb.page}`;
      if (!pages.has(key)) pages.set(key, facebookPage(token, fb.page));
      const page = await pages.get(key)!;
      if (photos) {
        const r = await publishFacebookPhotos(page.id, page.token, p.imageUrls?.length ? p.imageUrls : [p.imageUrl!], p.caption);
        await doc.ref.update({ fbPostId: r.postId, fbError: null, fbAttempts: attempts, updatedAt: Date.now() });
        log(`facebook: ${p.id} → ${fb.page} (photos, post ${r.postId})`);
        continue;
      }
      const r = await publishFacebookReel(page.id, page.token, p.videoUrl!, p.caption);
      await doc.ref.update({ fbVideoId: r.videoId, fbError: null, fbAttempts: attempts, updatedAt: Date.now() });
      log(`facebook: ${p.id} → ${fb.page} (video ${r.videoId})`);
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      await doc.ref.update({ fbAttempts: attempts, fbError: error, updatedAt: Date.now() });
      log(`facebook: ${p.id} failed (attempt ${attempts}): ${error}`);
    }
  }
}

/**
 * Posts that may go out without a person approving them: event, market and
 * roundup posts built only from verified listings, with no warnings, for a
 * brand whose kit turns that category on (the owner opted CalgaryDaily in on
 * 2026-09-25, and for everything on 2026-10-10). Spotlights need the listing's
 * photo. News briefs, sensitive stories and paid posts always wait.
 */
export function autoPublishable(p: OpsPost): boolean {
  const kit = brandKit(p.brand);
  if (!kit.confirmed || p.sponsored || p.status !== 'drafted') return false;
  // "Everything" brands (Aldo, Dec 14: @calgarydaily is auto-approved, nothing waits for review):
  // any drafted post goes out on schedule unless it breaks a brand or Instagram rule. Info notes
  // ("check the facts", repost permission) don't hold it; only a live checkDraft problem does.
  if (kit.autoPublish.all) return checkDraft({ caption: p.caption, altText: p.altText, imageText: p.imageText }, kit).length === 0;
  if ((p.warnings ?? []).length) return false;
  if (p.template === 'roundup') return kit.autoPublish.roundups;
  // Text-only spotlights drew a median of 45 views, so only spotlights carrying the listing's real photo go out on their own.
  if (p.template === 'event') return Boolean(p.imageText.photo) && (p.fingerprint.includes('|market|') ? kit.autoPublish.markets : kit.autoPublish.events);
  return false;
}

export async function autoApprove(db: Firestore, now: number, log: Log): Promise<void> {
  const drafted = await db.collection(COLLECTIONS.posts).where('status', '==', 'drafted').get();
  for (const doc of drafted.docs) {
    const p = doc.data() as OpsPost;
    if (!autoPublishable(p)) continue;
    const kit = brandKit(p.brand);
    // A suggested slot that already passed moves to the next one, if the post is still useful then;
    // otherwise it goes out shortly (e.g. a "today" roundup approved mid-morning).
    const slot = p.suggestedFor && p.suggestedFor > now ? p.suggestedFor : nextSlot(now, kit.postingSlots);
    const when = p.relevantUntil && slot > p.relevantUntil ? now + 5 * 60_000 : slot;
    if (p.relevantUntil && when > p.relevantUntil) continue;
    await doc.ref.update({ status: 'approved', scheduledFor: when, reviewedByEmail: 'auto (brand rules)', reviewedAt: now, updatedAt: now });
    log(`auto-approved ${p.brand} "${p.imageText.headline}" for ${new Date(when).toISOString()}`);
  }
}

/**
 * One automatic post per slot. If two land on the same brand and time (for
 * example from two drafting runs), the roundup wins, then the earlier draft;
 * the other is skipped with a note. Hand-approved posts are never touched.
 */
export async function resolveDoubleBookings(db: Firestore, now: number, log: Log): Promise<void> {
  const approved = (await db.collection(COLLECTIONS.posts).where('status', '==', 'approved').get()).docs
    .filter(d => String(d.get('reviewedByEmail') ?? '').startsWith('auto') && d.get('scheduledFor'));
  const bySlot = new Map<string, typeof approved>();
  for (const d of approved) {
    const key = `${d.get('brand')}|${d.get('scheduledFor')}`;
    bySlot.set(key, [...(bySlot.get(key) ?? []), d]);
  }
  for (const group of bySlot.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => (a.get('template') === 'roundup' ? -1 : 0) - (b.get('template') === 'roundup' ? -1 : 0) || a.get('createdAt') - b.get('createdAt'));
    for (const d of group.slice(1)) {
      await d.ref.update({ status: 'rejected', note: 'Skipped automatically: another post already had this time slot.', updatedAt: now });
      log(`skipped double-booked ${d.id} ("${d.get('imageText')?.headline}")`);
    }
  }
}
