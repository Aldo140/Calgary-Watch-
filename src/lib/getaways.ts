import { GETAWAY_FEATURED, GETAWAY_LISTINGS, GETAWAY_TRIPS, type GetawayFeatured, type GetawayMood, type GetawayTrip } from '../content/getaways';

export const GETAWAYS_PATH = '/getaways';

/** "1 h 10" / "45 min". */
export function driveLabel(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

/** Trips nearest first, with dated things and tips that have passed taken off. */
export function liveTrips(now = new Date(), trips: GetawayTrip[] = GETAWAY_TRIPS): GetawayTrip[] {
  const t = now.getTime();
  const live = (until?: string) => !until || Date.parse(until) > t;
  return [...trips]
    .sort((a, b) => a.minutes - b.minutes)
    .map(trip => ({ ...trip, things: trip.things.filter(x => live(x.until)), tip: trip.tip && live(trip.tip.until) ? trip.tip : undefined }));
}

export function tripsForMood(trips: GetawayTrip[], mood: GetawayMood | 'All' | 'Under 2 hours'): GetawayTrip[] {
  if (mood === 'All') return trips;
  if (mood === 'Under 2 hours') return trips.filter(t => t.minutes <= 120);
  return trips.filter(t => t.moods.includes(mood));
}

/** Featured partners whose paid month is running now. */
export function activeGetawayFeatured(now = new Date(), list: GetawayFeatured[] = GETAWAY_FEATURED): GetawayFeatured[] {
  const t = now.getTime();
  return list.filter(f => t >= Date.parse(f.from) && t < Date.parse(f.until));
}

export const getawayListings = () => [...GETAWAY_LISTINGS].sort((a, b) => a.town.localeCompare(b.town) || a.name.localeCompare(b.name));
