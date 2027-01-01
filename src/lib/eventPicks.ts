/**
 * Event interests and the "picks" a reader gets for them.
 *
 * One pure module feeds three surfaces, so they can never disagree:
 *   - the /plans page preview ("your picks this week"),
 *   - the Thursday events email (scripts/digest/events.ts),
 *   - the badge that counts how many kinds of plans somebody has made.
 *
 * Inventory categories are sparse and inconsistent across sources (one feed
 * says "arts", another only puts "Symphony" in the title), so an interest
 * matches on the listing's categories and tags first and its words second.
 * Nothing here invents a listing, a rank or a count: picks are real published
 * events and market dates, ordered by how well they fit what the reader asked
 * for and how close they are to home.
 */

import type { DiscoveryEntity, Event, Market, MarketOccurrence } from '../types/discovery';
import { NEIGHBOURHOOD_COORDS } from '../data/neighbourhoodCoords';
import { entityPath } from './discovery';
import { calgaryDateTimeFormat } from './calgaryTz';
import { VERIFIED_WEIGHT, verificationCounts } from './verified';

export type EventInterestId =
  | 'music' | 'arts' | 'family' | 'food' | 'sports'
  | 'outdoors' | 'markets' | 'free' | 'learning' | 'community';

export interface EventInterest {
  id: EventInterestId;
  label: string;
  /** One line under the chip, in the reader's words, not ours. */
  note: string;
}

export const EVENT_INTERESTS: readonly EventInterest[] = [
  { id: 'music', label: 'Live music', note: 'Concerts, the symphony, a band on a Tuesday' },
  { id: 'arts', label: 'Arts & theatre', note: 'Stages, galleries, film and comedy' },
  { id: 'family', label: 'Family & kids', note: 'Things you can bring everyone to' },
  { id: 'food', label: 'Food & drink', note: 'Tastings, food halls, festivals' },
  { id: 'markets', label: 'Markets', note: 'Farmers’ and makers’ markets' },
  { id: 'sports', label: 'Sports', note: 'Flames, Stamps, Wranglers and the rest' },
  { id: 'outdoors', label: 'Outdoors', note: 'Walks, parks and the river' },
  { id: 'learning', label: 'Talks & workshops', note: 'Lectures, classes, authors' },
  { id: 'community', label: 'Community', note: 'Fundraisers, clean-ups, local causes' },
  { id: 'free', label: 'Free', note: 'No ticket needed' },
];

export const EVENT_INTEREST_IDS = EVENT_INTERESTS.map((i) => i.id);
const INTEREST_SET = new Set<string>(EVENT_INTEREST_IDS);

/** Keep only known ids, once each, in canonical order. Profiles are loose bags. */
export function normalizeInterests(value: unknown): EventInterestId[] {
  if (!Array.isArray(value)) return [];
  const picked = new Set(value.filter((v): v is string => typeof v === 'string' && INTEREST_SET.has(v)));
  return EVENT_INTEREST_IDS.filter((id) => picked.has(id));
}

export function interestLabel(id: EventInterestId): string {
  return EVENT_INTERESTS.find((i) => i.id === id)?.label ?? id;
}

const TAGS: Record<Exclude<EventInterestId, 'free' | 'markets'>, RegExp> = {
  music: /^(music|concerts?|nightlife|live music)$/,
  arts: /^(arts?|theatre|theater|film|culture|comedy|dance|museums?)$/,
  family: /^(family|kids|children|all ages)$/,
  food: /^(food|drinks?|food & drink|dining)$/,
  sports: /^(sports?|athletics)$/,
  outdoors: /^(outdoors?|parks?|nature)$/,
  learning: /^(learning|talks?|workshops?|education|lectures?)$/,
  community: /^(community|charity|volunteering|fundraisers?)$/,
};

const WORDS: Record<Exclude<EventInterestId, 'free' | 'markets'>, RegExp> = {
  music: /\b(concerts?|live music|symphon(y|ic)|orchestra|philharmonic|calgary phil|opera|jazz|blues|choir|band|dj set|recital|quartet|songwriters?|in concert)\b/,
  arts: /\b(theatre|theater|gallery|exhibit(ion)?|film|cinema|ballet|dance|comedy|improv|museum|art show|art walk|play)\b/,
  family: /\b(family|kids?|children|all[- ]ages|storytime|toddlers?)\b/,
  food: /\b(food|beer|wine|brew(ery|ing)?|tasting|dinner|brunch|culinary|cocktails?|chili|bbq|feast)\b/,
  sports: /\b(flames|stampeders|stamps|hitmen|wranglers|roughnecks|cavalry|surge|hockey|soccer|football|basketball|lacrosse|marathon|tournament|vs\.?)\b/,
  // Not "park" or "river": Heritage Park and Riverside are venues, not outdoor plans.
  outdoors: /\b(hikes?|hiking|trails?|outdoors?|open[- ]air|nature walk|skating|skiing|snowshoe\w*|paddl\w+|canoe\w*|bike ride|cycling)\b/,
  // Not bare "class": "world class band" is not a workshop.
  learning: /\b(talks?|lectures?|workshops?|masterclass|classes|seminars?|panel discussion|authors?|book launch|science|webinar)\b/,
  // Not bare "community": it names associations and halls, which host everything.
  community: /\b(volunteer\w*|fundraiser|charity|clean[- ]?up|town hall|food drive|block party|potluck|community (festival|celebration|day|cleanup))\b/,
};

/** Every interest a listing satisfies. Businesses, guides and neighbourhoods have none. */
export function interestsFor(entity: DiscoveryEntity): EventInterestId[] {
  if (entity.kind !== 'event' && entity.kind !== 'market') return [];
  const tags = [...entity.categories, ...entity.tags].map((t) => t.toLowerCase().trim());
  const text = `${entity.title} ${entity.summary}`.toLowerCase();
  const out = new Set<EventInterestId>();
  if (entity.kind === 'market' || tags.some((t) => /^markets?$/.test(t))) out.add('markets');
  if (entity.kind === 'event' && entity.pricing === 'free') out.add('free');
  for (const id of Object.keys(TAGS) as Array<keyof typeof TAGS>) {
    if (tags.some((t) => TAGS[id].test(t)) || WORDS[id].test(text)) out.add(id);
  }
  return EVENT_INTEREST_IDS.filter((id) => out.has(id));
}

// ── Place ───────────────────────────────────────────────────────────────────

export interface Point { lat: number; lng: number }

/** A neighbourhood name to its centre, tolerant of case and "Calgary" suffixes. */
export function neighbourhoodPoint(name: string | undefined | null): Point | null {
  if (!name) return null;
  const key = name.toLowerCase().replace(/,?\s*calgary.*$/, '').replace(/\s+/g, ' ').trim();
  const hit = NEIGHBOURHOOD_COORDS[key] ?? NEIGHBOURHOOD_COORDS[key.split('/')[0].trim()];
  return hit ? { lat: hit[0], lng: hit[1] } : null;
}

function metresBetween(a: Point, b: Point): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ── Picks ───────────────────────────────────────────────────────────────────

export interface PickItem {
  /** Unique per dated item: the event id, or the market occurrence id. */
  key: string;
  /** The listing id an "I'm going" is recorded against. */
  entityId: string;
  kind: 'event' | 'market';
  title: string;
  summary: string;
  path: string;
  start: string;
  end: string;
  venue?: string;
  /** Who puts it on; stands in for the venue when a listing has none. */
  organizer?: string;
  neighbourhood?: string;
  free: boolean;
  interests: EventInterestId[];
  /** Interests this item shares with the reader. */
  matched: EventInterestId[];
  /** Straight-line metres from the reader's home area, when both ends are known. */
  distanceM: number | null;
  /** Claimed and confirmed by the organization (verified.ts). */
  verified?: boolean;
  /** Markets only: the organizer's published lineup for this date (Market HQ). */
  lineup?: { summary: string; note: string };
  /** The listing's own tags, as stored (the weekend forecast line reads "outdoor" / "indoor" here, never guesses). */
  tags?: string[];
  /** The listing gives a date, not a time (schedulePrecision 'date'). */
  dateOnly?: boolean;
  /** Markets only: true unless the market is tagged indoor or a food hall (same test as marketDays.isIndoor). */
  outdoorMarket?: boolean;
}

export interface EventPicks {
  /** Things the reader said they're going to inside the window, soonest first. */
  going: PickItem[];
  /** Best-fitting other items inside the window. */
  picks: PickItem[];
  /** Upcoming dated items considered, before ranking. Honest denominator. */
  considered: number;
}

export interface PickOptions {
  entities: readonly DiscoveryEntity[];
  occurrences: readonly MarketOccurrence[];
  interests: readonly EventInterestId[];
  home?: Point | null;
  /** The reader's home neighbourhood name, for a same-area bonus without coordinates. */
  homeArea?: string;
  goingIds?: ReadonlySet<string>;
  now?: Date;
  /** Window length. The Thursday email looks 10 days ahead to cover next weekend. */
  days?: number;
  limit?: number;
  /**
   * Whose picks these are (a member uid). Mixed with the Calgary date, it
   * shuffles otherwise-equal picks once a day, differently for each reader,
   * so the same eight don't sit there all week. Same reader, same day: same picks.
   */
  rotation?: string;
}

const RUN_MS = 3 * 86_400_000;
const ROTATION_WEIGHT = 0.45;
const SAME_PLACE_PENALTY = 1.5;
const RUN_PENALTY = 1;
const SAME_FLAVOUR_PENALTY = 0.5;

/** A stable number in [0, 1) for a string (FNV-1a). */
function unitHash(text: string): number {
  let h = 0x811c9dc5;
  for (let k = 0; k < text.length; k++) { h ^= text.charCodeAt(k); h = Math.imul(h, 0x01000193); }
  return (h >>> 0) / 0x1_0000_0000;
}

function sameArea(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const n = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
  return n(a) === n(b);
}

/** Dated items (events, and each market's next date) that are live inside the window. */
function datedItems(entities: readonly DiscoveryEntity[], occurrences: readonly MarketOccurrence[], from: number, to: number) {
  const out: Array<{ entity: Event | Market; key: string; start: string; end: string }> = [];
  for (const e of entities) {
    if (e.kind === 'event') {
      const s = Date.parse(e.start); const en = Date.parse(e.end);
      if (!e.cancelled && en > from && s < to) out.push({ entity: e, key: e.id, start: e.start, end: e.end });
    } else if (e.kind === 'market') {
      const next = occurrences
        .filter((o) => o.marketId === e.id && !o.cancelled && Date.parse(o.end) > from && Date.parse(o.start) < to)
        .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
      if (next) out.push({ entity: e, key: next.id, start: next.start, end: next.end });
    }
  }
  return out;
}

function toItem({ entity, key, start, end }: { entity: Event | Market; key: string; start: string; end: string }, wanted: ReadonlySet<EventInterestId>, home: Point | null): PickItem {
  const interests = interestsFor(entity);
  const where = neighbourhoodPoint(entity.neighbourhood);
  return {
    key,
    entityId: entity.id,
    kind: entity.kind,
    title: entity.title,
    summary: entity.summary,
    path: entityPath(entity),
    start,
    end,
    venue: entity.venue,
    organizer: entity.organizer,
    neighbourhood: entity.neighbourhood,
    free: entity.kind === 'event' && entity.pricing === 'free',
    interests,
    matched: interests.filter((i) => wanted.has(i)),
    distanceM: home && where ? Math.round(metresBetween(home, where)) : null,
    verified: verificationCounts({ ...entity, end }, Date.parse(start)),
    tags: [...(entity.tags ?? [])],
    ...(entity.kind === 'event' && entity.schedulePrecision === 'date' ? { dateOnly: true } : {}),
    ...(entity.kind === 'market'
      ? { outdoorMarket: !((entity.tags ?? []).some((t) => /indoor|food hall/i.test(t)) || (entity.amenities ?? []).some((a) => /food hall/i.test(a))) }
      : {}),
  };
}

export function buildEventPicks(options: PickOptions): EventPicks {
  const now = options.now ?? new Date();
  const from = now.getTime();
  const to = from + (options.days ?? 7) * 86_400_000;
  const limit = options.limit ?? 8;
  const wanted = new Set(options.interests);
  const goingIds = options.goingIds ?? new Set<string>();
  const home = options.home ?? neighbourhoodPoint(options.homeArea);

  const items = datedItems(options.entities, options.occurrences, from, to).map((d) => toItem(d, wanted, home));

  const bySoonest = (a: PickItem, b: PickItem) => Date.parse(a.start) - Date.parse(b.start);
  const going = items.filter((i) => goingIds.has(i.entityId)).sort(bySoonest);

  // Something you can drop into any day (an exhibition, a month of open
  // studios) is a "run". Runs never earn the "sooner" bonus: one that opened in
  // June is not more urgent than a concert on Friday. The last week of a run is.
  const isRun = (i: PickItem) => Date.parse(i.end) - Date.parse(i.start) > RUN_MS;
  const day = calgaryDay(from);
  const score = (i: PickItem) => {
    let s = i.matched.length * 3;
    if (sameArea(i.neighbourhood, options.homeArea)) s += 3;
    else if (i.distanceM !== null) s += i.distanceM <= 3000 ? 2 : i.distanceM <= 8000 ? 1 : 0;
    if (isRun(i)) {
      if (Date.parse(i.end) - from <= 7 * DAY_MS) s += 0.5;
    } else {
      // A little preference for sooner, never enough to beat a real match.
      s += Math.min(1, Math.max(0, 1 - (Date.parse(i.start) - from) / (to - from)));
    }
    // Verified by the organization: orders otherwise equal picks, never beats a match.
    if (i.verified) s += VERIFIED_WEIGHT.picks;
    // Today's shuffle: less than the verified nudge, so it only reorders ties.
    s += ROTATION_WEIGHT * unitHash(`${options.rotation ?? ''}|${day}|${i.key}`);
    return s;
  };

  // A run of dated listings with one title (a ghost tour every night) is one
  // pick, at its soonest date — eight picks should be eight different plans.
  const titleKey = (i: PickItem) => i.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const firstOfTitle = new Map<string, PickItem>();
  for (const i of [...items].sort(bySoonest)) if (!firstOfTitle.has(titleKey(i))) firstOfTitle.set(titleKey(i), i);

  const candidates = items
    .filter((i) => firstOfTitle.get(titleKey(i)) === i)
    .filter((i) => !goingIds.has(i.entityId))
    // With interests chosen, only items that match at least one. With none, everything.
    .filter((i) => wanted.size === 0 || i.matched.length > 0);

  // Picked one at a time, each against what's already in: a gallery with six
  // shows on gets one or two slots, not six, and exhibitions don't crowd out
  // the things that only happen once.
  const place = (i: PickItem) => (i.venue || i.organizer || '').toLowerCase().trim();
  const flavour = (i: PickItem) => i.interests.find((x) => x !== 'free') ?? i.kind;
  const pool = candidates.map((i) => ({ i, s: score(i) }));
  const chosen: PickItem[] = [];
  while (chosen.length < limit && pool.length) {
    let best = 0, bestScore = -Infinity;
    for (let k = 0; k < pool.length; k++) {
      const { i, s } = pool[k];
      let adj = s;
      const where = place(i);
      if (where) adj -= SAME_PLACE_PENALTY * chosen.filter((c) => place(c) === where).length;
      if (isRun(i)) adj -= RUN_PENALTY * chosen.filter(isRun).length;
      adj -= SAME_FLAVOUR_PENALTY * chosen.filter((c) => flavour(c) === flavour(i)).length;
      if (adj > bestScore || (adj === bestScore && bySoonest(i, pool[best].i) < 0)) { best = k; bestScore = adj; }
    }
    chosen.push(pool.splice(best, 1)[0].i);
  }
  const picks = chosen.sort(bySoonest);

  return { going, picks, considered: items.length };
}

/** "Thu Oct 9 · 7:30 p.m." in Calgary time; "All day" for a date-only listing. */
export function pickWhen(iso: string): string {
  const d = new Date(iso);
  const day = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', weekday: 'short', month: 'short', day: 'numeric' }).format(d);
  const hm = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  if (hm === '00:00') return `${day} · All day`;
  const time = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', hour: 'numeric', minute: '2-digit' }).format(d);
  return `${day} · ${time}`;
}

/**
 * When to go, honestly: something that already opened and runs for a while
 * ("On now · until Oct 24") reads by its closing date, never by an opening
 * day months ago. Anything else reads by its start.
 */
export function isOnNow(item: { start: string; end: string }, now = Date.now()): boolean {
  return Date.parse(item.start) <= now && Date.parse(item.end) > now;
}

export function pickWhenAt(item: { start: string; end: string }, now = Date.now()): string {
  if (!isOnNow(item, now)) return pickWhen(item.start);
  const until = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', month: 'short', day: 'numeric' }).format(new Date(item.end));
  return `On now · until ${until}`;
}

/**
 * The plan to lead with. A dated outing this week (a concert Friday) beats a
 * months-long exhibition you can drop into any day; a short thing happening
 * right now beats both. Runs that are on now come next, closing soonest first.
 */
export function nextUp<T extends { start: string; end: string }>(items: readonly T[], now = Date.now()): T | undefined {
  const rank = (i: T) => {
    const start = Date.parse(i.start), end = Date.parse(i.end);
    if (start <= now) return end - start <= 1.5 * DAY_MS ? [0, start] : [2, end];
    return start - now < 7 * DAY_MS ? [1, start] : [3, start];
  };
  return [...items].filter((i) => Date.parse(i.end) > now).sort((a, b) => {
    const [ra, ka] = rank(a), [rb, kb] = rank(b);
    return ra - rb || ka - kb;
  })[0];
}

export function pickDistance(metres: number | null): string | null {
  if (metres === null || !Number.isFinite(metres)) return null;
  if (metres < 1000) return 'In your area';
  return `${(metres / 1000).toFixed(metres < 10_000 ? 1 : 0)} km from home`;
}

// ── The reader's own plans, either side of today ───────────────────────────

export type PlanStatus = 'live' | 'upcoming' | 'past';

export interface PlanEntry {
  item: PickItem;
  status: PlanStatus;
  /** Calgary calendar days from today to the start (upcoming) or the end (past). */
  days: number;
  /** "Tonight", "Tomorrow", "In 4 days", "On now", "Yesterday", "2 weeks ago". */
  when: string;
}

export interface PlanTimeline {
  /** On now, then coming up, soonest first. */
  ahead: PlanEntry[];
  /** Already over, most recent first. */
  past: PlanEntry[];
}

const DAY_MS = 86_400_000;
const calgaryDay = (t: number) => calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
const dayGap = (from: number, to: number) => Math.round((Date.parse(`${calgaryDay(to)}T12:00:00Z`) - Date.parse(`${calgaryDay(from)}T12:00:00Z`)) / DAY_MS);
const calgaryHour = (t: number) => Number(calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', hour: '2-digit', hourCycle: 'h23' }).format(new Date(t)));

/** How far away a plan is, in the words you'd use about it. */
export function planWhen(status: PlanStatus, days: number, startMs: number): string {
  if (status === 'live') return 'On now';
  if (status === 'upcoming') {
    if (days <= 0) return calgaryHour(startMs) >= 17 ? 'Tonight' : 'Today';
    if (days === 1) return 'Tomorrow';
    if (days < 7) return `In ${days} days`;
    if (days < 14) return 'Next week';
    return days < 60 ? `In ${Math.round(days / 7)} weeks` : `In ${Math.round(days / 30)} months`;
  }
  const ago = -days;
  if (ago <= 0) return 'Earlier today';
  if (ago === 1) return 'Yesterday';
  if (ago < 7) return `${ago} days ago`;
  if (ago < 14) return 'Last week';
  return ago < 60 ? `${Math.round(ago / 7)} weeks ago` : `${Math.round(ago / 30)} months ago`;
}

/**
 * Everything the reader said they're going to, split at today: what's on now
 * or still ahead (no 10-day window, a plan in March is still a plan), and
 * what has already happened in the last `pastDays`. A market counts by its
 * next date while it has one, and by its last date once it doesn't.
 */
export function buildPlanTimeline(options: {
  entities: readonly DiscoveryEntity[];
  occurrences: readonly MarketOccurrence[];
  goingIds: ReadonlySet<string>;
  now?: Date;
  pastDays?: number;
}): PlanTimeline {
  const now = (options.now ?? new Date()).getTime();
  const since = now - (options.pastDays ?? 90) * DAY_MS;
  const none = new Set<EventInterestId>();
  const ahead: PlanEntry[] = [];
  const past: PlanEntry[] = [];
  for (const e of options.entities) {
    if (!options.goingIds.has(e.id)) continue;
    let dated: { entity: Event | Market; key: string; start: string; end: string } | null = null;
    if (e.kind === 'event') {
      if (!e.cancelled) dated = { entity: e, key: e.id, start: e.start, end: e.end };
    } else if (e.kind === 'market') {
      const own = options.occurrences.filter((o) => o.marketId === e.id && !o.cancelled).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
      const o = own.find((x) => Date.parse(x.end) > now) ?? own[own.length - 1];
      if (o) dated = { entity: e, key: o.id, start: o.start, end: o.end };
    }
    if (!dated) continue;
    const start = Date.parse(dated.start); const end = Date.parse(dated.end);
    const item = toItem(dated, none, null);
    if (end <= now) {
      if (end < since) continue;
      // A night out is remembered by the night it started (a show that ran past midnight was still Saturday);
      // a long run by the day it closed.
      const days = dayGap(now, end - start > 1.5 * DAY_MS ? end : start);
      past.push({ item, status: 'past', days, when: planWhen('past', days, start) });
    } else {
      const status: PlanStatus = start <= now ? 'live' : 'upcoming';
      const days = Math.max(0, dayGap(now, start));
      ahead.push({ item, status, days, when: planWhen(status, days, start) });
    }
  }
  // On now first, the one closing soonest at the top (catch it before it ends); then by start.
  ahead.sort((a, b) => (a.status === b.status ? 0 : a.status === 'live' ? -1 : 1)
    || (a.status === 'live' ? Date.parse(a.item.end) - Date.parse(b.item.end) : Date.parse(a.item.start) - Date.parse(b.item.start)));
  past.sort((a, b) => Date.parse(b.item.end) - Date.parse(a.item.end));
  return { ahead, past };
}
