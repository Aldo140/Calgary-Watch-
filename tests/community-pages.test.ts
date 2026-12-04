/**
 * One page per community: /check-your-community/:slug.
 *
 * Run with: npm test
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { CrimeStatEntry, CrimeYearEntry } from '../src/hooks/useCrimeStats.js';
import { decodeSnapshot, encodeSnapshot, snapshotRankings } from '../src/lib/communitySnapshot.js';
import { buildRankings } from '../src/lib/communityRank.js';
import { changeWords, communityDescription, communityFacts, communityPath, communityTitle, compareSuggestions, MIN_INDEXED_REPORTS } from '../src/lib/communityPages.js';
import { getSeoConfig, PRERENDER_OUTPUT_ROUTES, PRERENDER_ROUTES } from '../src/lib/seo.js';
import { shareCardFor } from '../src/lib/shareImage.js';
import { discoveryRepository } from '../src/data/discovery.js';
import { communityStaticBody } from '../scripts/seo/rewriteHtml.js';

const stat = (violent: number, property: number, disorder: number, year = 2026): CrimeStatEntry => ({ crime: violent + property, violent, property, disorder, year, dataSource: '311' });
const yr = (year: number, violent: number, property: number, disorder: number): CrimeYearEntry => ({ year, crime: violent + property, violent, property, disorder });

describe('snapshot', () => {
  it('round-trips Calgary counts and drops other cities', () => {
    const stats = new Map([['beltline', stat(10, 20, 70)], ['edmonton:downtown', stat(1, 1, 1)]]);
    const yearly = new Map([['beltline', [yr(2025, 9, 9, 50), yr(2026, 10, 20, 70)]]]);
    const file = encodeSnapshot(stats, yearly, '2026-12-04T00:00:00Z');
    assert.deepEqual(Object.keys(file.communities), ['beltline']);
    assert.equal(file.year, 2026);
    const back = decodeSnapshot(file);
    assert.deepEqual(back.stats.get('beltline'), stats.get('beltline'));
    assert.deepEqual(back.yearly.get('beltline'), yearly.get('beltline'));
  });

  it('ships with real communities', () => {
    assert.ok(snapshotRankings().length > 150);
  });
});

describe('page copy', () => {
  const stats = new Map([['beltline', stat(400, 600, 9000)], ['bowness', stat(50, 50, 2900)], ['erin woods', stat(5, 5, 40)]]);
  const yearly = new Map([['beltline', [yr(2024, 0, 0, 12000), yr(2025, 0, 0, 9000), yr(2026, 0, 0, 10000)]]]);
  const r = buildRankings(stats, yearly, new Map([['beltline', { pop: 25000 }]]));
  const belt = r[0];

  it('titles and describes with the rank and rate', () => {
    assert.equal(communityTitle(belt), 'Beltline, Calgary: 311 Reports, Safety & Trend 2026 | CalgaryWatch');
    assert.match(communityDescription(belt), /^Beltline is #1 of 3 Calgary communities for reports to the City in 2026, 400 per 1,000 residents\./);
    assert.ok(communityDescription(belt).length <= 170);
  });

  it('says the trend in words', () => {
    assert.equal(changeWords(belt), 'Down 25% from 2024 to 2025: 12,000 → 9,000 reports.');
    assert.equal(changeWords(r[1]), null);
  });

  it('lists facts, explaining a missing rate', () => {
    const facts = Object.fromEntries(communityFacts(r[1]));
    assert.match(facts['Per 1,000 residents'], /No 2019 census population/);
    assert.equal(facts['Safety concerns'], '2% (50 reports)');
  });

  it('suggests neighbours in the ranking to compare with, never itself', () => {
    assert.deepEqual(compareSuggestions(r, belt).map((x) => x.key), ['bowness', 'erin woods']);
  });
});

describe('seo', () => {
  const real = snapshotRankings();
  const busy = real.find((x) => x.total >= MIN_INDEXED_REPORTS)!;
  const path = communityPath(busy.slug);

  it('indexes busy communities with their own title, card and breadcrumb', () => {
    const config = getSeoConfig(path);
    assert.equal(config.title, communityTitle(busy));
    assert.equal(config.index, true);
    assert.ok(PRERENDER_ROUTES.includes(path));
    assert.equal(config.image, `https://calgarywatch.ca/og${path}.jpg`);
    assert.equal(shareCardFor(path, discoveryRepository)?.mark, `#${busy.rank}`);
  });

  it('renders quiet communities without indexing them', () => {
    const quiet = real.find((x) => x.total < MIN_INDEXED_REPORTS);
    if (!quiet) return;
    assert.equal(getSeoConfig(communityPath(quiet.slug)).index, false);
    assert.ok(PRERENDER_OUTPUT_ROUTES.includes(communityPath(quiet.slug)));
    assert.ok(!PRERENDER_ROUTES.includes(communityPath(quiet.slug)));
  });

  it('prerenders the facts, the ranking around it and compare links', () => {
    const html = communityStaticBody(path);
    assert.match(html, new RegExp(`<h1>${busy.name.replace(/[&]/g, '&amp;')}</h1>`));
    assert.match(html, /Around .* in the ranking/);
    assert.match(html, new RegExp(`href="${path}\\?vs=`));
    assert.match(html, /not police crime statistics/);
    assert.equal(communityStaticBody('/check-your-community/nowhere'), '');
  });
});
