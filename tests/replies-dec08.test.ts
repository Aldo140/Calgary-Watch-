import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const root = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);
const domain = require('../functions/discovery-domain.cjs');
const editorial = JSON.parse(readFileSync(new URL('src/content/editorial-inventory.json', root), 'utf8')) as { entities: any[] };
const reviewed = JSON.parse(readFileSync(new URL('scripts/discovery/reviewed-sources.json', root), 'utf8')) as Array<{ source: any; records: Array<{ id: string; input: any }> }>;

describe('December 8 replies', () => {
  it('Italiano Please! links the catering menu Barbara sent', () => {
    const e = editorial.entities.find(x => x.id === 'biz-italiano-please')!;
    assert.equal(e.socials.menu, 'https://italianoplease.com/food-menu');
  });

  it('Return of the King in Concert lists all three Jubilee shows', () => {
    const src = reviewed.find(s => s.source.id === 'filmharmonique')!;
    const starts = src.records.map(r => domain.normalizeRecord(r.input, src.source, r.id, new Date().toISOString()).entity.start);
    assert.deepEqual(starts, ['2027-09-10T19:30:00-06:00', '2027-09-11T13:00:00-06:00', '2027-09-11T19:00:00-06:00']);
    assert.ok(existsSync(new URL('public/images/events/lotr-return-of-the-king-in-concert-2027.webp', root)));
  });
});

describe('Sled Island (free listing yes, Dec 8)', () => {
  it('lists the 2027 festival, Rock Lotto and all five Bob-Sled shows', () => {
    const src = reviewed.find(s => s.source.id === 'sled-island')!;
    const out = src.records.map(r => domain.normalizeRecord(r.input, src.source, r.id, new Date().toISOString()).entity);
    assert.equal(out.length, 7);
    assert.equal(out[0].start, '2027-06-16T00:00:00-06:00');
    assert.equal(out[1].start, '2026-12-12T18:30:00-06:00');
    for (const f of ['sled-island-2027', 'sled-island-rock-lotto-2026', 'bob-sled-2027']) assert.ok(existsSync(new URL(`public/images/events/${f}.webp`, root)));
  });
});
