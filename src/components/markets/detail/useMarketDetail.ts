import { useState } from 'react';
import type { Business, DiscoveryEntity, Market, MarketOccurrence } from '../../../types/discovery';
import { entityPath } from '../../../lib/discovery';
import { googleCalendarUrl, icsFile } from '../../../lib/calendarFile';
import {
  communityFor, eventsSameDay, guideTake, isOpen, neighbourhoodFor, nextOpen, quadrantOf, schedulePattern, season, statusLine, upcoming,
} from '../../../lib/marketDays';
import { eventArtwork, organizerMarkets } from '../../../lib/organizations';
import { shelfOf, SHELVES } from '../../../lib/localShelves';
import { isOwnerVerified } from '../../../lib/verified';
import { useVerifiedListing } from '../../../lib/claimsApi';
import { organizationClaimPath } from '../../../lib/claimOrganization';
import { useMinute } from '../MarketsPhone';
import { useCalgaryWeather } from '../../../hooks/useCalgaryWeather';

export type MarketPageInput = { market: Market; all: readonly DiscoveryEntity[]; occurrences: readonly MarketOccurrence[] };

/**
 * Every fact one market's page reads, worked out once and handed to each
 * section as `ctx`. This is the template for every /markets/:slug page.
 */
export function useMarketDetail({ market, all, occurrences }: MarketPageInput) {
  const [now] = useState(() => new Date());
  /** Ticks once a minute for live "open now / closes in" copy. */
  const tick = useMinute();
  const weather = useCalgaryWeather();
  const [shared, setShared] = useState(false);

  const dates = upcoming(market, occurrences, now);
  const next = nextOpen(market, occurrences, now);
  const open = isOpen(next, tick);
  const pattern = schedulePattern(dates);
  const kind = season(market);
  const quadrant = quadrantOf(market);
  const take = guideTake(market, all);
  const hood = neighbourhoodFor(market, all);
  const community = communityFor(market);
  const sameDay = next ? eventsSameDay(next.start, all, market.neighbourhood) : [];
  const url = `https://calgarywatch.ca${entityPath(market)}`;
  const calFor = (o: MarketOccurrence) => ({ id: `${market.id}-${o.id}`, title: market.title, start: o.start, end: o.end, location: [market.venue, market.address].filter(Boolean).join(', '), description: market.summary, url });
  const cal = next ? calFor(next) : null;
  const googleCal = (o: MarketOccurrence) => googleCalendarUrl(calFor(o));
  const organizerSite = market.sources.find(s => s.kind === 'official')?.url;
  const official = market.sources.find(s => s.kind === 'official') ?? market.sources[0];
  /** Organizer-granted image (poster/photo) with its credit, if any. Always print the credit. */
  const art = eventArtwork(market, all);
  const photo = [market.image, ...(market.images ?? [])].find(i => i?.src && i.credit) ?? null;
  const others = all
    .filter((e): e is Market => e.kind === 'market' && e.id !== market.id)
    .map(m => ({ m, n: nextOpen(m, occurrences, now) }))
    .filter((x): x is { m: Market; n: MarketOccurrence } => !!x.n)
    .sort((a, b) => Date.parse(a.n.start) - Date.parse(b.n.start))
    .slice(0, 4);

  /** Download an .ics for the next market day. */
  const download = () => {
    if (!cal) return;
    const blob = new Blob([icsFile(cal)], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${market.slug}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: market.title, text: next ? `${market.title}, ${statusLine(next, now)}` : market.title, url });
      else { await navigator.clipboard.writeText(url); setShared(true); setTimeout(() => setShared(false), 2500); }
    } catch { /* dismissed */ }
  };

  // The organization behind the market, and the other locations it runs.
  const org = market.organizerEntityId ? all.find((e): e is Business => e.kind === 'business' && e.id === market.organizerEntityId) : undefined;
  const orgShelf = org ? SHELVES.find(s => s.id === shelfOf(org)) : undefined;
  const sisters = org ? organizerMarkets(org.id, all, now.getTime()).filter(m => m.id !== market.id) : [];
  /** Claimed by the organizer (build stamp or a claim approved since the build). Claimed = a CalgaryWatch partner market. */
  const verified = useVerifiedListing(market.id, isOwnerVerified(market));
  const claimPath = organizationClaimPath(market, all);
  const vendorApply = `/apply/${encodeURIComponent(market.id)}`;
  const confirmed = dates.filter(o => !o.cancelled).length;

  return {
    market, all, occurrences, now, tick, weather,
    dates, next, open, pattern, kind, quadrant, confirmed,
    take, hood, community, sameDay, others,
    url, cal, calFor, googleCal, download, share, shared,
    organizerSite, official, art, photo,
    org, orgShelf, sisters, verified, claimPath, vendorApply,
  };
}

export type MarketCtx = ReturnType<typeof useMarketDetail>;
