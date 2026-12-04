import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import inventory from '../src/content/editorial-inventory.json';

const require = createRequire(import.meta.url);
const { normalizeRecord } = require('../functions/discovery-domain.cjs');
const reviewed = JSON.parse(readFileSync(new URL('../scripts/discovery/reviewed-sources.json', import.meta.url), 'utf8')) as Array<{ source: any; records: Array<{ id: string; input: any }> }>;

describe('CF Market Mall (people search "market mall")', () => {
  const batch = reviewed.find(s => s.source.id === 'cf-market-mall')!;
  it('every holiday listing passes the publishing validator', () => {
    assert.equal(batch.records.length, 7);
    for (const r of batch.records) assert.doesNotThrow(() => normalizeRecord(r.input, batch.source, r.id), r.id);
  });
  it('date-only listings end at the midnight after their last day', () => {
    for (const r of batch.records) {
      assert.equal(r.input.schedulePrecision, 'date', r.id);
      assert.match(r.input.end, /T00:00:00-06:00$/, r.id);
    }
    assert.equal(batch.records.find(r => r.id === 'cf-market-mall-visits-with-santa-2026')!.input.end, '2026-12-24T00:00:00-06:00');
  });
  it('mall-run programs credit CF Market Mall, so they show on its profile', () => {
    const own = batch.records.filter(r => r.input.organizer === 'CF Market Mall');
    assert.equal(own.length, 5);
    const profile = (inventory.entities as any[]).find(e => e.id === 'biz-cf-market-mall');
    assert.equal(profile.title, 'CF Market Mall');
    assert.ok(profile.sources.some((s: any) => new URL(s.url).hostname === 'shops.cadillacfairview.com'));
  });
});

import { namesPlace } from '../src/lib/listingSearch';
describe('a search that names a place lands on that place', () => {
  it('"market mall" names CF Market Mall, not MAKERS Market Mall', () => {
    assert.equal(namesPlace('cf market mall', 'market mall'), true);
    assert.equal(namesPlace('makers market mall', 'market mall'), false);
    assert.equal(namesPlace('the plaza theatre', 'plaza theatre'), true);
  });
});
