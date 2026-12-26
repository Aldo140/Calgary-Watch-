import { useOrganizationLive } from '../lib/organizationLive';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SiteLayout } from '../components/site/SiteLayout';
import { SearchBoard } from '../components/site/SearchBoard';
import type { DiscoveryEntity } from '../types/discovery';
import type { Suggestion } from '../components/site/GlobalSearch';
import { discoveryRepository } from '../data/discovery';
import { CALGARY_COMMUNITIES } from '../data/calgaryCommunities';
import { DISCOVERY_SECTIONS, awaitingOwner, entityPath, normalizeSearch } from '../lib/discovery';
import { bestPicks, endedListings, nameKey, nearbyListings, sameName, searchListings, serviceFor } from '../lib/listingSearch';
import { answerCount, bareStreetGuess, communityByName, normalizeWords, parseSearchIntent, quadrantOnly } from '../lib/searchIntent';
import { useStreetLookup } from '../hooks/useStreetLookup';
import { recordSearch } from '../lib/searchDemand';
import { sectionsFor } from '../lib/searchSections';
import { highwayAnswerFor } from '../lib/highways';
import { offersForSearch } from '../lib/communityOffers';
import { POPULAR_VIA, TRENDING, popularHref, primeByDemand } from '../lib/searchTrends';
import { BEST_CATEGORIES, type BestCategory } from '../content/bestOf';
import { bestForQuery, bestPath, isRanked } from '../lib/bestOf';
import { serviceForQuery, shelfFor } from '../lib/cwPicks';
import { SAFETY_TOPICS } from '../content/safetyTopics';
import { safetyForQuery, safetyPath } from '../lib/safety';
import type { CrimeNewsFile } from '../lib/safetyNews';
import crimeNews from '../generated/crime-news.json';

const KIND: Record<string, string> = { event: 'Event', market: 'Market', business: 'Local', guide: 'Guide', neighbourhood: 'Neighbourhood' };
const SHORTCUTS: Suggestion[] = [
  ...DISCOVERY_SECTIONS.map(s => ({ label: s.label, note: 'Section', to: s.path })),
  { label: 'Date night', note: 'Section', to: '/date-night' },
  { label: 'Getaways from Calgary', note: 'Section', to: '/getaways' },
  { label: 'Highway conditions', note: 'Section', to: '/highways' },
  { label: 'Live map', note: 'Section', to: '/map' },
  { label: 'Check your community', note: 'Section', to: '/check-your-community' },
  { label: 'Best of Calgary', note: 'Section', to: '/best' },
  { label: 'Calgary safety news', note: 'Section', to: '/safety' },
];
const NEWS = crimeNews as CrimeNewsFile;
const NEWS_WORDS = /\b(?:police|crime|crimes|news|safety)\b/i;
const endDay = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'America/Edmonton' });
/** "Evil Dead the Musical has ended": when it ran, where, and who to follow for the next one. */
function endedCard(e: DiscoveryEntity, all: readonly DiscoveryEntity[]) {
  const ev = e as DiscoveryEntity & { start?: string; end?: string; venue?: string; organizer?: string; organizerEntityId?: string };
  const from = ev.start ? endDay.format(new Date(ev.start)) : '';
  const to = ev.end ? endDay.format(new Date(ev.end)) : '';
  const when = from && to && from !== to ? `Ran ${from} to ${to}` : from ? `Was on ${from}` : 'Already happened';
  const host = ev.organizerEntityId ? all.find(x => x.id === ev.organizerEntityId) : undefined;
  const next = host ? ` See what ${host.title} has on next.` : ' See what’s on now.';
  return { to: host ? entityPath(host) : '/events', label: `${e.title} has ended`, note: `${when}${ev.venue ? ` at ${ev.venue}` : ''}.${next}`, tag: 'Ended' };
}
const bestLabel = (c: BestCategory) => c.kind === 'food' ? `Best ${c.noun} in Calgary` : `${c.label} in Calgary`;
const bestNote = (c: BestCategory) => `${c.places.length} ${c.kind === 'food' ? 'spots' : 'companies'}, ${isRanked(c) ? 'ranked by how many guides name them' : 'A–Z with a source for every fact'}`;
/** What an empty box offers: the places Calgary searched for most lately. */
const POPULAR: Suggestion[] = TRENDING.slice(0, 6).map(t => ({ label: t.label, note: t.note, to: popularHref(t.to) }));
const COMMUNITY_KEYS = CALGARY_COMMUNITIES.flatMap(c => [c.name, ...(c.aliases ?? [])].map(raw => ({ label: raw.replace(/\b\p{Ll}/gu, ch => ch.toUpperCase()), key: normalizeWords(raw).join(' '), c })));

/**
 * /search, in its own small chunk: listings ranked by searchListings, the
 * ready-made report answers from parseSearchIntent, and suggestions while
 * typing, all from data already in the page. Nothing waits on the network.
 */
export default function SearchPage() {
  useOrganizationLive();
  const [params] = useSearchParams();
  const q = normalizeSearch(params.get('q') ?? '');
  const lastQuery = useRef(q);
  useEffect(() => {
    if (lastQuery.current === q) return;
    lastQuery.current = q;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [q]);
  // A tap on a popular pick isn't new demand: counting it would let the list feed itself.
  const fromPopular = params.get('via') === POPULAR_VIA;
  const all = discoveryRepository.list();
  const occurrences = useMemo(() => discoveryRepository.occurrences(), [all]);
  const now = useMemo(() => Date.now(), [q]);
  const ranked = useMemo(() => searchListings(all, occurrences, q, new Date(now)), [all, occurrences, q, now]);
  // Listed free but not claimed yet: white-pages rows beside the listings, never ranked in them (Aldo, Nov 25).
  const directory = useMemo(() => {
    if (!q) return [];
    const found = searchListings(discoveryRepository.claimable().filter(awaitingOwner), [], q, new Date(now));
    return found.partial ? [] : Object.values(found.groups).flat().filter((e): e is NonNullable<typeof e> => Boolean(e)).slice(0, 24);
  }, [q, now, all]);
  // "edmonton to calgary highway", "trans canada": live 511 conditions answer it, not word matches,
  // and not a guessed City street ("Edmonton Highway").
  const highway = useMemo(() => highwayAnswerFor(q), [q]);
  const intentRaw = useMemo(() => {
    const p = parseSearchIntent(q, now);
    return highway ? { ...p, street: null } : p;
  }, [q, now, highway]);
  // An exact white-pages hit ("908 17 ave sw #212") beats listings that only match some of the words.
  // So does a street or postal code: "5732 18 ave ne" half-matching "Bridgeland-Riverside" on "ave" is noise.
  // So does a white-pages business typed by name ("ridge glow inc"): a listing that only shares a word with it is noise.
  const namedInDirectory = useMemo(() => {
    const typed = nameKey(q);
    return Boolean(typed) && directory.some(e => sameName(e.title, typed)) && !Object.values(ranked.groups).flat().some(e => e && sameName(e.title, typed));
  }, [q, directory, ranked.groups]);
  // A show that already ran ("night owls"): say so, with who put it on, instead of guessing from single words.
  const ended = useMemo(() => q && (!ranked.total || ranked.partial) && !intentRaw.communities.length && !intentRaw.street && !intentRaw.topics.length ? endedListings(all, q, new Date(now)) : [], [q, ranked.total, ranked.partial, intentRaw, all, now]);
  const results = useMemo(() => (ranked.partial && (directory.length || ended.length || intentRaw.street || intentRaw.postal || highway)) || namedInDirectory ? { ...ranked, groups: {}, total: 0, partial: false } : ranked, [ranked, directory.length, ended.length, intentRaw, namedInDirectory, highway]);
  const parsed = useMemo(() => {
    const p = intentRaw;
    // "plumber", "mechanic", "snow removal" with no listing of our own: answer it like
    // "best plumbers" (the Local service and where to look) instead of an empty page.
    return !p.best && !p.topics.length && !p.communities.length && (!results.total || results.partial) && serviceFor(q) ? { ...p, best: { thing: q } } : p;
  }, [q, intentRaw, results.total, results.partial]);
  const bestMatches = useMemo(() => bestForQuery(q), [q]);
  const bestLists = useMemo(() => [
    ...bestMatches.map(c => ({ to: bestPath(c), label: bestLabel(c), note: bestNote(c) })),
    ...sectionsFor(q, parsed.communities.length > 0),
    ...ended.map(e => endedCard(e, all)),
  ], [bestMatches, q, parsed.communities.length, ended, all]);
  // "plumber", "window cleaning": a service list answers as a decision, Pick first (src/components/picks).
  // Community partner promos, only for searches about their topics.
  const offers = useMemo(() => offersForSearch(all, q, now), [all, q, now]);
  const pickShelf = useMemo(() => { const svc = serviceForQuery(q); return svc ? shelfFor(svc.id, all, now) : null; }, [q, all, now]);
  // A cited Best of Calgary list beats the "best …" card; the card covers everything else.
  // A service with a Pick desk answers on its own, so the generic "best …" card stays out of the way.
  const best = useMemo(() => parsed.best && !bestLists.length && !pickShelf
    ? { picks: bestPicks(all, occurrences, parsed.best.thing, new Date(now)), service: serviceFor(parsed.best.thing) }
    : undefined, [parsed.best, bestLists.length, pickShelf, all, occurrences, now]);
  // "Best pho" counts as answered only when we list one, so Search demand still shows what to add.
  const safety = useMemo(() => {
    const topics = safetyForQuery(q);
    if (!topics.length && !NEWS_WORDS.test(q)) return undefined;
    const slugs = new Set(topics.map(t => t.slug));
    const where = parsed.communities[0]?.community.name;
    const allOnTopic = slugs.size ? NEWS.items.filter(h => h.topics.some(s => slugs.has(s))) : NEWS.items;
    // "police yesterday": yesterday's headlines first, when there are any.
    const w = parsed.time;
    const inWindow = w ? allOnTopic.filter(h => { const t = Date.parse(h.publishedAt); return t >= w.from && t <= w.to; }) : [];
    const onTopic = inWindow.length ? inWindow : allOnTopic;
    const local = where ? onTopic.filter(h => h.community === where) : [];
    return {
      topics: topics.map(t => ({ to: safetyPath(t), label: `${t.label} in Calgary`, note: 'Recent headlines, what to do and who to call' })),
      headlines: (local.length ? local : onTopic).slice(0, 4),
    };
  }, [q, parsed]);
  // Nothing else answered "madigan": try it as a street, and show it only if the City's register has it.
  const bare = useMemo(() => q && !results.total && !answerCount(parsed) && !bestLists.length && !safety?.topics.length ? bareStreetGuess(parsed, q) : null,
    [q, results.total, parsed, bestLists.length, safety]);
  const bareLookup = useStreetLookup(bare);
  const intent = useMemo(() => bare && bareLookup.status === 'ready' ? { ...parsed, street: bare } : parsed, [parsed, bare, bareLookup.status]);
  // "auburn bay ln" is a street in Auburn Bay: what's close to it is what's close to Auburn Bay.
  // The register's answer (shared with the street card, so no second read) beats the name guess.
  const streetLookup = useStreetLookup(intent.street && !intent.postal ? intent.street : null);
  const streetHood = streetLookup.answer ? communityByName(streetLookup.answer.community)?.community : undefined;
  const place = intent.communities[0]?.community ?? (intent.street && !intent.postal ? streetHood ?? intent.street.likely?.community : undefined);
  const quadrant = quadrantOnly(intent);
  const nearby = useMemo(() => {
    // "north east": what's on across the quadrant.
    if (quadrant && results.total < 3) {
      const items = nearbyListings(all, occurrences, quadrant, new Date(now), 8);
      return items.length ? { title: <>On in the <span>{quadrant}.</span></>, note: 'Events, markets and places in this quadrant, soonest first.', items } : undefined;
    }
    // A community with one or two listings of its own ("west hillhurst") still gets what's close by.
    if (results.total >= 3 || !place) return undefined;
    const own = new Set(Object.values(results.groups).flat().map(e => e?.id));
    const items = nearbyListings(all, occurrences, place.quadrant, new Date(now), 8, place.name).filter(e => !own.has(e.id)).slice(0, 6);
    const area = place.quadrant === 'Centre' ? 'in the city centre' : `in the ${place.quadrant}`;
    return items.length ? { title: <>Near {place.name}, <span>{area}.</span></>, note: results.total ? `Also close to ${place.name}, closest first.` : 'Nothing listed in this community yet, so here’s what’s closest.', items } : undefined;
  }, [results.total, results.groups, place, quadrant, all, occurrences, now]);

  const answers = q ? answerCount(intent) + (best?.picks.length ? 1 : 0) : 0;
  // Nearby listings are real answers too, so a community search isn't logged as "1 result" when there's more to show.
  const resultCount = results.total + directory.length + answers + (highway ? 1 : 0) + (pickShelf ? 1 : 0) + bestLists.length + (safety?.topics.length ?? 0) + (nearby?.items.length ? 1 : 0);

  // Record what people look for (anonymously), once the result count settles.
  const pending = useRef<{ q: string; n: number } | null>(null);
  useEffect(() => {
    // Wait for the street register so "madigan" is counted once, with its real answer.
    if (!q || fromPopular || bareLookup.status === 'loading') return;
    pending.current = { q, n: resultCount };
    const t = window.setTimeout(() => { pending.current = null; recordSearch(q, resultCount); }, 1200);
    return () => clearTimeout(t);
  }, [q, fromPopular, resultCount, bareLookup.status]);
  // Opening a result (or searching again) inside that wait used to drop the search.
  useEffect(() => () => {
    const p = pending.current;
    pending.current = null;
    if (p) recordSearch(p.q, p.n);
  }, [q]);

  const suggest = useCallback((typed: string): Suggestion[] => {
    const text = normalizeWords(typed).join(' ');
    if (text.length < 2) return [];
    const out: Suggestion[] = [];
    const seen = new Set<string>();
    for (const { label, key, c } of COMMUNITY_KEYS) {
      if (out.length >= 3) break;
      if (!(key.startsWith(text) || key.split(' ').some(w => w.startsWith(text))) || seen.has(key)) continue;
      seen.add(key);
      // An alias ("Kensington") shows as typed, with the official community beside it.
      const where = label === c.name ? c.quadrant : `${c.name}, ${c.quadrant}`;
      out.push({ label, note: c.quadrant === 'Centre' && label === c.name ? 'Community' : `Community · ${where}`, to: `/search?q=${encodeURIComponent(label)}` });
    }
    for (const c of BEST_CATEGORIES) {
      if (out.length >= 5) break;
      if (c.keywords.some(k => normalizeWords(k).join(' ').startsWith(text)) || normalizeWords(bestLabel(c)).join(' ').startsWith(text)) out.push({ label: bestLabel(c), note: 'Best of Calgary', to: bestPath(c) });
    }
    for (const t of SAFETY_TOPICS) {
      if (out.length >= 5) break;
      if ([t.label, ...t.keywords].some(k => normalizeWords(k).join(' ').startsWith(text))) out.push({ label: `${t.label} in Calgary`, note: 'Safety news', to: safetyPath(t) });
    }
    for (const s of SHORTCUTS) if (normalizeWords(s.label).join(' ').startsWith(text) && out.length < 5) out.push(s);
    // Listings whose title or place starts a word with what's typed, one per title.
    const last = text.split(' ').at(-1) ?? '';
    for (const e of Object.values(searchListings(all, occurrences, typed).groups).flat()) {
      if (!e || out.length >= 7) break;
      const title = normalizeWords(e.title).join(' ');
      if (seen.has(title) || !normalizeWords(`${e.title} ${e.neighbourhood ?? ''}`).some(w => w.startsWith(last))) continue;
      seen.add(title);
      out.push({ label: e.title, note: KIND[e.kind], to: entityPath(e) });
    }
    // What Calgary searches for most rises to the top; the rest keep their order.
    return primeByDemand(out);
  }, [all, occurrences]);

  return (
    <SiteLayout>
      <SearchBoard key={q} q={q} best={best} pickShelf={pickShelf} bestLists={bestLists} safety={safety} intent={intent} now={now} groups={results.groups as Record<string, typeof all[number][]>}
        resultCount={resultCount} answers={answers}
        partial={results.partial} didYouMean={results.didYouMean} suggest={suggest} popular={POPULAR} nearby={nearby} directory={directory} offers={offers} highway={highway} />
    </SiteLayout>
  );
}
