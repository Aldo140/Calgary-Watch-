import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { featuredActive, ownsSearch } from '../src/lib/featured';
import editorial from '../src/content/editorial-inventory.json';
import type { DiscoveryEntity } from '../src/types/discovery';

const all = (editorial as unknown as { entities?: DiscoveryEntity[] }).entities ?? (editorial as unknown as DiscoveryEntity[]);
const fatih = (Array.isArray(all) ? all : Object.values(all).flat()).find((e: any) => e?.id === 'biz-uncle-fatihs-pizza') as DiscoveryEntity;

describe("Uncle Fatih's owns the pizza niche (Dec 2 yes)", () => {
  it('is Featured for pizza through January', () => {
    assert.ok(fatih);
    assert.equal(ownsSearch(fatih, 'pizza near me', Date.parse('2026-12-03T00:00:00Z')), true);
    assert.equal(featuredActive(fatih, Date.parse('2027-01-31T12:00:00Z')), true);
    assert.equal(featuredActive(fatih, Date.parse('2027-02-02T00:00:00Z')), false);
  });
  it('is the only pizza niche owner', () => {
    const owners = (Array.isArray(all) ? all : Object.values(all).flat()).filter((e: any) => (e?.featuredNiches ?? []).includes('pizza'));
    assert.equal(owners.length, 1);
  });
});
