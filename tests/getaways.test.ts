import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GETAWAY_FEATURED, GETAWAY_LISTINGS, GETAWAY_TRIPS } from '../src/content/getaways';
import { activeGetawayFeatured, driveLabel, liveTrips, tripsForMood } from '../src/lib/getaways';
import { PRERENDER_ROUTES, ROUTE_SEO } from '../src/lib/seo';

describe('Getaways from Calgary', () => {
  it('is an indexed, prerendered route', () => {
    assert.ok(ROUTE_SEO['/getaways']?.index);
    assert.ok(PRERENDER_ROUTES.includes('/getaways'));
  });

  it('every trip is sourced, unique and has sane numbers', () => {
    const slugs = new Set<string>();
    for (const t of GETAWAY_TRIPS) {
      assert.ok(!slugs.has(t.slug), t.slug); slugs.add(t.slug);
      assert.ok(t.sources.length > 0 && t.sources.every(s => s.url.startsWith('https://')), t.slug);
      assert.ok(t.things.every(x => x.url.startsWith('https://')), t.slug);
      assert.ok(t.km > 0 && t.km < 800 && t.minutes > 0 && t.minutes < 600, t.slug);
      for (const until of [...t.things.map(x => x.until), t.tip?.until].filter(Boolean) as string[]) {
        assert.ok(!Number.isNaN(Date.parse(until)) && until.endsWith('-06:00'), `${t.slug} ${until}`);
      }
    }
  });

  it('sorts nearest first and drops dated items once they pass', () => {
    const after = liveTrips(new Date('2027-02-09T12:00:00-06:00'));
    assert.deepEqual(after.map(t => t.minutes), [...after.map(t => t.minutes)].sort((a, b) => a - b));
    assert.ok(!after.find(t => t.slug === 'lake-louise')!.things.length);
    assert.ok(!after.find(t => t.slug === 'golden')!.tip);
    const before = liveTrips(new Date('2026-12-08T12:00:00-06:00'));
    assert.ok(before.find(t => t.slug === 'golden')!.tip);
  });

  it('filters by mood and by drive time', () => {
    const trips = liveTrips(new Date('2026-12-08T12:00:00-06:00'));
    assert.ok(tripsForMood(trips, 'Hot springs').every(t => t.moods.includes('Hot springs')));
    assert.ok(tripsForMood(trips, 'Under 2 hours').every(t => t.minutes <= 120));
    assert.equal(tripsForMood(trips, 'All').length, trips.length);
  });

  it('formats drive times', () => {
    assert.equal(driveLabel(70), '1 h 10');
    assert.equal(driveLabel(120), '2 h');
    assert.equal(driveLabel(45), '45 min');
  });

  it('featured partners only show inside their paid month', () => {
    const f = { featureSlug: 'x', name: 'X', town: 'Golden', line: 'l', from: '2027-01-01T00:00:00-06:00', until: '2027-02-01T00:00:00-06:00' };
    assert.equal(activeGetawayFeatured(new Date('2026-12-20T00:00:00-06:00'), [f]).length, 0);
    assert.equal(activeGetawayFeatured(new Date('2027-01-15T00:00:00-06:00'), [f]).length, 1);
    assert.ok(Array.isArray(GETAWAY_FEATURED) && Array.isArray(GETAWAY_LISTINGS));
  });
});
