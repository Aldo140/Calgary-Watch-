/**
 * Rankings behind /check-your-community.
 *
 * Run with: npm test
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { CrimeStatEntry, CrimeYearEntry } from '../src/hooks/useCrimeStats.js';
import {
  bandFor,
  buildRankings,
  compareLine,
  multiple,
  perResidentBoard,
  perThousand,
  displayName,
  findBySlug,
  formatInterval,
  minutesBetweenReports,
  pickChallenger,
  rankForTotal,
  guessVerdict,
  ladder,
  movers,
  neighbours,
  searchCommunities,
  teasers,
} from '../src/lib/communityRank.js';
import { BAND_DUOTONE, ringToPath, simplifyRing } from '../src/lib/coverArt.js';

const entry = (crime: number, disorder: number, year = 2026): CrimeStatEntry => ({
  crime, violent: Math.floor(crime / 2), property: crime - Math.floor(crime / 2), disorder, year, dataSource: '311',
});
const yr = (year: number, total: number): CrimeYearEntry => ({ year, crime: 0, violent: 0, property: 0, disorder: total });

const stats = new Map<string, CrimeStatEntry>([
  ['beltline', entry(400, 600)],
  ['bowness', entry(100, 200)],
  ['mckenzie towne', entry(50, 250)],
  ['erin woods', entry(20, 30)],
  ['edmonton:downtown', entry(9000, 9000)],
  ['empty', entry(0, 0)],
]);
const yearly = new Map<string, CrimeYearEntry[]>([
  ['beltline', [yr(2024, 1000), yr(2025, 1300), yr(2026, 1000)]],
  ['bowness', [yr(2024, 400), yr(2025, 300), yr(2026, 300)]],
  ['erin woods', [yr(2024, 40), yr(2025, 80), yr(2026, 50)]],
]);

describe('buildRankings', () => {
  const r = buildRankings(stats, yearly);

  it('ranks Calgary communities by total and leaves out other cities and empty rows', () => {
    assert.deepEqual(r.map((x) => x.key), ['beltline', 'bowness', 'mckenzie towne', 'erin woods']);
    assert.equal(r[0].rank, 1);
    assert.equal(r[0].count, 4);
  });

  it('gives tied communities the same rank', () => {
    assert.equal(r[1].total, r[2].total);
    assert.equal(r[1].rank, 2);
    assert.equal(r[2].rank, 2);
    assert.equal(r[3].rank, 4);
  });

  it('compares the last two full years, not the year in progress', () => {
    assert.deepEqual(r[0].change, { pct: 30, from: 1000, to: 1300, fromYear: 2024, toYear: 2025 });
    assert.equal(r[1].change?.pct, -25);
  });

  it('skips trends with too small a base or no history', () => {
    assert.equal(r.find((x) => x.key === 'erin woods')?.change, null);
    assert.equal(r.find((x) => x.key === 'mckenzie towne')?.change, null);
  });
});

describe('helpers', () => {
  const r = buildRankings(stats, yearly);

  it('formats names, including Mc prefixes', () => {
    assert.equal(displayName('mckenzie towne'), 'McKenzie Towne');
    assert.equal(displayName('ERIN WOODS'), 'Erin Woods');
  });

  it('finds a community from its link slug', () => {
    assert.equal(findBySlug(r, 'erin-woods')?.key, 'erin woods');
    assert.equal(findBySlug(r, 'Erin Woods')?.key, 'erin woods');
    assert.equal(findBySlug(r, 'nowhere'), undefined);
  });

  it('puts prefix matches first, including later words', () => {
    assert.deepEqual(searchCommunities(r, 'w').map((x) => x.key), ['erin woods', 'bowness', 'mckenzie towne']);
    assert.deepEqual(searchCommunities(r, '  '), []);
  });

  it('returns the communities either side', () => {
    const n = neighbours(r, 'bowness');
    assert.equal(n.above?.key, 'beltline');
    assert.equal(n.below?.key, 'mckenzie towne');
    assert.deepEqual(neighbours(r, 'nowhere'), {});
  });

  it('picks the top, biggest drop and biggest jump', () => {
    const t = teasers(r);
    assert.equal(t.top?.key, 'beltline');
    assert.equal(t.biggestDrop?.key, 'bowness');
    assert.equal(t.biggestJump?.key, 'beltline');
    assert.deepEqual(movers(r, 'down').map((x) => x.key), ['bowness']);
  });

  it('bands by position in the list', () => {
    assert.equal(bandFor(1, 300), 'Hot');
    assert.equal(bandFor(60, 300), 'High');
    assert.equal(bandFor(140, 300), 'Elevated');
    assert.equal(bandFor(280, 300), 'Calm');
  });

  it('says which way a guess was off', () => {
    assert.equal(guessVerdict(41, 41), 'Exactly right.');
    assert.equal(guessVerdict(44, 41), 'So close: 3 spots off.');
    assert.equal(guessVerdict(200, 41), '159 spots off. More reports than you guessed.');
    assert.equal(guessVerdict(10, 41), '31 spots off. Fewer reports than you guessed.');
  });
});

describe('ladder', () => {
  const r = buildRankings(stats, yearly);

  it('centres on the community when there is room', () => {
    assert.deepEqual(ladder(r, 'bowness', 1).map((x) => x.key), ['beltline', 'bowness', 'mckenzie towne']);
  });

  it('slides instead of shrinking at either end', () => {
    assert.deepEqual(ladder(r, 'beltline', 1).map((x) => x.key), ['beltline', 'bowness', 'mckenzie towne']);
    assert.deepEqual(ladder(r, 'erin woods', 1).map((x) => x.key), ['bowness', 'mckenzie towne', 'erin woods']);
  });
});

describe('game and story helpers', () => {
  const r = buildRankings(stats, yearly);

  it('ranks a guessed total against everyone else', () => {
    assert.equal(rankForTotal(r, 5000, 'bowness'), 1);
    assert.equal(rankForTotal(r, 400, 'bowness'), 2);
    assert.equal(rankForTotal(r, 1, 'bowness'), 4);
  });

  it('turns a yearly total into a cadence', () => {
    const minutes = minutesBetweenReports(24, 2026, new Date(2026, 0, 2));
    assert.equal(minutes, 60);
    assert.equal(minutesBetweenReports(0, 2026, new Date(2026, 5, 1)), null);
    assert.equal(formatInterval(0.5), '30 seconds');
    assert.equal(formatInterval(45), '45 minutes');
    assert.equal(formatInterval(104), '1h 44m');
    assert.equal(formatInterval(60 * 50), '2 days');
  });

  it('never deals a tie or the same community', () => {
    const bowness = r.find((x) => x.key === 'bowness')!;
    for (let i = 0; i < 20; i++) {
      const next = pickChallenger(r, bowness, new Set(), () => i / 20)!;
      assert.notEqual(next.key, 'bowness');
      assert.notEqual(next.total, bowness.total);
    }
  });
});

describe('coverArt', () => {
  it('drops the closing vertex and thins long rings', () => {
    const ring: [number, number][] = Array.from({ length: 101 }, (_, i) => [i, i] as [number, number]);
    ring.push([0, 0]);
    assert.equal(simplifyRing(ring, 10).length, 10);
    assert.deepEqual(simplifyRing([[0, 0], [1, 0], [1, 1], [0, 0]]), [[0, 0], [1, 0], [1, 1]]);
  });

  it('fits a boundary inside the cover with north up', () => {
    // A tall triangle: the northern tip should be near the top of the box.
    const path = ringToPath([[-114.07, 51.0], [-114.05, 51.0], [-114.06, 51.04]], 100, 10);
    const nums = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
    for (const n of nums) assert.ok(n >= 9.9 && n <= 90.1, `${n} outside the padded box`);
    const ys = [nums[1], nums[3], nums[5]];
    assert.equal(Math.min(...ys), ys[2]);
    assert.ok(path.startsWith('M') && path.endsWith('Z'));
    assert.equal(ringToPath([[0, 0], [1, 1]]), '');
  });

  it('has a duotone for every band', () => {
    for (const band of ['Hot', 'High', 'Elevated', 'Calm'] as const) assert.match(BAND_DUOTONE[band].from, /^#[0-9a-f]{6}$/);
  });
});

describe('rankNudge', () => {
  it('shows only to signed-in readers who have not opened the game, away from its own pages', async () => {
    const { shouldShowRankNudge, opensGame } = await import('../src/lib/rankNudge.js');
    assert.equal(shouldShowRankNudge({ signedIn: true, pathname: '/events', done: false }), true);
    assert.equal(shouldShowRankNudge({ signedIn: false, pathname: '/events', done: false }), false);
    assert.equal(shouldShowRankNudge({ signedIn: true, pathname: '/events', done: true }), false);
    assert.equal(shouldShowRankNudge({ signedIn: true, pathname: '/neighbourhoods', done: false }), false);
    assert.equal(shouldShowRankNudge({ signedIn: true, pathname: '/neighbourhoods/inglewood', done: false }), false);
    assert.equal(shouldShowRankNudge({ signedIn: true, pathname: '/check-your-community', done: false }), false);
    assert.equal(shouldShowRankNudge({ signedIn: true, pathname: '/neighbourhoods-guide', done: false }), true);
    assert.equal(opensGame('/check-your-community'), true);
    assert.equal(opensGame('/events'), false);
  });
});

describe('per 1,000 residents', () => {
  // beltline 1000 reports / 25,000 people = 40; bowness 300 / 10,000 = 30;
  // mckenzie towne is still growing; erin woods is too small; nothing for the rest.
  const population = new Map([
    ['beltline', { pop: 25000 }],
    ['bowness', { pop: 10000 }],
    ['mckenzie towne', { pop: 14000, growing: true }],
    ['erin woods', { pop: 800 }],
  ]);
  const r = buildRankings(stats, yearly, population);
  const by = (k: string) => r.find((x) => x.key === k)!;

  it('rates and ranks only communities with a fair population figure', () => {
    assert.deepEqual(by('beltline').perK, { rate: 40, rank: 1, count: 2, pop: 25000 });
    assert.deepEqual(by('bowness').perK, { rate: 30, rank: 2, count: 2, pop: 10000 });
  });

  it('says why a community has no rate', () => {
    assert.equal(by('mckenzie towne').perK, null);
    assert.equal(by('mckenzie towne').perKMissing, 'growing');
    assert.equal(by('erin woods').perKMissing, 'small');
    assert.equal(buildRankings(stats, yearly, new Map())[0].perKMissing, 'not-counted');
    assert.equal(by('beltline').perKMissing, null);
  });

  it('leaves growing and unpopulated communities off the rises and improved lists', () => {
    const withTrend = buildRankings(stats, new Map([
      ['beltline', [yr(2024, 1000), yr(2025, 1300), yr(2026, 1)]],
      ['bowness', [yr(2024, 400), yr(2025, 300), yr(2026, 1)]],
      ['mckenzie towne', [yr(2024, 200), yr(2025, 600), yr(2026, 1)]],
    ]), population);
    assert.deepEqual(movers(withTrend, 'up').map((x) => x.key), ['beltline']);
    assert.deepEqual(movers(withTrend, 'down').map((x) => x.key), ['bowness']);
    assert.equal(teasers(withTrend).biggestJump?.key, 'beltline');
    assert.deepEqual(movers(buildRankings(stats, yearly, new Map()), 'up'), []);
  });

  it('rounds rates to whole numbers from 10 up', () => {
    assert.equal(perThousand(9429, 25129), 375);
    assert.equal(perThousand(37, 10000), 3.7);
  });

  it('boards by rate, highest first', () => {
    assert.deepEqual(perResidentBoard(r).map((x) => x.key), ['beltline', 'bowness']);
  });

  it('puts comparisons in words', () => {
    assert.equal(multiple(1000, 300), '3.3×');
    assert.equal(multiple(300, 600), 'half');
    assert.equal(multiple(300, 1000), '30%');
    assert.equal(multiple(105, 100), null);
    assert.equal(compareLine(by('beltline'), by('bowness')), 'Beltline had 3.3× as many reports to the City as Bowness');
    assert.equal(compareLine(by('beltline'), by('bowness'), true), 'Beltline had 1.3× as many reports per resident as Bowness');
    assert.equal(compareLine(by('bowness'), by('mckenzie towne')), 'Bowness and McKenzie Towne had about the same number of reports to the City');
  });
});
