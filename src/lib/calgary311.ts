import type { CrimeStatEntry, CrimeYearEntry } from '../hooks/useCrimeStats';

// ── Calgary community concern index (311) ────────────────────────────────────
// The CPS "Community Crime Statistics" dataset was pulled from Calgary Open
// Data (returns 403 as of mid-2026). The community layer now derives from
// aggregated 311 service requests instead:
//   safety   → public-safety-shaped requests (bucketed as `violent`)
//   property → property-damage-shaped requests (bucketed as `property`)
//   crime    = safety + property   ("community concerns")
//   disorder = all other 311 activity in the community
// Buckets are aggregated server-side (three small grouped queries, ~900 rows
// each) — grouping by raw service_name explodes past Socrata's row caps.
// Shared by the map's hook and the build-time snapshot behind the
// /check-your-community/:slug pages, so both count the same way.
const SAFETY_TERMS = ['DISTURBANCE', 'BEHAVIOUR', 'INDECENT', 'NEEDLE', 'DRUG', 'ENCAMPMENT', 'WEAPON', 'NOISE', 'PARTY', 'INTOXICAT', 'THREAT'];
const PROPERTY_TERMS = ['GRAFFITI', 'VANDAL', 'THEFT', 'STOLEN', 'BREAK AND ENTER', 'ABANDONED VEHICLE', 'DERELICT'];

function build311AggUrl(since: string, terms?: string[]): string {
  const likeClause = terms
    ? ' AND (' + terms.map((t) => `upper(service_name) like '%${t}%'`).join(' OR ') + ')'
    : '';
  return (
    'https://data.calgary.ca/resource/iahh-g8bj.json' +
    '?$select=' + encodeURIComponent('comm_name,date_extract_y(requested_date) as yr,count(*) as cnt') +
    '&$group=' + encodeURIComponent('comm_name,yr') +
    '&$where=' + encodeURIComponent(`requested_date>'${since}'${likeClause}`) +
    '&$limit=5000'
  );
}

type AggMap = Map<string, Map<number, number>>;

async function fetch311Agg(url: string, fetchImpl: typeof fetch): Promise<{ map: AggMap; maxYear: number }> {
  const map: AggMap = new Map();
  let maxYear = 0;
  const res = await fetchImpl(url);
  if (!res.ok) return { map, maxYear };
  const rows: any[] = await res.json();
  for (const row of rows) {
    const community = (row.comm_name ?? '').toLowerCase().trim();
    const year = parseInt(row.yr ?? '0', 10);
    const count = parseInt(row.cnt ?? '0', 10);
    if (!community || !year || !count || /^\d/.test(community)) continue;
    if (year > maxYear) maxYear = year;
    if (!map.has(community)) map.set(community, new Map());
    const yrMap = map.get(community)!;
    yrMap.set(year, (yrMap.get(year) ?? 0) + count);
  }
  return { map, maxYear };
}

/**
 * Latest-year totals and a per-year breakdown (ascending, up to six years) for
 * every Calgary community, from 311 requests since January 1 two years back.
 */
export async function fetchCalgary311(now = new Date(), fetchImpl: typeof fetch = fetch): Promise<{
  stats: Map<string, CrimeStatEntry>;
  yearly: Map<string, CrimeYearEntry[]>;
}> {
  // From January 1 two years back: two full years for the trend plus this one.
  // (A rolling 30-month window cut the oldest year in half, so every
  // community read as up ~65% year over year.)
  const since = `${now.getFullYear() - 2}-01-01T00:00:00`;

  const [allAgg, safetyAgg, propertyAgg] = await Promise.all([
    fetch311Agg(build311AggUrl(since), fetchImpl),
    fetch311Agg(build311AggUrl(since, SAFETY_TERMS), fetchImpl),
    fetch311Agg(build311AggUrl(since, PROPERTY_TERMS), fetchImpl),
  ]);

  const maxYear = Math.max(allAgg.maxYear, safetyAgg.maxYear, propertyAgg.maxYear);
  const at = (m: AggMap, community: string, year: number) => m.get(community)?.get(year) ?? 0;

  const stats = new Map<string, CrimeStatEntry>();
  const yearly = new Map<string, CrimeYearEntry[]>();
  for (const community of allAgg.map.keys()) {
    const violent = at(safetyAgg.map, community, maxYear);
    const property = at(propertyAgg.map, community, maxYear);
    const total = at(allAgg.map, community, maxYear);
    stats.set(community, {
      crime: violent + property,
      violent,
      property,
      disorder: Math.max(0, total - violent - property),
      year: maxYear,
      dataSource: '311',
    });

    const years = [...(allAgg.map.get(community)?.keys() ?? [])]
      .filter((y) => y > 0)
      .sort((a, b) => a - b)
      .slice(-6);
    yearly.set(community, years.map((year) => {
      const v = at(safetyAgg.map, community, year);
      const p = at(propertyAgg.map, community, year);
      const t = at(allAgg.map, community, year);
      return { year, crime: v + p, violent: v, property: p, disorder: Math.max(0, t - v - p) };
    }));
  }
  return { stats, yearly };
}
