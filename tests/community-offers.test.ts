import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { activeOffers, offerMatches, offersForSearch } from '../src/lib/communityOffers';
import { featuredActive } from '../src/lib/featured';
import editorial from '../src/content/editorial-inventory.json';
import type { Business, DiscoveryEntity } from '../src/types/discovery';

const NOW = Date.parse('2026-11-26T12:00:00-06:00');
const all = editorial.entities as unknown as DiscoveryEntity[];
const docere = all.find(e => e.id === 'biz-docere-wellness-centre') as Business;

// A made-up partner, so the matching rules are tested without advertising a real promo.
const partner = {
  id: 'biz-test-partner', kind: 'business', slug: 'test-partner', title: 'Test Partner', name: 'Test Partner', status: 'published',
  communityOffers: [
    { title: 'Free bike tune-up check', detail: 'Test.', topics: ['bike', 'bike repair', 'cycling'], until: '2027-01-01T00:00:00-06:00', url: 'https://example.com' },
    { title: 'Workshop seat', detail: 'Test.', topics: ['pottery class', 'cycling'], until: '2027-01-01T00:00:00-06:00', url: 'https://example.com' },
  ],
} as unknown as Business;
const withPartner = [...all, partner];

describe('Community partner offers', () => {
  it('Docere is not a paid or featured listing and advertises no promos (its college forbids them)', () => {
    assert.equal(docere.partner, false);
    assert.equal(featuredActive(docere, NOW), false);
    assert.equal(docere.sponsorshipDisclosure, undefined);
    assert.deepEqual(activeOffers(docere, NOW), []);
    assert.deepEqual(offersForSearch(all, 'iv therapy', NOW), []);
  });
  it('shows only to searches about the offer topics', () => {
    const ids = (q: string) => offersForSearch(withPartner, q, NOW).map(o => o.offer.title);
    assert.deepEqual(ids('bike repair'), ['Free bike tune-up check']);
    assert.deepEqual(ids('pottery class'), ['Workshop seat']);
    assert.equal(ids('cycling').length, 2);
    assert.deepEqual(ids('pizza'), []);
    assert.deepEqual(ids(''), []);
  });
  it('ends by itself at its until date', () => {
    assert.equal(activeOffers(partner, Date.parse('2026-12-31T23:00:00-06:00')).length, 2);
    assert.equal(activeOffers(partner, Date.parse('2027-01-01T00:00:01-06:00')).length, 0);
    assert.deepEqual(offersForSearch(withPartner, 'bike', Date.parse('2027-01-02T00:00:00-06:00')), []);
  });
  it('matches whole topic words, plurals included', () => {
    const o = partner.communityOffers![0];
    assert.equal(offerMatches(o, 'bikes'), true);
    assert.equal(offerMatches(o, 'biker'), false);
  });
});
