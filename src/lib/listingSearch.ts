import type { DiscoveryEntity, EntityKind, MarketOccurrence } from '../types/discovery';
import { calgaryDate } from './discovery';
import { matchesTonight } from './discoveryCalendar';
import { communityByName, editDistance, normalizeWords, parseSearchIntent } from './searchIntent';
import { CALGARY_COMMUNITIES } from '../data/calgaryCommunities';
import { verifiedBoost } from './verified';
import { featuredActive, ownsSearch } from './featured';
import { LOCAL_SERVICES, type LocalService } from '../data/localServices';
import { communityCentre, kmBetween } from './communityDistance';

/**
 * Listing search for /search: what people type, not what a database wants.
 *
 * "free this weekend", "markets saturday", "jazz tonight", "kensinton cafes":
 * time words and "free" become filters, "events" or "markets" say which kind to
 * lead with, plurals and one-letter typos still match, and results are ranked
 * (title over tags over summary) with the soonest event first on a tie.
 */

export type ListingWhen = 'today' | 'tonight' | 'tomorrow' | 'this-weekend' | 'this-week'
  | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export interface ListingQuery {
  /** Content words, stemmed: every one must match. */
  words: string[];
  /** Kinds the person named ("events", "markets"); led with, not filtered to. */
  kinds: EntityKind[];
  when?: ListingWhen;
  free: boolean;
}

export interface ListingResults {
  /** Ranked, grouped by kind, best group first. */
  groups: Partial<Record<EntityKind, DiscoveryEntity[]>>;
  total: number;
  /** Nothing matched every word, so these are the closest partial matches. */
  partial: boolean;
  /** A corrected query when a word looks misspelled and the fix finds more. */
  didYouMean?: string;
}

const STOP = new Set(['a', 'an', 'the', 'in', 'on', 'at', 'near', 'by', 'of', 'for', 'to', 'and', 'or', 'with', 'from', 'around',
  'calgary', 'yyc', 'ab', 'alberta', 'what', 'whats', 'where', 'is', 'are', 'any', 'some', 'my', 'me', 'i', 'us', 'we',
  'thing', 'do', 'stuff', 'go', 'happening', 'on', 'good', 'best', 'fun', 'cool', 'there', 'open', 'now', 'this', 'next', 'neighbourhood', 'neighborhood', 'area',
  // Every listing is "live" and sells tickets: "live music tonight" means music tonight.
  'live', 'ticket', 'tickets']);
// "Ridge Glow Inc", "ridgeglowinc.com", "QRX Industries": how a business signs its name, not what it's called on the street.
const SIGN_OFF = new Set(['inc', 'incorporated', 'ltd', 'limited', 'llc', 'corp', 'corporation', 'industries', 'enterprises', 'co', 'www', 'com', 'ca', 'net', 'org']);
for (const w of SIGN_OFF) STOP.add(w);

const KIND_WORDS: Record<string, EntityKind> = {
  event: 'event', concert: 'event', show: 'event', festival: 'event', festivals: 'event',
  market: 'market', farmer: 'market', farmers: 'market',
  place: 'business', shop: 'business', store: 'business', business: 'business', local: 'business',
  guide: 'guide', walk: 'guide', itinerary: 'guide',
  neighbourhood: 'neighbourhood', neighborhood: 'neighbourhood', community: 'neighbourhood',
  // "things to do", "stuff to do this weekend", "activities": someone browsing what's on.
  thing: 'event', stuff: 'event', activity: 'event', activities: 'event',
};
/** Kind words that are only a hint: they still have to match as words too. */
const KIND_AND_WORD = new Set(['concert', 'show', 'festival', 'farmer', 'shop', 'store', 'walk']);

/** A word on the left also matches any word on the right. */
const SYNONYMS: Record<string, string[]> = {
  kid: ['family', 'children'], child: ['family', 'kid'], children: ['family', 'kid'], family: ['kid'],
  concert: ['music', 'live'], gig: ['music', 'live'], band: ['music'], music: ['concert', 'band', 'jazz', 'symphony'],
  eat: ['food', 'restaurant'], brunch: ['breakfast', 'cafe'], breakfast: ['brunch', 'cafe'], food: ['restaurant', 'eat', 'bakery', 'cafe'], restaurant: ['food'], coffee: ['cafe', 'coffee'], cafe: ['coffee'],
  beer: ['brewery', 'pub', 'taproom'], brewery: ['beer'], drink: ['bar', 'pub', 'cocktail', 'brewery'],
  art: ['arts', 'gallery', 'museum'], theatre: ['theater', 'stage', 'play'], theater: ['theatre'], comedy: ['standup', 'improv'],
  outdoor: ['outdoors', 'park', 'trail', 'hike'], hike: ['trail', 'outdoors'], dog: ['pet', 'dogs'], pet: ['dog'],
  sport: ['sports', 'game', 'hockey', 'football', 'soccer'], hockey: ['flames', 'hitmen', 'wranglers'], football: ['stampeders'],
  talk: ['lecture', 'learning', 'workshop'], workshop: ['class', 'learning'], class: ['workshop'],
  // Admin Search demand, Nov 2026: seasonal words people type that listings spell another way.
  hanukkah: ['chanukah', 'hanukah'], chanukah: ['hanukkah', 'hanukah'], hanukah: ['hanukkah', 'chanukah'], chanukkah: ['chanukah', 'hanukkah'],
  christmas: ['holiday', 'festive', 'santa'], holiday: ['christmas', 'festive'], festive: ['christmas', 'holiday'],
  // Admin Search demand, Nov 25: clinics people look for by the job, not the clinic's word for it.
  optometrist: ['optometry', 'optician', 'eyewear'], optometry: ['optometrist'], optician: ['optometrist', 'eyewear'],
  dentist: ['dental'], dental: ['dentist'], aesthetic: ['botox'],
  // Wellness clinics (Docere, Nov 25): the profession people type vs the service a clinic lists.
  naturopath: ['naturopathic'], naturopathic: ['naturopath'], acupuncturist: ['acupuncture'], acupuncture: ['acupuncturist'],
  dietician: ['dietitian'], nutritionist: ['dietitian', 'nutrition'], psychologist: ['psychology', 'counselling'], counseling: ['counselling'], perimenopause: ['menopause'],
  game: ['vs', 'match'], skating: ['skate', 'rink'], skate: ['skating', 'rink'], lights: ['zoolights', 'lantern', 'illumination'], parade: ['procession'],
};

/** Short forms Calgarians type for organizations listed under their full name. */
export const ABBREVIATIONS: Record<string, string> = {
  atp: 'alberta theatre projects',
  cfm: 'calgary farmers market',
  cpo: 'calgary philharmonic orchestra',
  xmas: 'christmas',
  nye: 'new years eve',
};

/** The query with known short forms spelled out: "atp" → "alberta theatre projects". */
export function expandAbbreviations(q: string): string {
  const words = normalizeWords(q);
  return words.some(w => ABBREVIATIONS[w]) ? words.map(w => ABBREVIATIONS[w] ?? w).join(' ') : q;
}

const TIME_PHRASES: Array<[ListingWhen, string[][]]> = [
  ['this-weekend', [['this', 'weekend'], ['weekend']]],
  ['this-week', [['this', 'week'], ['week']]],
  ['tonight', [['tonight'], ['this', 'evening'], ['tonite']]],
  ['tomorrow', [['tomorrow']]],
  ['today', [['today']]],
  ...(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const).map(d => [d, [[d], [d.slice(0, 3)]]] as [ListingWhen, string[][]]),
];
const WEEKDAYS: ListingWhen[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** American spellings people type for the Canadian ones listings use (and back). */
const SPELLING: Record<string, string> = {
  center: 'centre', centers: 'centres', theater: 'theatre', theaters: 'theatres', jewelry: 'jewellery', color: 'colour', colors: 'colours',
  neighbor: 'neighbour', neighbors: 'neighbours', favorite: 'favourite', favorites: 'favourites',
};

/** Plural and possessive forms down to one stem, so "markets" finds "Market". */
export function stem(w: string): string {
  if (w.length <= 3 || /\d/.test(w)) return w;
  // "arts center" finds "… Arts Centre": US and Canadian spellings are one word.
  w = SPELLING[w] ?? w;
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (/(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
}

export function parseListingQuery(q: string): ListingQuery {
  const raw = normalizeWords(expandAbbreviations(q));
  const used = raw.map(() => false);
  let when: ListingWhen | undefined;
  for (const [key, phrases] of TIME_PHRASES) {
    for (const p of phrases) {
      for (let i = 0; i + p.length <= raw.length && !when; i++) {
        if (p.every((w, j) => raw[i + j] === w && !used[i + j])) { when = key; p.forEach((_, j) => { used[i + j] = true; }); }
      }
    }
    if (when) break;
  }
  let free = false;
  const kinds: EntityKind[] = [];
  const words: string[] = [];
  raw.forEach((w, i) => {
    if (used[i]) return;
    if (w === 'free') { free = true; return; }
    const kind = KIND_WORDS[w] ?? KIND_WORDS[stem(w)];
    if (kind && !kinds.includes(kind)) kinds.push(kind);
    // "concerts" and "shows" are words too, not just "show me events".
    if (kind && !KIND_AND_WORD.has(w) && !KIND_AND_WORD.has(stem(w))) return;
    if (STOP.has(w) || STOP.has(stem(w))) return;
    words.push(stem(w));
  });
  return { words, kinds, when, free };
}

// ─── Matching ──────────────────────────────────────────────────────────────

interface Indexed { e: DiscoveryEntity; fields: Array<[number, string[], string]> }
const FIELD = { title: 10, place: 6, tag: 5, summary: 2, body: 1 };

function tokens(s: string | undefined): string[] {
  return s ? normalizeWords(s).map(stem) : [];
}

function index(e: DiscoveryEntity): Indexed {
  const place = [e.neighbourhood, 'venue' in e ? e.venue : '', 'quadrant' in e ? e.quadrant : ''].filter(Boolean).join(' ');
  const body = e.kind === 'guide' ? [e.description, e.introduction, ...(e.stops ?? []).map(s => `${s.name} ${s.area}`)].join(' ') : e.description;
  return {
    e,
    fields: [
      // "NYE Countdown Show" is a New Year's Eve show to someone who typed it out (and the query side spells "nye" out too).
      [FIELD.title, tokens(expandAbbreviations(e.title)), normalizeWords(expandAbbreviations(e.title)).join(' ')],
      [FIELD.place, tokens(place), ''],
      [FIELD.tag, tokens([...e.categories, ...e.tags, e.kind === 'business' ? e.services.join(' ') : '', siteName(e)].join(' ')), ''],
      [FIELD.summary, tokens(e.summary), ''],
      [FIELD.body, tokens(body), ''],
    ],
  };
}

/** "yogamcc" from https://www.yogamcc.com/: people type a business's web address as its name. */
export function siteName(e: DiscoveryEntity): string {
  const url = 'website' in e && typeof e.website === 'string' ? e.website : '';
  try { return url ? new URL(url).hostname.replace(/^www\./, '').split('.')[0] : ''; } catch { return ''; }
}

const STREET_WORDS: Record<string, string> = { avenue: 'ave', av: 'ave', street: 'st', road: 'rd', drive: 'dr', boulevard: 'blvd', trail: 'tr', crescent: 'cres', place: 'pl', gate: 'ga', court: 'ct', way: 'way', rise: 'rise' };
const QUADRANTS = new Set(['nw', 'ne', 'sw', 'se']);
/**
 * "908 17 Ave SW #212, Calgary" and "908 17 avenue sw" both give "908 17 ave sw":
 * a street address up to its quadrant, suite and city dropped. Null when it isn't one.
 */
export function addressKey(s: string | undefined): string | null {
  if (!s) return null;
  const words = s.toLowerCase().replace(/#\s*\w+|\bsuite\s+\w+|\bunit\s+\w+/g, ' ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const start = words.findIndex(w => /^\d+[a-z]?$/.test(w));
  if (start < 0) return null;
  const out: string[] = [];
  for (const w of words.slice(start)) { out.push(STREET_WORDS[w] ?? w); if (QUADRANTS.has(w)) break; }
  return out.length >= 3 && QUADRANTS.has(out[out.length - 1]) ? out.join(' ') : null;
}

const cache = new WeakMap<DiscoveryEntity, Indexed>();
const indexed = (e: DiscoveryEntity) => cache.get(e) ?? (cache.set(e, index(e)), cache.get(e)!);

/** Below this a word match is a typo guess, not something the listing says. */
const TYPO = 0.55;

/**
 * How well one query word matches one indexed word: 1 exact, .8 prefix, .55 typo, 0 none.
 * Typos need two real words of five letters or more ("halal" isn't "hall"), and
 * two edits only from nine letters up ("shooting" isn't "shopping", "kensinton" is Kensington).
 */
function wordMatch(q: string, t: string, loose: boolean): number {
  if (q === t) return 1;
  if (!loose) return 0;
  // Three letters is a whole word, not a prefix: "pho" isn't "photo".
  if (q.length >= 4 && t.startsWith(q)) return 0.8;
  if (q.length < 5 || t.length < 5 || q[0] !== t[0]) return 0;
  const max = q.length >= 9 ? 2 : 1;
  return editDistance(q, t, max) <= max ? TYPO : 0;
}

/**
 * Best score of one query word against an entity. Prefixes and typos count in
 * the short fields only; the long description and synonyms need an exact word,
 * so "panorama" doesn't find a page that mentions a panoramic view.
 */
function scoreWord(x: Indexed, w: string, strict = false): { score: number; strong: boolean; sure: boolean } {
  const alts = [[w, 1] as const, ...(SYNONYMS[w] ?? []).map(s => [stem(s), 0.7] as const)];
  let score = 0; let strong = false; let sure = false;
  for (const [weight, toks] of x.fields) {
    for (const [alt, factor] of alts) {
      for (const t of toks) {
        const q = wordMatch(alt, t, !strict && factor === 1 && weight > FIELD.body);
        const m = q * weight * factor;
        if (m > score) score = m;
        if (m > 0 && weight > FIELD.body) strong = true;
        if (q > TYPO) sure = true;
      }
    }
  }
  return { score, strong, sure };
}

// ─── Time ──────────────────────────────────────────────────────────────────

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}

/** The Calgary calendar days a time word covers, first to last. */
export function daysFor(when: ListingWhen, now: Date): [string, string] {
  const today = calgaryDate(now);
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  if (when === 'today' || when === 'tonight') return [today, today];
  if (when === 'tomorrow') return [addDays(today, 1), addDays(today, 1)];
  if (when === 'this-week') return [today, addDays(today, 6)];
  if (when === 'this-weekend') {
    const fri = addDays(today, weekday === 0 ? -2 : weekday === 6 ? -1 : (5 - weekday + 7) % 7);
    return [fri < today ? today : fri, addDays(fri, 2)];
  }
  const target = addDays(today, (WEEKDAYS.indexOf(when) - weekday + 7) % 7);
  return [target, target];
}

function inWindow(start: string, end: string, when: ListingWhen, now: Date): boolean {
  if (Date.parse(end) <= now.getTime()) return false;
  if (when === 'tonight') return matchesTonight(start, end, now);
  const [from, to] = daysFor(when, now);
  return calgaryDate(new Date(start)) <= to && calgaryDate(new Date(end)) >= from;
}

/** When the listing next happens inside the window, or null if it doesn't. */
function nextTime(e: DiscoveryEntity, occurrences: readonly MarketOccurrence[], when: ListingWhen | undefined, now: Date): number | null {
  if (e.kind === 'event') {
    if (e.cancelled || Date.parse(e.end) <= now.getTime()) return null;
    return !when || inWindow(e.start, e.end, when, now) ? Date.parse(e.start) : null;
  }
  if (e.kind === 'market') {
    const next = occurrences
      .filter(o => o.marketId === e.id && !o.cancelled && (when ? inWindow(o.start, o.end, when, now) : Date.parse(o.end) > now.getTime()))
      .map(o => Date.parse(o.start)).sort((a, b) => a - b)[0];
    return next ?? null;
  }
  return when ? null : Infinity;
}

function isFree(e: DiscoveryEntity): boolean {
  if (e.kind === 'event') return e.pricing === 'free';
  return [...e.categories, ...e.tags].some(t => /\bfree\b/i.test(t));
}

// ─── Search ────────────────────────────────────────────────────────────────

/** Every community name and alias, as normalized phrases. */
const COMMUNITY_PHRASES = new Set(CALGARY_COMMUNITIES.flatMap(c => [c.name, ...(c.aliases ?? [])]).map(n => normalizeWords(n).join(' ')));

const KIND_ORDER: EntityKind[] = ['event', 'market', 'business', 'guide', 'neighbourhood'];

/** "cf market mall" or "the plaza theatre" names the place "market mall" / "plaza theatre". */
export function namesPlace(title: string, phrase: string): boolean {
  return title.split(' ').filter(w => w.length > 2 && w !== 'the').join(' ') === phrase;
}

/** A name with the sign-off dropped: "Ridge Glow Inc." and "ridgeglowinc.com" both give "ridge glow" / "ridgeglowinc". */
export function nameKey(s: string): string {
  return normalizeWords(s.replace(/^\s*(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+)\.(?:com|ca|net|org)\b\S*$/i, '$1'))
    .filter(w => w !== 'the' && !SIGN_OFF.has(w)).join(' ');
}
/** True when `typed` is the listing's name, spaced or not ("qrx industries" is not "QRX Landscape Supply"). */
export function sameName(title: string, typed: string): boolean {
  const t = nameKey(title);
  return !!t && (t === typed || t.replace(/ /g, '') === typed.replace(/ /g, ''));
}

/**
 * Shows and events that already ended but match what was typed ("night owls", "a sailor's life with jo smith"):
 * people search what they saw on a poster or heard about. Most recent first, within `days`.
 */
export function endedListings(entities: readonly DiscoveryEntity[], q: string, now = new Date(), days = 120, max = 3): DiscoveryEntity[] {
  const typed = new Set(normalizeWords(q).filter(w => !STOP.has(w)).map(stem));
  if (!typed.size) return [];
  const since = now.getTime() - days * 86_400_000;
  const hits: Array<{ e: DiscoveryEntity; end: number }> = [];
  for (const e of entities) {
    if (e.kind !== 'event') continue;
    const end = Date.parse(e.end);
    if (!(end <= now.getTime() && end >= since)) continue;
    const title = new Set(normalizeWords(e.title).filter(w => !STOP.has(w) && !/^\d+$/.test(w)).map(stem));
    if (!title.size) continue;
    // Every typed word is in the title ("night owls"), or every title word was typed plus a few more ("a sailor's life with jo smith").
    const all = (a: Set<string>, b: Set<string>) => [...a].every(w => b.has(w) || (SYNONYMS[w] ?? []).some(s => b.has(stem(s))));
    const typedInTitle = all(typed, title) && (typed.size >= 2 || [...typed][0].length >= 6);
    const titleInTyped = title.size >= 2 && all(title, typed);
    if (typedInTitle || titleInTyped) hits.push({ e, end });
  }
  return hits.sort((a, b) => b.end - a.end).slice(0, max).map(h => h.e);
}

export function searchListings(entities: readonly DiscoveryEntity[], occurrences: readonly MarketOccurrence[], q: string, now = new Date()): ListingResults {
  let query = parseListingQuery(q);
  const empty: ListingResults = { groups: {}, total: 0, partial: false };
  if (!query.words.length && !query.kinds.length && !query.when && !query.free) return empty;

  // "shooting in beltline", "road closure": a safety search. Listings only answer
  // it word for word; a near miss ("shopping", "Road Hammers") reads as a joke.
  const strict = parseSearchIntent(q, now.getTime()).topics.some(t => t !== 'news');
  type Hit = { e: DiscoveryEntity; score: number; matched: number; sure: number; at: number };
  const hits: Hit[] = [];
  const phrase = normalizeWords(expandAbbreviations(q)).join(' ');
  // "market mall" is a place we list, not "markets" + "mall": keep every word, drop the kind filter.
  if (query.kinds.length && phrase.includes(' ') && entities.some(e => e.kind === 'business' && namesPlace(normalizeWords(e.title).join(' '), phrase))) {
    query = { ...query, kinds: [], words: phrase.split(' ').filter(w => !STOP.has(w)).map(stem) };
  }
  // "Panorama Hills" is a place, not two keywords: listings have to name it.
  const placeName = query.words.length > 1 && COMMUNITY_PHRASES.has(phrase) ? phrase : null;
  const named = nameKey(q);
  // "908 17 ave sw #212": someone looking up the business at that address.
  const address = /^\s*\d/.test(q) ? addressKey(q) : null;
  for (const e of entities) {
    if (address && 'address' in e && addressKey(e.address as string) === address) {
      hits.push({ e, score: 100, matched: query.words.length, sure: query.words.length, at: nextTime(e, occurrences, undefined, now) ?? Infinity });
      continue;
    }
    const at = nextTime(e, occurrences, query.when, now);
    if (at === null) continue;
    if (query.free && !isFree(e)) continue;
    // Only kind words ("markets", "events this weekend"): every listing of that kind.
    if (!query.words.length && query.kinds.length && !query.kinds.includes(e.kind)) continue;
    const x = indexed(e);
    let score = 0; let matched = 0; let sure = 0; let strong = false;
    for (const w of query.words) { const s = scoreWord(x, w, strict); if (s.score > 0) { matched++; score += s.score; strong ||= s.strong; if (s.sure) sure++; } }
    // At least one word has to land in the title, place, tags or summary.
    if (query.words.length && (!matched || !strong)) continue;
    if (placeName && !normalizeWords([e.title, e.neighbourhood, 'venue' in e ? e.venue : '', e.summary, ...e.tags].join(' ')).join(' ').includes(placeName)) continue;
    if (query.kinds.includes(e.kind)) score += 6;
    const title = x.fields[0][2];
    if (phrase.length > 2 && title.includes(phrase)) score += title.startsWith(phrase) ? 12 : 8;
    // Typed the listing's own name ("theatre riverside"): it leads, ahead of a Featured niche owner. The searcher comes first.
    if (named && sameName(e.title, named)) score += 80;
    // "market mall" → CF Market Mall itself: a place named exactly what was typed (give or take "the" or a short brand prefix) beats listings held there.
    if (e.kind === 'business' && phrase.includes(' ') && namesPlace(title, phrase)) score += 6;
    score += Math.min(3, (e.scores?.featured ?? 0) + (e.scores?.editorial ?? 0));
    // Verified by the organization: a notch up, never past a better match (verified.ts).
    score += verifiedBoost(e, 'search', now.getTime());
    // A Featured Partner leads the searches its niche covers, and gets a nudge on any other match.
    if (ownsSearch(e, q, now.getTime())) score += 60; else if (featuredActive(e, now.getTime())) score += 2;
    hits.push({ e, score, matched, sure, at });
  }
  const need = query.words.length;
  let chosen = hits.filter(h => h.matched === need);
  let partial = false;
  // Nothing matched every word: show listings that match most of them, strongest first.
  // Only words the listing really says count here: a typo guess on top of a miss is noise.
  if (!chosen.length && need >= 2 && !strict) {
    const most = Math.max(0, ...hits.map(h => h.sure));
    chosen = most >= Math.ceil(need / 2) ? hits.filter(h => h.sure === most && h.score >= FIELD.tag).sort((a, b) => b.score - a.score).slice(0, 12) : [];
    partial = chosen.length > 0;
  }
  // Ties (same score band) go to whatever happens soonest.
  chosen.sort((a, b) => Math.round(b.score) - Math.round(a.score) || a.at - b.at || a.e.title.localeCompare(b.e.title));
  const best = new Map<EntityKind, number>();
  for (const h of chosen) if (!best.has(h.e.kind)) best.set(h.e.kind, h.score + (query.kinds.includes(h.e.kind) ? 100 : 0));
  const order = [...best.keys()].sort((a, b) => best.get(b)! - best.get(a)! || KIND_ORDER.indexOf(a) - KIND_ORDER.indexOf(b));
  const groups: ListingResults['groups'] = {};
  for (const kind of order) groups[kind] = chosen.filter(h => h.e.kind === kind).map(h => h.e);
  const result: ListingResults = { groups, total: chosen.length, partial };
  if ((!result.total || partial) && !strict) {
    const fixed = correctQuery(q, entities);
    if (fixed && fixed !== normalizeWords(q).join(' ')) {
      const retry = searchListings(entities, occurrences, fixed, now);
      if (retry.total && !retry.partial) result.didYouMean = fixed;
    }
  }
  return result;
}

// ─── Did you mean ──────────────────────────────────────────────────────────

let vocabFor: readonly DiscoveryEntity[] | null = null;
let vocab = new Set<string>();
function vocabulary(entities: readonly DiscoveryEntity[]): Set<string> {
  if (vocabFor === entities) return vocab;
  vocab = new Set<string>();
  for (const e of entities) for (const t of normalizeWords([e.title, e.neighbourhood, ...e.tags, ...e.categories].join(' '))) if (t.length >= 4) vocab.add(t);
  for (const c of CALGARY_COMMUNITIES) for (const t of normalizeWords(c.name)) if (t.length >= 4) vocab.add(t);
  vocabFor = entities;
  return vocab;
}

/** Each unknown word swapped for the nearest known one, or null when nothing changes. */
export function correctQuery(q: string, entities: readonly DiscoveryEntity[]): string | null {
  const words = vocabulary(entities);
  let changed = false;
  const out = normalizeWords(q).map(w => {
    // Four letters is too short to guess at: "drag" isn't "drug".
    if (w.length < 5 || words.has(w) || STOP.has(w) || KIND_WORDS[w] || /\d/.test(w)) return w;
    let best: [string, number] | null = null;
    const max = w.length >= 8 ? 2 : 1;
    for (const t of words) {
      if (t.length < 5 || (t[0] !== w[0] && t[1] !== w[1])) continue;
      const d = editDistance(w, t, max);
      if (d <= max && (!best || d < best[1])) best = [t, d];
    }
    if (best) { changed = true; return best[0]; }
    return w;
  });
  return changed ? out.join(' ') : null;
}

// ─── Nearby ────────────────────────────────────────────────────────────────

/**
 * Listings in the same quadrant, soonest first, for a community search that
 * found no listing of its own ("Seton" → what's on in the SE).
 *
 * With `from` (a community name) they're ranked by how close they really are,
 * centre to centre, with an event two weeks out counting as a couple of km
 * farther than one this weekend. Listings in the searched community itself
 * come first. Quadrant order is the fallback when a community has no centre.
 */
export function nearbyListings(entities: readonly DiscoveryEntity[], occurrences: readonly MarketOccurrence[], quadrant: string, now = new Date(), max = 6, from?: string): DiscoveryEntity[] {
  const origin = communityCentre(from);
  if (origin) {
    const hits: Array<{ e: DiscoveryEntity; rank: number }> = [];
    for (const e of entities) {
      if (e.developmentOnly || e.kind === 'guide' || e.kind === 'neighbourhood' || !e.neighbourhood) continue;
      const where = communityByName(e.neighbourhood)?.community.name ?? e.neighbourhood;
      const centre = communityCentre(where);
      if (!centre) continue;
      const km = kmBetween(origin, centre);
      if (km > NEAR_KM) continue;
      const at = nextTime(e, occurrences, undefined, now);
      if (at === null) continue;
      // Events more than six weeks out aren't "what's near you"; a place you can go any day sits mid-pack.
      const days = at === Infinity ? 5 : Math.max(0, (at - now.getTime()) / 86_400_000);
      if (days > 42) continue;
      hits.push({ e, rank: km + days / 7 });
    }
    const out = hits.sort((a, b) => a.rank - b.rank || a.e.title.localeCompare(b.e.title))
      .filter((h, i, all) => all.findIndex(o => o.e.title === h.e.title) === i)
      .slice(0, max).map(h => h.e);
    if (out.length >= 3) return out;
  }
  const quadrantOf = (e: DiscoveryEntity) => e.kind === 'neighbourhood' ? e.quadrant : e.neighbourhood ? communityByName(e.neighbourhood)?.community.quadrant : undefined;
  return entities
    .filter(e => !e.developmentOnly && e.kind !== 'guide' && quadrantOf(e) === quadrant)
    .map(e => ({ e, at: nextTime(e, occurrences, undefined, now) }))
    .filter((h): h is { e: DiscoveryEntity; at: number } => h.at !== null)
    .sort((a, b) => (a.e.kind === 'neighbourhood' ? 1 : 0) - (b.e.kind === 'neighbourhood' ? 1 : 0) || a.at - b.at)
    .filter((h, i, all) => all.findIndex(o => o.e.title === h.e.title) === i)
    .slice(0, max).map(h => h.e);
}
/** How far "near" reaches, centre to centre: a short drive in Calgary. */
const NEAR_KM = 9;

// ─── "Best …" ──────────────────────────────────────────────────────────────

/**
 * Listed places that answer "best pho" or "best plumbers": our own listings
 * of places only, ranked like any search (verified a notch up). Never a paid
 * ranking, and empty rather than a near miss.
 */
export function bestPicks(entities: readonly DiscoveryEntity[], occurrences: readonly MarketOccurrence[], thing: string, now = new Date(), max = 6): DiscoveryEntity[] {
  const r = searchListings(entities, occurrences, thing, now);
  if (r.partial) return [];
  return [...(r.groups.business ?? []), ...(r.groups.market ?? [])].filter(e => !e.developmentOnly).slice(0, max);
}

/** The Local service a "best …" search names, when it's one of ours: "plumbers" → Plumbers. */
export function serviceFor(thing: string): LocalService | undefined {
  const key = normalizeWords(thing).map(stem).join(' ');
  if (!key) return undefined;
  return LOCAL_SERVICES.find(s => [s.label, ...s.trades, ...s.match].some(m => normalizeWords(m).map(stem).join(' ') === key));
}
