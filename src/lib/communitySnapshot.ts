import type { CrimeStatEntry, CrimeYearEntry } from '../hooks/useCrimeStats';
import snapshot from '../generated/community-ranks.json';
import { buildRankings, type CommunityRank } from './communityRank';

/**
 * The City's 311 counts by community as of the last deploy
 * (scripts/data/community-ranks.ts). It gives every community its own
 * prerendered page and link-preview card, and paints the page instantly
 * before the live numbers arrive.
 */

/** [safety, property, other] for a year. */
type Counts = [number, number, number];
export interface CommunitySnapshotFile {
  updatedAt: string | null;
  year: number;
  /** key → { now: latest-year counts, years: [year, ...counts][] ascending } */
  communities: Record<string, { now: Counts; years: [number, ...Counts][] }>;
}

const FILE = snapshot as unknown as CommunitySnapshotFile;
export const SNAPSHOT_UPDATED = FILE.updatedAt;

const entry = ([violent, property, disorder]: Counts, year: number): CrimeStatEntry => ({
  crime: violent + property, violent, property, disorder, year, dataSource: '311',
});

export function decodeSnapshot(file: CommunitySnapshotFile): { stats: Map<string, CrimeStatEntry>; yearly: Map<string, CrimeYearEntry[]> } {
  const stats = new Map<string, CrimeStatEntry>();
  const yearly = new Map<string, CrimeYearEntry[]>();
  for (const [key, c] of Object.entries(file.communities)) {
    stats.set(key, entry(c.now, file.year));
    yearly.set(key, c.years.map(([year, ...counts]) => {
      const { crime, violent, property, disorder } = entry(counts as Counts, year);
      return { year, crime, violent, property, disorder };
    }));
  }
  return { stats, yearly };
}

export function encodeSnapshot(stats: Map<string, CrimeStatEntry>, yearly: Map<string, CrimeYearEntry[]>, updatedAt: string): CommunitySnapshotFile {
  const keys = [...stats.keys()].filter((k) => !k.includes(':')).sort();
  return {
    updatedAt,
    year: Math.max(0, ...keys.map((k) => stats.get(k)!.year)),
    communities: Object.fromEntries(keys.map((k) => {
      const s = stats.get(k)!;
      return [k, { now: [s.violent, s.property, s.disorder], years: (yearly.get(k) ?? []).map((y) => [y.year, y.violent, y.property, y.disorder]) }];
    })),
  };
}

let decoded: ReturnType<typeof decodeSnapshot> | undefined;
export function snapshotStats() {
  return (decoded ??= decodeSnapshot(FILE));
}

let ranked: CommunityRank[] | undefined;
/** Rankings as of the snapshot, for prerendered pages and cards. */
export function snapshotRankings(): CommunityRank[] {
  const { stats, yearly } = snapshotStats();
  return (ranked ??= buildRankings(stats, yearly));
}
