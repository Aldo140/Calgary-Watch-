import { useEffect, useState } from 'react';
import { isPubliclyVisible, type Incident } from '../types';

/**
 * The newest public reports, read once and shared for a couple of minutes.
 *
 * Search uses this to answer "seton", "yesterday police" and the like. It is
 * the map's own query shape (visibility == 'public', newest first), so the
 * rules and the existing composite index already allow it; 200 is the most a
 * public list query may ask for. Nothing is read until `enabled`.
 */

export const LATEST_LIMIT = 200;
const FRESH_MS = 2 * 60_000;

export type LatestReports = { status: 'idle' | 'loading' | 'ready' | 'error'; incidents: Incident[]; oldest: number | null };

let cache: { at: number; incidents: Incident[] } | null = null;
let inflight: Promise<Incident[]> | null = null;

function load(): Promise<Incident[]> {
  if (cache && Date.now() - cache.at < FRESH_MS) return Promise.resolve(cache.incidents);
  inflight ??= Promise.all([import('firebase/firestore'), import('../firebase')])
    .then(async ([{ collection, getDocs, limit, orderBy, query, where }, { db }]) => {
      if (!db) return [];
      const snap = await getDocs(query(collection(db, 'incidents'), where('visibility', '==', 'public'), orderBy('timestamp', 'desc'), limit(LATEST_LIMIT)));
      const now = Date.now();
      return snap.docs
        .map(d => { const x = d.data(); return { id: d.id, ...x, lat: Number(x.lat), lng: Number(x.lng) } as Incident; })
        .filter(i => isPubliclyVisible(i) && (!i.expires_at || i.expires_at > now));
    })
    .then(incidents => { cache = { at: Date.now(), incidents }; return incidents; })
    .finally(() => { inflight = null; });
  return inflight;
}

export function useLatestReports(enabled: boolean): LatestReports {
  const [state, setState] = useState<LatestReports>(() => (cache ? { status: 'ready', incidents: cache.incidents, oldest: oldestOf(cache.incidents) } : { status: 'idle', incidents: [], oldest: null }));
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setState(s => (s.status === 'ready' ? s : { ...s, status: 'loading' }));
    load()
      .then(incidents => { if (live) setState({ status: 'ready', incidents, oldest: oldestOf(incidents) }); })
      .catch(() => { if (live) setState({ status: 'error', incidents: [], oldest: null }); });
    return () => { live = false; };
  }, [enabled]);
  return state;
}

function oldestOf(list: Incident[]): number | null {
  return list.length ? Math.min(...list.map(i => i.timestamp)) : null;
}

const dayCache = new Map<string, Promise<Incident[]>>();

/**
 * Public reports inside one window ("seton mar 3"), for a day older than the
 * newest 200 reach. Same query shape as the map (visibility == 'public',
 * newest first), narrowed by timestamp, so the existing index covers it.
 */
function loadBetween(from: number, to: number): Promise<Incident[]> {
  const key = `${from}-${to}`;
  let hit = dayCache.get(key);
  if (!hit) {
    hit = Promise.all([import('firebase/firestore'), import('../firebase')])
      .then(async ([{ collection, getDocs, limit, orderBy, query, where }, { db }]) => {
        if (!db) return [];
        const snap = await getDocs(query(collection(db, 'incidents'), where('visibility', '==', 'public'), where('timestamp', '>=', from), where('timestamp', '<=', to), orderBy('timestamp', 'desc'), limit(LATEST_LIMIT)));
        return snap.docs
          .map(d => { const x = d.data(); return { id: d.id, ...x, lat: Number(x.lat), lng: Number(x.lng) } as Incident; })
          .filter(i => isPubliclyVisible(i));
      })
      .catch(() => { dayCache.delete(key); return [] as Incident[]; });
    dayCache.set(key, hit);
  }
  return hit;
}

/** The latest reports, plus every report in `range` when the search named a day the latest don't reach. */
export function useReportsFor(enabled: boolean, range: { from: number; to: number } | null): LatestReports {
  const latest = useLatestReports(enabled);
  const [extra, setExtra] = useState<{ key: string; incidents: Incident[] } | null>(null);
  const key = range ? `${range.from}-${range.to}` : '';
  const needed = Boolean(range && enabled && latest.status === 'ready' && (latest.oldest === null || range.from < latest.oldest));
  useEffect(() => {
    if (!needed || !range) return;
    let live = true;
    loadBetween(range.from, range.to).then(incidents => { if (live) setExtra({ key, incidents }); });
    return () => { live = false; };
    // `key` stands in for the range object.
  }, [needed, key]);
  if (!needed) return latest;
  if (extra?.key !== key) return { ...latest, status: 'loading' };
  const seen = new Set(latest.incidents.map(i => i.id));
  const incidents = [...latest.incidents, ...extra.incidents.filter(i => !seen.has(i.id))];
  return { status: 'ready', incidents, oldest: oldestOf(incidents) };
}
