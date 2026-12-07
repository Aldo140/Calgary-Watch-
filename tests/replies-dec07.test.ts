import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import { featuredActive, ownsSearch } from '../src/lib/featured.ts';
import type { DiscoveryEntity } from '../src/types/discovery.ts';

const root = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);
const domain = require('../functions/discovery-domain.cjs');
const editorial = JSON.parse(readFileSync(new URL('src/content/editorial-inventory.json', root), 'utf8')) as { entities: DiscoveryEntity[] };
const reviewed = JSON.parse(readFileSync(new URL('scripts/discovery/reviewed-sources.json', root), 'utf8')) as Array<{ source: any; records: Array<{ id: string; input: any }> }>;

describe('December 7 replies', () => {
  it('Italiano Please! owns catering, free through January (Barbara said yes Dec 6)', () => {
    const e = editorial.entities.find(x => x.id === 'biz-italiano-please')!;
    assert.equal(ownsSearch(e, 'office catering calgary', Date.parse('2026-12-08T00:00:00Z')), true);
    assert.equal(featuredActive(e, Date.parse('2027-01-31T12:00:00Z')), true);
    assert.equal(featuredActive(e, Date.parse('2027-02-02T00:00:00Z')), false);
    assert.equal(editorial.entities.filter(x => (x as any).featuredNiches?.includes('catering')).length, 1);
  });

  it('Performance Review is listed with the Dahlia Katz photo Outside the March approved', () => {
    const src = reviewed.find(s => s.source.id === 'one-yellow-rabbit')!;
    const r = src.records.find(x => x.id === 'performance-review-2027')!;
    const n = domain.normalizeRecord(r.input, src.source, r.id, new Date().toISOString());
    assert.equal(n.entity.start, '2027-02-02T20:00:00-06:00');
    assert.match(r.input.image.credit, /Dahlia Katz/);
    assert.ok(existsSync(new URL('public/images/orgs/performance-review-rosamund-small-2027.webp', root)));
  });
});
