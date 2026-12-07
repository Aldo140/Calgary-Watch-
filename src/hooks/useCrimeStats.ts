import { useState, useEffect } from 'react';
import { fetchCalgary311 } from '../lib/calgary311';
import { snapshotStats } from '../lib/communitySnapshot';

export interface CrimeStatEntry {
  crime: number;
  violent: number;
  property: number;
  disorder: number;
  year: number;
  dataSource?: 'statcan' | '311';
}

export interface CrimeYearEntry {
  year: number;
  crime: number;
  violent: number;
  property: number;
  disorder: number;
}

// Edmonton EPS categories still classify by offence name.
function classifyCategory(category: string): 'violent' | 'property' | 'other' {
  const c = category.toLowerCase();
  if (/assault|robbery|violence/i.test(c)) return 'violent';
  if (/break.*enter|theft/i.test(c)) return 'property';
  return 'other';
}

/**
 * Fetches Calgary Community Crime + Disorder statistics from Open Data.
 * Returns:
 *   stats      — Map<community_lowercase, latest-year totals>
 *   yearlyStats — Map<community_lowercase, per-year breakdown sorted ascending>
 * Refreshes every 24 hours (data is not real-time).
 */
// localStorage cache so the choropleth paints instantly on repeat visits;
// the network refresh still runs in the background when the cache is stale.
const STATS_CACHE_KEY = 'cw_311_stats_v2';
const STATS_CACHE_TTL = 12 * 60 * 60 * 1000; // 12 h

function readStatsCache(): { stats: Map<string, CrimeStatEntry>; yearly: Map<string, CrimeYearEntry[]>; fresh: boolean } | null {
  try {
    const raw = localStorage.getItem(STATS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; stats: [string, CrimeStatEntry][]; yearly: [string, CrimeYearEntry[]][] };
    if (!Array.isArray(parsed.stats) || !Array.isArray(parsed.yearly)) return null;
    return {
      stats: new Map(parsed.stats),
      yearly: new Map(parsed.yearly),
      fresh: Date.now() - parsed.ts < STATS_CACHE_TTL,
    };
  } catch {
    return null;
  }
}

function writeStatsCache(stats: Map<string, CrimeStatEntry>, yearly: Map<string, CrimeYearEntry[]>): void {
  try {
    localStorage.setItem(STATS_CACHE_KEY, JSON.stringify({
      ts: Date.now(),
      stats: [...stats.entries()],
      yearly: [...yearly.entries()],
    }));
  } catch { /* storage full / private mode */ }
}

export function useCrimeStats(): {
  stats: Map<string, CrimeStatEntry>;
  yearlyStats: Map<string, CrimeYearEntry[]>;
  isLoading: boolean;
} {
  // First paint: this browser's cache, else the snapshot shipped with the build
  // (Calgary only), so community pages render before the City's API answers.
  const [stats, setStats] = useState<Map<string, CrimeStatEntry>>(() => readStatsCache()?.stats ?? snapshotStats().stats);
  const [yearlyStats, setYearlyStats] = useState<Map<string, CrimeYearEntry[]>>(() => readStatsCache()?.yearly ?? snapshotStats().yearly);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    // Cache fresh enough → skip the network entirely this session
    const cached = readStatsCache();
    if (cached?.fresh && cached.stats.size > 0) return;

    const fetchStats = async () => {
      setIsLoading(true);
      try {
        const { stats: merged, yearly } = await fetchCalgary311();
        if (cancelled) return;

        // ── Edmonton EPS Crime Stats ──────────────────────────────────────
        try {
          const epsRes = await fetch('https://dashboard.edmonton.ca/resource/xthe-mnvi.json?$limit=50000');
          if (epsRes.ok && !cancelled) {
            const epsData: any[] = await epsRes.json();
            const epsCrimeByNbrYr    = new Map<string, Map<number, number>>();
            const epsViolentByNbrYr  = new Map<string, Map<number, number>>();
            const epsPropertyByNbrYr = new Map<string, Map<number, number>>();
            let maxEpsYear = 0;

            for (const row of epsData) {
              const year = parseInt(row.year ?? row.occurrence_year ?? '0', 10);
              const nbhd = (row.neighbourhood ?? row.neighborhood ?? '').toLowerCase().trim();
              if (!nbhd || !year) continue;
              if (year > maxEpsYear) maxEpsYear = year;
              const count = parseInt(row.incident_count ?? row.crime_count ?? '1', 10);
              const kind = classifyCategory(row.offence_category ?? row.category ?? '');

              const addTo = (map: Map<string, Map<number, number>>) => {
                if (!map.has(nbhd)) map.set(nbhd, new Map());
                const yrMap = map.get(nbhd)!;
                yrMap.set(year, (yrMap.get(year) ?? 0) + count);
              };

              addTo(epsCrimeByNbrYr);
              if (kind === 'violent') addTo(epsViolentByNbrYr);
              if (kind === 'property') addTo(epsPropertyByNbrYr);
            }

            for (const [nbhd, crimeYr] of epsCrimeByNbrYr) {
              const key = `edmonton:${nbhd}`;
              const violentYr  = epsViolentByNbrYr.get(nbhd)  ?? new Map<number, number>();
              const propertyYr = epsPropertyByNbrYr.get(nbhd) ?? new Map<number, number>();
              merged.set(key, {
                crime:    crimeYr.get(maxEpsYear) ?? 0,
                violent:  violentYr.get(maxEpsYear) ?? 0,
                property: propertyYr.get(maxEpsYear) ?? 0,
                disorder: 0,
                year: maxEpsYear,
              });

              const allYears = new Set<number>(crimeYr.keys());
              const sorted = [...allYears].filter(y => y > 0).sort((a, b) => a - b).slice(-6);
              yearly.set(key, sorted.map(yr => ({
                year: yr,
                crime:    crimeYr.get(yr) ?? 0,
                violent:  violentYr.get(yr) ?? 0,
                property: propertyYr.get(yr) ?? 0,
                disorder: 0,
              })));
            }
          }
        } catch (epsErr) {
          console.warn('[CalgaryWatch] Edmonton EPS crime stats fetch failed:', epsErr);
        }

        // An outage returns nothing; keep what's on screen rather than blanking it.
        if (![...merged.keys()].some((k) => !k.includes(':'))) return;
        setStats(merged);
        setYearlyStats(yearly);
        writeStatsCache(merged, yearly);
      } catch (err) {
        console.warn('[CalgaryWatch] Crime stats fetch failed:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchStats();
    const interval = setInterval(fetchStats, 24 * 60 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return { stats, yearlyStats, isLoading };
}

/**
 * Derives city-wide average crime/disorder counts from the full stats Map.
 * Used by AreaIntelligencePanel to show % of city average badges.
 */
export function computeCityAverages(stats: Map<string, CrimeStatEntry>): {
  avgViolent: number;
  avgProperty: number;
  avgDisorder: number;
} {
  if (stats.size === 0) return { avgViolent: 0, avgProperty: 0, avgDisorder: 0 };
  let totalViolent = 0;
  let totalProperty = 0;
  let totalDisorder = 0;
  stats.forEach(e => {
    totalViolent  += e.violent;
    totalProperty += e.property;
    totalDisorder += e.disorder;
  });
  const n = stats.size;
  return {
    avgViolent:  Math.round(totalViolent  / n),
    avgProperty: Math.round(totalProperty / n),
    avgDisorder: Math.round(totalDisorder / n),
  };
}
