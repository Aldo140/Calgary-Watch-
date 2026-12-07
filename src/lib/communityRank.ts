import type { CrimeStatEntry, CrimeYearEntry } from '../hooks/useCrimeStats';
import census from '../generated/community-population.json';

/**
 * Rankings behind /check-your-community.
 *
 * Same distribution the map's choropleth and community panel use (311 totals
 * for the latest year, Calgary only), so a rank quoted here matches the rank
 * the map shows for the same community.
 */

export interface CommunityRank {
  key: string;
  slug: string;
  name: string;
  /** All 311 requests in the latest (usually partial) year. */
  total: number;
  /** Public-safety-shaped requests. */
  safety: number;
  /** Property-damage-shaped requests. */
  property: number;
  /** Everything else people called 311 about. */
  other: number;
  /** 1 = most reports. */
  rank: number;
  count: number;
  band: RankBand;
  year: number;
  /** Last full year vs the one before it, or null when there's too little to compare. */
  change: { pct: number; from: number; to: number; fromYear: number; toYear: number } | null;
  /** Reports per 1,000 residents and the rank on that measure, or null with the reason in `perKMissing`. */
  perK: { rate: number; rank: number; count: number; pop: number } | null;
  perKMissing: PerKMissing | null;
}

/**
 * Why a community has no per-resident figure. The 2019 civic census is the
 * newest population count the City publishes, so communities built or still
 * filling in since then would show rates that are far too high.
 */
export type PerKMissing = 'not-counted' | 'growing' | 'small';

export const PER_K_MISSING_LABEL: Record<PerKMissing, string> = {
  'not-counted': 'No 2019 census population (mostly industrial, parkland or built since 2019)',
  growing: 'Still growing since the 2019 census, so a per-resident figure would overstate it',
  small: 'Fewer than 1,000 residents in 2019, too few for a fair per-resident figure',
};

export interface CensusPopulation { pop: number; growing?: boolean }

/** 2019 civic census, keyed like the 311 data (lowercase community name). */
export const CENSUS_POPULATION: Map<string, CensusPopulation> = new Map(Object.entries((census as { communities: Record<string, CensusPopulation> }).communities));
export const CENSUS_YEAR = (census as { year: number }).year;

/** Below this many residents a per-1,000 rate swings on a handful of reports. */
export const MIN_PER_K_POPULATION = 1000;

export type RankBand = 'Hot' | 'High' | 'Elevated' | 'Calm';

/** What readers see for each band: a plain position, not a judgement. */
export const BAND_LABEL: Record<RankBand, string> = {
  Hot: 'Top 10%',
  High: 'Top 25%',
  Elevated: 'Top half',
  Calm: 'Bottom half',
};

/** Below this, a year-over-year percentage is mostly noise. */
export const MIN_CHANGE_BASE = 100;

export function bandFor(rank: number, count: number): RankBand {
  const pct = rank / Math.max(count, 1);
  return pct <= 0.1 ? 'Hot' : pct <= 0.25 ? 'High' : pct <= 0.5 ? 'Elevated' : 'Calm';
}

export function toSlug(key: string): string {
  return key.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function displayName(key: string): string {
  return key
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bMc(\w)/g, (_, c: string) => `Mc${c.toUpperCase()}`);
}

function yearChange(years: CrimeYearEntry[] | undefined, latestYear: number): CommunityRank['change'] {
  // The latest year is still in progress, so compare the two most recent full years.
  const full = (years ?? []).filter((y) => y.year < latestYear).sort((a, b) => a.year - b.year);
  if (full.length < 2) return null;
  const prev = full[full.length - 2];
  const last = full[full.length - 1];
  const from = prev.crime + prev.disorder;
  const to = last.crime + last.disorder;
  if (from < MIN_CHANGE_BASE) return null;
  return { pct: Math.round(((to - from) / from) * 100), from, to, fromYear: prev.year, toYear: last.year };
}

/** Whole numbers once a rate reaches 10; one decimal below that. */
export function perThousand(total: number, pop: number): number {
  const rate = (total / pop) * 1000;
  return rate >= 10 ? Math.round(rate) : Math.round(rate * 10) / 10;
}

function perKMissing(p: CensusPopulation | undefined): PerKMissing | null {
  if (!p) return 'not-counted';
  if (p.growing) return 'growing';
  if (p.pop < MIN_PER_K_POPULATION) return 'small';
  return null;
}

export function buildRankings(
  stats: Map<string, CrimeStatEntry>,
  yearly: Map<string, CrimeYearEntry[]>,
  population: Map<string, CensusPopulation> = CENSUS_POPULATION,
): CommunityRank[] {
  // Namespaced keys (edmonton:…) belong to other cities.
  const rows = [...stats.entries()]
    .filter(([key, e]) => !key.includes(':') && e.crime + e.disorder > 0)
    .map(([key, e]) => ({ key, e, total: e.crime + e.disorder }))
    .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));

  // Per-resident ranking, over the communities with a fair population figure.
  const rated = rows
    .filter((row) => !perKMissing(population.get(row.key)))
    .map((row) => ({ key: row.key, pop: population.get(row.key)!.pop, rate: perThousand(row.total, population.get(row.key)!.pop) }))
    .sort((a, b) => b.rate - a.rate || a.key.localeCompare(b.key));
  const perK = new Map<string, NonNullable<CommunityRank['perK']>>();
  let perRank = 0;
  rated.forEach((x, i) => {
    if (i === 0 || x.rate !== rated[i - 1].rate) perRank = i + 1;
    perK.set(x.key, { rate: x.rate, rank: perRank, count: rated.length, pop: x.pop });
  });

  const count = rows.length;
  let rank = 0;
  return rows.map((row, i) => {
    // Ties share the better rank, as on the map.
    if (i === 0 || row.total !== rows[i - 1].total) rank = i + 1;
    return {
      key: row.key,
      slug: toSlug(row.key),
      name: displayName(row.key),
      total: row.total,
      safety: row.e.violent,
      property: row.e.property,
      other: row.e.disorder,
      rank,
      count,
      band: bandFor(rank, count),
      year: row.e.year,
      change: yearChange(yearly.get(row.key), row.e.year),
      perK: perK.get(row.key) ?? null,
      perKMissing: perK.has(row.key) ? null : perKMissing(population.get(row.key)),
    };
  });
}

/** Highest reports per 1,000 residents first. */
export function perResidentBoard(rankings: CommunityRank[], limit = 10): CommunityRank[] {
  return rankings.filter((r) => r.perK).sort((a, b) => a.perK!.rank - b.perK!.rank || a.key.localeCompare(b.key)).slice(0, limit);
}

/**
 * `a` as a multiple of `b`, for "had 2.4× as many reports as": "2.4×", "half",
 * "60%", or null when the two are within 10% of each other.
 */
export function multiple(a: number, b: number): string | null {
  if (a <= 0 || b <= 0) return null;
  const x = a / b;
  if (x >= 0.9 && x <= 1.1) return null;
  if (x > 1) return `${x >= 10 ? Math.round(x) : x.toFixed(1)}×`;
  if (x >= 0.45 && x <= 0.55) return 'half';
  return `${Math.round(x * 100)}%`;
}

export function compareLine(a: CommunityRank, b: CommunityRank, perResident = false): string {
  const [x, y] = perResident && a.perK && b.perK ? [a.perK.rate, b.perK.rate] : [a.total, b.total];
  const m = multiple(x, y);
  const what = perResident ? 'reports per resident' : 'reports to the City';
  return m ? `${a.name} had ${m} as many ${what} as ${b.name}` : `${a.name} and ${b.name} had about the same number of ${what}`;
}

export function compareText(a: CommunityRank, b: CommunityRank): string {
  const per = a.perK && b.perK ? ` ${compareLine(a, b, true)}.` : '';
  return `${compareLine(a, b)} this year.${per} How does yours compare?`;
}

export function findBySlug(rankings: CommunityRank[], slug: string | null | undefined): CommunityRank | undefined {
  if (!slug) return undefined;
  const s = toSlug(slug);
  return rankings.find((r) => r.slug === s);
}

/** Prefix matches first, then anywhere in the name. */
export function searchCommunities(rankings: CommunityRank[], query: string, limit = 6): CommunityRank[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  const starts = rankings.filter((r) => r.key.startsWith(q) || r.key.split(' ').some((w) => w.startsWith(q)));
  const rest = rankings.filter((r) => !starts.includes(r) && r.key.includes(q));
  return [...starts, ...rest].slice(0, limit);
}

/** The communities directly above and below, for the "just ahead of / just behind" line. */
export function neighbours(rankings: CommunityRank[], key: string): { above?: CommunityRank; below?: CommunityRank } {
  const i = rankings.findIndex((r) => r.key === key);
  if (i === -1) return {};
  return { above: rankings[i - 1], below: rankings[i + 1] };
}

export interface Teasers {
  top?: CommunityRank;
  biggestDrop?: CommunityRank;
  biggestJump?: CommunityRank;
}

/**
 * Whether a community's change belongs on a "rises" or "improved" list. New
 * communities still filling in report more each year because more people
 * live there, and industrial land, parks and the airport have few or no
 * residents; neither says anything about how a neighbourhood is doing. So
 * only communities with a per-resident rate count.
 */
export function trendComparable(r: CommunityRank): boolean {
  return !!r.change && !!r.perK;
}

export function teasers(rankings: CommunityRank[]): Teasers {
  const changed = rankings.filter(trendComparable);
  const byChange = [...changed].sort((a, b) => a.change!.pct - b.change!.pct);
  const drop = byChange[0];
  const jump = byChange[byChange.length - 1];
  return {
    top: rankings[0],
    biggestDrop: drop && drop.change!.pct < 0 ? drop : undefined,
    biggestJump: jump && jump.change!.pct > 0 ? jump : undefined,
  };
}

export function movers(rankings: CommunityRank[], direction: 'down' | 'up', limit = 5): CommunityRank[] {
  return rankings
    .filter((r) => trendComparable(r) && (direction === 'down' ? r.change!.pct < 0 : r.change!.pct > 0))
    .sort((a, b) => (direction === 'down' ? a.change!.pct - b.change!.pct : b.change!.pct - a.change!.pct))
    .slice(0, limit);
}

/** How far off a guess was, in words. A lower rank number means more reports. */
export function guessVerdict(guess: number, actual: number): string {
  const off = Math.abs(guess - actual);
  if (off === 0) return 'Exactly right.';
  const spots = `${off} spot${off === 1 ? '' : 's'}`;
  if (off <= 5) return `So close: ${spots} off.`;
  return guess > actual
    ? `${spots} off. More reports than you guessed.`
    : `${spots} off. Fewer reports than you guessed.`;
}

export function shareText(r: CommunityRank): string {
  return `${r.name} is #${r.rank} of ${r.count} Calgary communities for reports to the City this year. Know your community: where does yours land?`;
}

/** Up to `span` communities either side, for the rank ladder. */
export function ladder(rankings: CommunityRank[], key: string, span = 2): CommunityRank[] {
  const i = rankings.findIndex((r) => r.key === key);
  if (i === -1) return [];
  const start = Math.max(0, Math.min(i - span, rankings.length - (span * 2 + 1)));
  return rankings.slice(start, start + span * 2 + 1);
}

/** Bar height from 0 to 1. Square root so quiet communities still show up next to downtown. */
export function barHeight(total: number, max: number): number {
  return max > 0 ? Math.sqrt(total / max) : 0;
}

/** The rank a community would have with `total` reports, against everyone else. */
export function rankForTotal(rankings: CommunityRank[], total: number, excludeKey?: string): number {
  return rankings.filter((r) => r.key !== excludeKey && r.total > total).length + 1;
}

/**
 * Average minutes between 311 requests so far this year, for "one every
 * 1h 44m" lines. `now` is passed in so the result is testable.
 */
export function minutesBetweenReports(total: number, year: number, now: Date): number | null {
  if (total <= 0) return null;
  const start = new Date(year, 0, 1).getTime();
  const end = Math.min(now.getTime(), new Date(year + 1, 0, 1).getTime());
  const minutes = (end - start) / 60000;
  return minutes > 0 ? minutes / total : null;
}

export function formatInterval(minutes: number): string {
  if (minutes < 1) return `${Math.max(1, Math.round(minutes * 60))} seconds`;
  if (minutes < 60) return `${Math.round(minutes)} minute${Math.round(minutes) === 1 ? '' : 's'}`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes - h * 60);
  if (h >= 24) {
    const d = Math.round(h / 24);
    return `${d} day${d === 1 ? '' : 's'}`;
  }
  return m ? `${h}h ${m}m` : `${h} hour${h === 1 ? '' : 's'}`;
}

/**
 * Next community for Higher or Lower: never the current one, never a tie
 * (a tie has no right answer), and not one seen recently.
 */
export function pickChallenger(rankings: CommunityRank[], current: CommunityRank, seen: Set<string>, rand: () => number = Math.random): CommunityRank | undefined {
  const pool = rankings.filter((r) => r.key !== current.key && r.total !== current.total && !seen.has(r.key));
  const from = pool.length ? pool : rankings.filter((r) => r.key !== current.key && r.total !== current.total);
  return from[Math.floor(rand() * from.length)];
}
