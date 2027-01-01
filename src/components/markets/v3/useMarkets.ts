import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { DiscoveryEntity, Event as EventEntity, Guide, Market, MarketOccurrence } from '../../../types/discovery';
import { matchesPeriod } from '../../../lib/discovery';
import { MARKET_TYPES, communityFor, dayKey, isOpen, marketCoords, marketWeek, neighbourhoodFor, nextOpen } from '../../../lib/marketDays';
import { useCalgaryWeather, type DailyForecast } from '../../../hooks/useCalgaryWeather';
import { describeSky } from '../../../lib/weatherCodes';
import { getDistance } from '../../../lib/geo';
import { isOnNow } from '../../../lib/eventPicks';
import { useMinute } from '../MarketsPhone';

export const DAY_MS = 86_400_000;

/** A day worth planning around: likely rain or snow, or properly cold. Indoor markets get flagged on those days. */
export const rough = (f?: DailyForecast) => !!f && ((describeSky(f.code).wet && (f.precipChance ?? 0) >= 50) || f.max <= -5);

export type Here = { lat: number; lng: number };

export type MarketsInput = {
  items: DiscoveryEntity[];
  all: readonly DiscoveryEntity[];
  occurrences: readonly MarketOccurrence[];
  period?: string;
  query: string;
};

/**
 * Every fact the /markets sections read, worked out once. Sections receive
 * this as `ctx` and never recompute data themselves.
 */
export function useMarkets({ items, all, occurrences, period, query }: MarketsInput) {
  const [now] = useState(() => new Date());
  /** Ticks once a minute, for live "open now / closes in" copy. */
  const tick = useMinute();
  const [params] = useSearchParams();
  const type = params.get('type') ?? '';
  const activeType = MARKET_TYPES.find(t => t.id === type);
  const everyMarket = useMemo(() => all.filter((e): e is Market => e.kind === 'market'), [all]);
  const weather = useCalgaryWeather();

  // "Closest to me": used for the sort only, in this tab; never stored or sent anywhere.
  const [here, setHere] = useState<Here | null>(null);
  const [locating, setLocating] = useState<'idle' | 'busy' | 'denied'>('idle');
  const kmTo = useCallback((m: Market) => {
    const c = here ? marketCoords(m) : null;
    return here && c ? getDistance(here.lat, here.lng, c[0], c[1]) : undefined;
  }, [here]);
  const locate = () => {
    if (here) { setHere(null); return; }
    if (!navigator.geolocation) { setLocating('denied'); return; }
    setLocating('busy');
    navigator.geolocation.getCurrentPosition(
      p => { setHere({ lat: p.coords.latitude, lng: p.coords.longitude }); setLocating('idle'); },
      () => setLocating('denied'),
      { maximumAge: 300_000, timeout: 10_000 },
    );
  };

  /** The markets this view lists (period, type and search applied), soonest (or closest) first. */
  const markets = useMemo(() => {
    const listed = items.filter((e): e is Market => e.kind === 'market').filter(m => !activeType || activeType.test(m));
    const start = (m: Market) => Date.parse(nextOpen(m, occurrences, now)?.start ?? '9999');
    const far = (m: Market) => kmTo(m) ?? Infinity;
    return listed.sort((a, b) => (here ? far(a) - far(b) : 0) || start(a) - start(b));
  }, [items, activeType, occurrences, now, here, kmTo]);

  const week = useMemo(() => marketWeek(everyMarket, occurrences, now), [everyMarket, occurrences, now]);
  const nextOf = useMemo(() => new Map(markets.map(m => [m.id, nextOpen(m, occurrences, now)])), [markets, occurrences, now]);
  const listedIds = useMemo(() => new Set(markets.map(m => m.id)), [markets]);

  // A day picked in the week planner narrows the browse list.
  const [day, setDay] = useState('');
  useEffect(() => { setDay(''); }, [period, type, query]);
  const browseRef = useRef<HTMLDivElement>(null);
  const toList = () => browseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const pickDay = (key: string) => { setDay(key); toList(); };

  /** Seven days with the count of listed markets and the forecast. */
  const days = week.map(d => {
    const f = weather.daily[dayKey.format(d.date)];
    return {
      key: d.key, date: d.date, label: d.label, on: d.on, forecast: f,
      count: new Set(d.on.filter(x => listedIds.has(x.market.id)).map(x => x.market.id)).size,
      sky: f ? { icon: describeSky(f.code).icon, label: describeSky(f.code).label, max: Math.round(f.max), min: Math.round(f.min), rough: rough(f) } : undefined,
    };
  });
  const dayOn = day ? week.find(d => d.key === day) : undefined;

  const lead = markets.find(m => nextOf.get(m.id));
  const leadNext = lead ? nextOf.get(lead.id) : undefined;
  const openNow = markets.filter(m => isOpen(nextOf.get(m.id), tick));
  const thisWeek = new Set(week.flatMap(d => d.on.map(x => x.market.id)));
  const fortnight = occurrences.filter(o => listedIds.has(o.marketId) && !o.cancelled && Date.parse(o.end) > now.getTime() && Date.parse(o.start) < now.getTime() + 14 * DAY_MS).length;
  /** Up to six next market days, one per market, soonest first. */
  const upNext = markets.map(m => ({ market: m, next: nextOf.get(m.id)! })).filter(p => !!p.next).slice(0, 6);

  const guide = all.find((e): e is Guide => e.kind === 'guide' && !!e.stops?.some(s => everyMarket.some(m => m.id === s.entityId)));
  const weekendEvents = all
    .filter((e): e is EventEntity => e.kind === 'event' && !e.cancelled && Date.parse(e.end) > now.getTime() && matchesPeriod(e.start, e.end, 'this-weekend', now))
    .sort((a, b) => Number(isOnNow(a, now.getTime())) - Number(isOnNow(b, now.getTime())) || (b.pricing === 'free' ? 1 : 0) - (a.pricing === 'free' ? 1 : 0) || Date.parse(a.start) - Date.parse(b.start))
    .slice(0, 3);
  const hoods = [...new Map(everyMarket.map(m => neighbourhoodFor(m, all)).filter(x => !!x).map(x => [x!.hood.id, x!.hood])).values()];
  const communities = [...new Map(everyMarket.map(communityFor).filter(c => !!c).map(c => [c!.slug, c!])).values()].slice(0, 6);

  return {
    // inputs
    items, all, occurrences, period, query, params, type, activeType, everyMarket,
    // clock + weather
    now, tick, weather,
    // location
    here, locating, locate, kmTo,
    // lists
    markets, week, days, nextOf, listedIds, lead, leadNext, openNow, thisWeek, fortnight, upNext,
    // day pick + scroll
    day, setDay, dayOn, pickDay, browseRef, toList,
    // around the markets
    guide, weekendEvents, hoods, communities,
  };
}

export type MarketsCtx = ReturnType<typeof useMarkets>;
