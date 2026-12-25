import { cleanBlock, cleanText } from './cleanText';
import { publishedInventory } from './discoveryPublication';
import type { DiscoveryEntity, EntityKind, MarketOccurrence } from '../types/discovery';
import { calgaryDateTimeFormat } from './calgaryTz';
import { isMarketOccurrenceClosed, withMarketClosureNotice } from './marketClosures';
import { withFeaturedExpiry } from './featured';

export const DISCOVERY_SECTIONS = [
  { path: '/markets', label: 'Markets', kind: 'market' },
  { path: '/events', label: 'Events', kind: 'event' },
  { path: '/local', label: 'Local', kind: 'business' },
  { path: '/guides', label: 'Guides', kind: 'guide' },
  { path: '/neighbourhoods', label: 'Neighbourhoods', kind: 'neighbourhood' },
] as const;
export const LOCAL_CATEGORIES = ['food', 'shopping', 'services', 'arts'];
export const QUADRANTS = ['NW', 'NE', 'SW', 'SE'];
export function entityPath(entity: Pick<DiscoveryEntity, 'kind' | 'slug'>): string {
  return `${DISCOVERY_SECTIONS.find(s => s.kind === entity.kind)!.path}/${entity.slug}`;
}
export function normalizeSearch(query: string): string {
  return query.normalize('NFKC').toLocaleLowerCase('en-CA').replace(/\s+/g, ' ').trim().slice(0, 120);
}
export function searchEntities(entities: DiscoveryEntity[], query: string): Partial<Record<EntityKind, DiscoveryEntity[]>> {
  const words = normalizeSearch(query).split(' ').filter(Boolean);
  if (!words.length) return {};
  return entities.filter(e => words.every(w => normalizeSearch([e.title, e.summary, e.neighbourhood, ...e.categories, ...e.tags].join(' ')).includes(w)))
    .reduce<Partial<Record<EntityKind, DiscoveryEntity[]>>>((groups, e) => { (groups[e.kind] ??= []).push(e); return groups; }, {});
}
export function calgaryDate(date: Date): string {
  return calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
/** Calendar arithmetic deliberately uses Calgary dates, never the browser timezone. */
export function matchesPeriod(start: string, end: string, period: string, now = new Date()): boolean {
  const today = calgaryDate(now);
  let from = today; let to = today;
  if (period === 'this-weekend') {
    const day = new Date(`${today}T12:00:00Z`);
    const weekday = day.getUTCDay();
    day.setUTCDate(day.getUTCDate() + (weekday === 0 ? -2 : weekday === 6 ? -1 : (5 - weekday + 7) % 7));
    from = day.toISOString().slice(0, 10); day.setUTCDate(day.getUTCDate() + 2); to = day.toISOString().slice(0, 10);
  }
  return Number.isFinite(Date.parse(start)) && Number.isFinite(Date.parse(end)) && Date.parse(end) >= now.getTime()
    && calgaryDate(new Date(start)) <= to && calgaryDate(new Date(end)) >= from;
}
export function validateEntity(entity: DiscoveryEntity): boolean {
  return !!entity.id && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entity.slug) && !!entity.title && entity.sources.length > 0
    && entity.sources.every(s => /^https:\/\//.test(s.url))
    && !(entity.kind === 'business' && LOCAL_CATEGORIES.includes(entity.slug))
    && (entity.kind !== 'event' || (Date.parse(entity.end) > Date.parse(entity.start)));
}
export interface DiscoveryRepository {
  list(): readonly DiscoveryEntity[];
  occurrences(): readonly MarketOccurrence[];
  find(kind: EntityKind, slug: string): DiscoveryEntity | undefined;
  /** Everything list() has plus listings awaiting their owner's claim, for the claim page only. */
  claimable(): readonly DiscoveryEntity[];
}
/** Feed text cleaned for display: decoded entities, no mojibake (cleanText.ts). */
/**
 * A source's public name. Reviewed-source names carry how we found them
 * ("The Barn Artisan Market — user-supplied official-source research"); readers
 * only need whose it is.
 */
export function publicSourceName(name: string): string {
  const cut = name.replace(/\s+[—–-]\s+[^—–]*\b(?:supplied|research|inventory|confirmation|reviewed|scouting|export)\b[^—–]*$/i, '').trim();
  return cut || name;
}
/** Sentences written for our own reviewers, never for readers. */
const EDITORIAL_NOTE = /\b(?:override(?:s)? any assumption|user-supplied|official-source research|editor(?:’|')?s note|internal note|do not publish|for reviewers?)\b/i;
/** Listing copy without notes-to-self that slipped in from source research. */
export function stripEditorialNotes(text: string): string {
  if (!text || !EDITORIAL_NOTE.test(text)) return text;
  return text.split(/(?<=[.!?])\s+/).filter(s => !EDITORIAL_NOTE.test(s)).join(' ').trim();
}
function cleanEntity<T extends DiscoveryEntity>(e: T): T {
  const loc = e as T & { venue?: string; address?: string; organizer?: string };
  return {
    ...e, title: cleanText(e.title), summary: stripEditorialNotes(cleanText(e.summary)), description: e.description ? cleanBlock(e.description).split('\n').map(stripEditorialNotes).join('\n') : e.description,
    sources: e.sources.map(s => ({ ...s, name: publicSourceName(cleanText(s.name)) })),
    ...(e.neighbourhood ? { neighbourhood: cleanText(e.neighbourhood) } : {}),
    ...(loc.venue ? { venue: cleanText(loc.venue) } : {}),
    ...(loc.organizer ? { organizer: cleanText(loc.organizer) } : {}),
    ...(loc.address ? { address: cleanText(loc.address) } : {}),
  };
}

/** Set up for an owner and not yet claimed: not live anywhere on the site. */
export const awaitingOwner = (e: DiscoveryEntity) => Boolean(e.awaitingClaim && !e.ownerVerifiedAt);

export function createDiscoveryRepository(entities: DiscoveryEntity[], occurrences: MarketOccurrence[] = [], development = false): DiscoveryRepository {
  const ready = entities.filter(e => validateEntity(e) && e.status === 'published' && (development || publishedInventory(e))).map(cleanEntity).map(e => withMarketClosureNotice(withFeaturedExpiry(e)));
  const visible = ready.filter(e => !awaitingOwner(e));
  return { list: () => visible, claimable: () => ready, occurrences: () => occurrences.filter(o => !isMarketOccurrenceClosed(o) && visible.some(e => e.id === o.marketId)), find: (kind, slug) => visible.find(e => e.kind === kind && e.slug === slug) };
}

const calgaryHm = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Start time for display: "All day" when a listing starts at midnight (a date-only event). */
export function startClock(iso: string, clock: Pick<Intl.DateTimeFormat, 'format'>): string {
  return calgaryHm.format(new Date(iso)) === '00:00' ? 'All day' : clock.format(new Date(iso));
}
