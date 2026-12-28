import { discoveryIndexingEnabled, sitemapInventory } from '../../src/lib/discoveryPublication';
/**
 * Calgary Watch — post-build SEO prerender
 *
 * Run automatically after `npm run build`:
 *   npx tsx scripts/seo/prerender.ts
 *
 * Why this exists: the app is a client-rendered SPA behind a catch-all rewrite,
 * so every URL previously served byte-identical HTML carrying the homepage's
 * title, description and Open Graph tags. Googlebot runs JavaScript and
 * eventually resolves the real tags, but Bing and every social scraper
 * (Facebook, LinkedIn, Slack, X) do not — sharing a link to /map showed
 * homepage metadata.
 *
 * This writes a real dist/<route>.html for each search route, plus selected
 * utility routes that need first-response noindex metadata. Firebase Hosting
 * and GitHub Pages both serve a matching static file
 * before falling through to the SPA rewrite, so crawlers get correct markup
 * while the app itself still boots and behaves exactly as before.
 *
 * Nothing about the runtime bundle changes — this only adds sibling HTML files.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRERENDER_OUTPUT_ROUTES, PRERENDER_ROUTES, PRODUCTION_ORIGIN } from '../../src/lib/seo.js';
import { discoveryRepository } from '../../src/data/discovery.js';
import { entityPath } from '../../src/lib/discovery.js';
import { buildSitemap } from '../../src/lib/discoverySeo.js';
import { outputPathForRoute, renderMovedHtml, renderNotFoundHtml, renderRetiredHtml, renderRouteHtml } from './rewriteHtml.js';
import inventory from '../../src/generated/discovery-index.json';
import type { DiscoveryEntity } from '../../src/types/discovery';
import { loadRoutePreloads, withRoutePreloads } from './routePreloads.js';
import { entryFor, mergeLedger, parseLedger, RETIRED_LEDGER_PATH, successorPath, nextEditionPath, type RetiredEntry } from '../../src/lib/retiredPages.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = join(REPO_ROOT, 'dist');

async function run(): Promise<void> {
  const shellPath = join(DIST, 'index.html');

  let shell: string;
  try {
    shell = await readFile(shellPath, 'utf8');
  } catch {
    console.error(`[prerender] ${shellPath} not found — run the build first.`);
    process.exit(1);
  }

  let written = 0;
  const preloadsFor = loadRoutePreloads(REPO_ROOT, DIST);
  // Claim invitations need a route even when the public listing is awaiting its owner.
  const claimRoutes = discoveryRepository.claimable()
    .filter(entity => ['event', 'market', 'business'].includes(entity.kind))
    .map(entity => `/claim/${encodeURIComponent(entity.id)}`);

  for (const route of new Set([...PRERENDER_OUTPUT_ROUTES, '/submit', ...discoveryRepository.list().map(entityPath), ...claimRoutes])) {
    const rendered = renderRouteHtml(shell, route, PRODUCTION_ORIGIN);
    const html = preloadsFor ? withRoutePreloads(rendered, preloadsFor(route)) : rendered;
    const outPath = join(DIST, outputPathForRoute(route));

    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, html, 'utf8');
    written += 1;
    console.log(`[prerender] ${route} → ${outPath.replace(REPO_ROOT + '/', '')}`);
  }

  const nextEdition = await writeNextEditionRedirects();
  written += await writeRetiredPages(new Set([...PRERENDER_OUTPUT_ROUTES, '/submit', ...discoveryRepository.list().map(entityPath), ...claimRoutes]));
  await writeFile(join(DIST, '404.html'), renderNotFoundHtml(shell), 'utf8');
  console.log(`[prerender] Wrote ${written} page(s) and 404.html.`);
  // Verified discovery inventory will be passed here by the publishing adapter.
  await writeFile(join(DIST, 'sitemap.xml'), buildSitemap(PRERENDER_ROUTES, discoveryIndexingEnabled ? discoveryRepository.list().filter(e => sitemapInventory(e) && !nextEdition.has(entityPath(e))) : [], PRODUCTION_ORIGIN), 'utf8');
}

/** The ledger the last deploy published; the checked-in seed when the live site can't be read. */
async function previousLedger(): Promise<RetiredEntry[]> {
  const seed = parseLedger(JSON.parse(await readFile(join(REPO_ROOT, 'scripts/seo/retired-pages-seed.json'), 'utf8')));
  if (process.env.RETIRED_LEDGER_OFFLINE === '1') return seed;
  try {
    const res = await fetch(`${PRODUCTION_ORIGIN}${RETIRED_LEDGER_PATH}`, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const live = parseLedger(await res.json());
    console.log(`[prerender] Retired-page ledger: ${live.length} entries from the live site.`);
    return mergeLedger(seed, live, new Date(0));
  } catch (error) {
    console.warn(`[prerender] Live retired-page ledger unavailable (${error instanceof Error ? error.message : String(error)}); using the checked-in seed.`);
    return seed;
  }
}

/**
 * A listing that is over, when its next edition is already listed (src/lib/retiredPages.ts
 * nextEditionPath): its page becomes a permanent redirect to the new edition.
 */
async function writeNextEditionRedirects(): Promise<Set<string>> {
  const now = new Date();
  const visible = discoveryRepository.list().filter(e => e.kind === 'event' || e.kind === 'market');
  const lastByMarket = new Map<string, number>();
  for (const o of discoveryRepository.occurrences()) {
    if (o.cancelled) continue;
    const t = Date.parse(o.end ?? o.start);
    if (Number.isFinite(t)) lastByMarket.set(o.marketId, Math.max(lastByMarket.get(o.marketId) ?? 0, t));
  }
  const bySlug = new Map(visible.map(e => [`${e.kind}:${e.slug}`, e]));
  const lastEnd = (e: { kind: string; slug: string; start?: string; end?: string }) => {
    const entity = bySlug.get(`${e.kind}:${e.slug}`);
    if (entity?.kind === 'market') return lastByMarket.get(entity.id) ?? Number.NaN;
    return Date.parse(e.end ?? e.start ?? '');
  };
  const plain = visible as unknown as { kind: string; slug: string; start?: string; end?: string }[];
  const sectionPath = (kind: string, slug: string) => entityPath({ kind, slug } as DiscoveryEntity);
  const moved = new Set<string>();
  for (const e of plain) {
    const target = nextEditionPath(entityPath(e as unknown as DiscoveryEntity), lastEnd(e), plain, sectionPath, now, lastEnd);
    if (!target) continue;
    const entity = bySlug.get(`${e.kind}:${e.slug}`)!;
    await writeFile(join(DIST, outputPathForRoute(entityPath(entity))), renderMovedHtml(target, entity.title, PRODUCTION_ORIGIN), 'utf8');
    moved.add(entityPath(entity));
    console.log(`[prerender] ${entityPath(entity)} → next edition ${target}`);
  }
  console.log(`[prerender] Next-edition redirects: ${moved.size}.`);
  return moved;
}

/**
 * Old event and market URLs keep working (src/lib/retiredPages.ts): a listing republished
 * under a new ID redirects there; anything else gets a noindex "has ended" page.
 */
async function writeRetiredPages(taken: Set<string>): Promise<number> {
  const now = new Date();
  const visible = discoveryRepository.list();
  const byId = new Map(visible.map(e => [e.id, e]));
  const raw = (inventory.entities as DiscoveryEntity[]).filter(e => (e.kind === 'event' || e.kind === 'market') && e.status === 'published' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(e.slug ?? '')));
  const current = raw.flatMap(e => {
    const org = (e as { organizerEntityId?: string }).organizerEntityId;
    const profile = org ? byId.get(org) : undefined;
    const entry = entryFor(e, entityPath(e), profile ? entityPath(profile) : undefined, now);
    return entry ? [entry] : [];
  });
  const visiblePaths = new Set(visible.map(entityPath));
  // Only pages that actually went live are remembered.
  const ledger = mergeLedger(await previousLedger(), current.filter(e => visiblePaths.has(e.path)), now);
  // Listings still in the inventory but not published (stale source) also need a page.
  const known = new Map(ledger.map(e => [e.path, e]));
  for (const e of current) if (!visiblePaths.has(e.path) && !known.has(e.path)) known.set(e.path, e);
  const sectionPath = (kind: string, slug: string) => entityPath({ kind, slug } as DiscoveryEntity);
  let moved = 0, ended = 0;
  for (const entry of known.values()) {
    if (taken.has(entry.path) || visiblePaths.has(entry.path)) continue;
    const target = successorPath(entry.path, visible as unknown as { kind: string; slug: string; start?: string; end?: string }[], sectionPath, now);
    if (!target && entry.redirectOnly) continue;
    const html = target ? renderMovedHtml(target, entry.title, PRODUCTION_ORIGIN) : renderRetiredHtml(entry, now);
    const outPath = join(DIST, outputPathForRoute(entry.path));
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, html, 'utf8');
    if (target) moved++; else ended++;
  }
  await mkdir(join(DIST, 'seo'), { recursive: true });
  await writeFile(join(DIST, RETIRED_LEDGER_PATH), JSON.stringify({ version: 1, updatedAt: now.toISOString(), entries: ledger }), 'utf8');
  console.log(`[prerender] Retired pages: ${moved} redirected to a newer listing, ${ended} "has ended" pages; ledger ${ledger.length} entries.`);
  return moved + ended;
}

run().catch((error) => {
  console.error('[prerender] Failed:', error);
  process.exit(1);
});
