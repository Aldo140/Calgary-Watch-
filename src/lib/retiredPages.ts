import type { DiscoveryEntity } from '../types/discovery';

/**
 * Event and market pages that once went live but are no longer published.
 *
 * Feeds drop an event once it is over, and an event or market stops being published when
 * its source has not been re-checked for 14 days. Before this ledger, those URLs answered
 * 404, so every shared link and every page Google had already crawled broke (Search
 * Console, Dec 2026: 89 "Not found (404)" pages, all old event and market links).
 *
 * Each build remembers every event and market page it published. When one disappears:
 *  - the same listing republished under a new ID (same title slug) gets a permanent
 *    redirect to the current page;
 *  - otherwise the URL keeps a small "this has ended" page (noindex, follow) that points
 *    to the organizer and to what's on now, for a year after the listing ended.
 * Nothing here is ever put in the sitemap.
 */
export interface RetiredEntry {
  path: string;
  kind: 'event' | 'market';
  title: string;
  start?: string;
  end?: string;
  venue?: string;
  address?: string;
  organizer?: string;
  organizerPath?: string;
  /** Last build that published this page (ISO). */
  seenAt: string;
  /** Known only from Search Console (no listing details survived): redirect if a newer listing exists, else leave the 404. */
  redirectOnly?: boolean;
}

export interface RetiredLedger { version: 1; updatedAt: string; entries: RetiredEntry[] }

export const RETIRED_LEDGER_PATH = '/seo/retired-pages.json';
/** How long an ended listing keeps its "has ended" page before the URL is allowed to 404. */
export const RETIRED_KEEP_DAYS = 365;
const DAY = 86_400_000;

/** A slug without the 6-hex ID suffix the pipeline appends: the listing's title slug. */
export function slugBase(slug: string): string {
  return slug.replace(/-[0-9a-f]{6}$/, '');
}

function pathParts(path: string): { section: string; slug: string } {
  const [, section = '', slug = ''] = path.split('/');
  return { section, slug };
}

export function entryFor(entity: DiscoveryEntity, path: string, organizerPath: string | undefined, now: Date): RetiredEntry | undefined {
  if (entity.kind !== 'event' && entity.kind !== 'market') return undefined;
  const e = entity as DiscoveryEntity & { start?: string; end?: string; venue?: string; address?: string; organizer?: string };
  return {
    path, kind: entity.kind, title: entity.title,
    ...(e.start ? { start: e.start } : {}), ...(e.end ? { end: e.end } : {}),
    ...(e.venue ? { venue: e.venue } : {}), ...(e.address ? { address: e.address } : {}),
    ...(e.organizer && e.organizer !== 'Organizer not listed' ? { organizer: e.organizer } : {}),
    ...(organizerPath ? { organizerPath } : {}),
    seenAt: now.toISOString(),
  };
}

/** Old entries plus everything published now (the current copy wins), minus entries past their keep date. */
export function mergeLedger(previous: readonly RetiredEntry[], current: readonly RetiredEntry[], now: Date): RetiredEntry[] {
  const byPath = new Map<string, RetiredEntry>();
  for (const entry of previous) if (entry && typeof entry.path === 'string' && typeof entry.title === 'string') byPath.set(entry.path, entry);
  for (const entry of current) byPath.set(entry.path, entry);
  return [...byPath.values()].filter(entry => keep(entry, now)).sort((a, b) => a.path.localeCompare(b.path));
}

function keep(entry: RetiredEntry, now: Date): boolean {
  const last = Math.max(Date.parse(entry.end ?? '') || 0, Date.parse(entry.seenAt) || 0);
  return now.getTime() - last <= RETIRED_KEEP_DAYS * DAY;
}

/**
 * The page a retired URL should move to: a published listing of the same kind with the same
 * title slug. The next upcoming date wins, else the most recent one.
 */
export function successorPath(path: string, visible: readonly { kind: string; slug: string; start?: string; end?: string }[], sectionPath: (kind: string, slug: string) => string, now: Date): string | undefined {
  const { section, slug } = pathParts(path);
  const kind = section === 'events' ? 'event' : section === 'markets' ? 'market' : '';
  const base = slugBase(slug);
  if (!kind || base.length < 4) return undefined;
  const same = visible.filter(e => e.kind === kind && e.slug !== slug && slugBase(e.slug) === base);
  if (!same.length) return undefined;
  const t = now.getTime();
  const end = (e: { start?: string; end?: string }) => Date.parse(e.end ?? e.start ?? '') || Infinity;
  const start = (e: { start?: string; end?: string }) => Date.parse(e.start ?? '') || 0;
  const upcoming = same.filter(e => end(e) > t).sort((a, b) => start(a) - start(b));
  const pick = upcoming[0] ?? [...same].sort((a, b) => start(b) - start(a))[0];
  return sectionPath(pick.kind, pick.slug);
}

export function parseLedger(json: unknown): RetiredEntry[] {
  const entries = (json as Partial<RetiredLedger> | null)?.entries;
  return Array.isArray(entries) ? entries.filter(e => e && typeof e.path === 'string' && /^\/(events|markets)\/[a-z0-9-]+$/.test(e.path) && typeof e.title === 'string') : [];
}
