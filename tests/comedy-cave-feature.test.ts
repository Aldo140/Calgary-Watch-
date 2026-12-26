import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import inventory from '../src/content/editorial-inventory.json';
import { COMEDY_CAVE } from '../src/content/features';
import { featureForEntity, featurePromoActive, upcomingShows } from '../src/lib/features';
import { ownsSearch } from '../src/lib/featured';

const require = createRequire(import.meta.url);
const { normalizeRecord } = require('../functions/discovery-domain.cjs');
const reviewed = JSON.parse(readFileSync(new URL('../scripts/discovery/reviewed-sources.json', import.meta.url), 'utf8')) as Array<{ source: any; records: Array<{ id: string; input: any }> }>;
const cave = (inventory.entities as any[]).find(e => e.id === 'biz-comedy-cave');

describe('Comedy Cave holiday push (paid, Dec 7 to Jan 1)', () => {
  it('holiday shows pass the publishing validator and credit the Cave', () => {
    const batch = reviewed.find(s => s.source.id === 'comedy-cave')!;
    assert.equal(batch.records.length, 5);
    for (const r of batch.records) {
      assert.doesNotThrow(() => normalizeRecord(r.input, batch.source, r.id), r.id);
      assert.equal(r.input.organizer, cave.title, r.id);
    }
  });
  it('owns comedy searches only until New Year’s Day ends', () => {
    assert.equal(cave.featuredPlan, 'paid');
    const dec = Date.parse('2026-12-20T12:00:00-06:00');
    assert.ok(ownsSearch(cave, 'comedy clubs calgary', dec));
    assert.ok(ownsSearch(cave, 'stand up comedy', dec));
    assert.ok(!ownsSearch(cave, 'pizza', dec));
    assert.ok(!ownsSearch(cave, 'comedy', Date.parse('2027-01-02T00:00:01-06:00')));
  });
  it('cards run only in the promo window and the page always discloses the payment', () => {
    assert.ok(!featurePromoActive(COMEDY_CAVE, new Date('2026-12-06T23:00:00-06:00')));
    assert.ok(featurePromoActive(COMEDY_CAVE, new Date('2026-12-31T23:00:00-06:00')));
    assert.ok(!featurePromoActive(COMEDY_CAVE, new Date('2027-01-02T00:00:01-06:00')));
    assert.equal(featureForEntity({ id: 'x', sourceId: 'comedy-cave' }, new Date('2026-12-10T12:00:00-06:00')), COMEDY_CAVE);
    assert.match(COMEDY_CAVE.disclosure, /paid/);
    assert.equal(COMEDY_CAVE.label, 'Featured partner');
  });
  it('finished weeks drop off the lineup', () => {
    assert.deepEqual(upcomingShows(COMEDY_CAVE, new Date('2026-12-15T12:00:00-06:00')).map(s => s.act), ['Nick Viagas', 'Local Showcase']);
  });
});

describe('Comedy Cave lead form', () => {
  it('only the group booking offer opens the form; tickets and gifts stay direct', () => {
    assert.equal(COMEDY_CAVE.leads?.to, 'thecomedycave@gmail.com');
    assert.deepEqual(COMEDY_CAVE.offers.filter(o => o.lead).map(o => o.title), ['Group nights & parties']);
  });
});
