import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bestPicks, correctQuery, daysFor, endedListings, expandAbbreviations, nameKey, parseListingQuery, sameName, searchListings, serviceFor, stem, addressKey } from '../src/lib/listingSearch';
import type { DiscoveryEntity, MarketOccurrence } from '../src/types/discovery';

// Thursday 2026-10-15, 10:00 in Calgary.
const NOW = new Date('2026-10-15T16:00:00Z');
const base = { summary: '', description: '', categories: [], tags: [], sources: [], status: 'published', verification: 'source-checked', updatedAt: '2026-10-01' };
const event = (id: string, title: string, start: string, more: object = {}) => ({
  ...base, id, slug: id, kind: 'event', title, start, end: start.replace(/T(\d\d)/, (_, h) => `T${String(Number(h) + 2).padStart(2, '0')}`),
  timezone: 'America/Edmonton', pricing: 'paid', organizer: 'x', address: '', ...more,
}) as unknown as DiscoveryEntity;
const ENTITIES: DiscoveryEntity[] = [
  event('jazz', 'Jazz at the Lantern', '2026-10-17T02:00:00Z', { neighbourhood: 'Kensington', tags: ['music'] }),
  event('jazz-later', 'Late Jazz Session', '2026-10-24T02:00:00Z', { tags: ['music'] }),
  event('free-sat', 'Free Family Skate', '2026-10-17T18:00:00Z', { pricing: 'free', tags: ['family'] }),
  event('ended', 'Jazz Brunch', '2026-10-10T18:00:00Z'),
  { ...base, id: 'mkt', slug: 'mkt', kind: 'market', title: 'Hillhurst Sunnyside Farmers’ Market', neighbourhood: 'Kensington', amenities: [], organizer: 'x', vendorIds: [], images: [], address: '' } as unknown as DiscoveryEntity,
  { ...base, id: 'cafe', slug: 'cafe', kind: 'business', title: 'Higher Ground', name: 'Higher Ground', summary: 'Neighbourhood coffee house', categories: ['food'], tags: ['cafe'], neighbourhood: 'Kensington', services: [], images: [], socials: {}, claimed: false, partner: false, editorialSelection: false, address: '' } as unknown as DiscoveryEntity,
  { ...base, id: 'ramsay', slug: 'ramsay', kind: 'neighbourhood', title: 'Ramsay', summary: 'Panoramic views from the hill', quadrant: 'SE', entityIds: [] } as unknown as DiscoveryEntity,
  { ...base, id: 'nb', slug: 'kensington', kind: 'neighbourhood', title: 'Kensington', quadrant: 'NW', entityIds: [] } as unknown as DiscoveryEntity,
];
const OCC: MarketOccurrence[] = [{ id: 'o1', marketId: 'mkt', start: '2026-10-22T00:00:00Z', end: '2026-10-22T03:00:00Z', timezone: 'America/Edmonton', cancelled: false, source: { name: 'x', url: 'x', kind: 'official' } }];
const ids = (q: string) => Object.values(searchListings(ENTITIES, OCC, q, NOW).groups).flat().map(e => e!.id);

describe('listing search', () => {
  it('reads time words, "free" and kind words out of the query', () => {
    assert.deepEqual(parseListingQuery('free things to do this weekend'), { words: [], kinds: ['event'], when: 'this-weekend', free: true });
    assert.deepEqual(parseListingQuery('farmers markets saturday').when, 'saturday');
    assert.deepEqual(parseListingQuery('events in Kensington'), { words: ['kensington'], kinds: ['event'], when: undefined, free: false });
    assert.equal(stem('markets'), 'market'); assert.equal(stem('galleries'), 'gallery'); assert.equal(stem('glass'), 'glass');
  });
  it('turns time words into Calgary calendar days', () => {
    assert.deepEqual(daysFor('this-weekend', NOW), ['2026-10-16', '2026-10-18']);
    assert.deepEqual(daysFor('saturday', NOW), ['2026-10-17', '2026-10-17']);
    assert.deepEqual(daysFor('tomorrow', NOW), ['2026-10-16', '2026-10-16']);
  });
  it('ranks title matches first, soonest first, and drops ended listings', () => {
    assert.deepEqual(ids('jazz'), ['jazz', 'jazz-later']);
  });
  it('filters by time and price', () => {
    assert.deepEqual(ids('free this weekend'), ['free-sat']);
    assert.deepEqual(ids('jazz this weekend'), ['jazz']);
    assert.deepEqual(ids('markets wednesday'), ['mkt']);
    assert.deepEqual(ids('markets saturday'), []);
  });
  it('leads with the kind the person named but keeps the rest', () => {
    const r = searchListings(ENTITIES, OCC, 'events in kensington', NOW);
    assert.equal(Object.keys(r.groups)[0], 'event');
    assert.ok(r.groups.neighbourhood?.length && r.groups.business?.length);
  });
  it('forgives plurals, typos and synonyms', () => {
    assert.ok(ids('kensinton').includes('nb'));
    assert.ok(ids('coffee').includes('cafe'));
    assert.ok(ids('concerts').includes('jazz'));
    assert.ok(ids('kids').includes('free-sat'));
  });
  it('treats a community name as a place, not keywords', () => {
    assert.deepEqual(ids('panorama hills'), []);
    assert.deepEqual(ids('panoramic hill'), ['ramsay']);
  });
  it('falls back to the closest matches and suggests a spelling', () => {
    const r = searchListings(ENTITIES, OCC, 'jazz saxophone', NOW);
    assert.equal(r.partial, true);
    assert.equal(correctQuery('jaz lanturn', ENTITIES), 'jaz lantern');
    assert.equal(correctQuery('kensingtn', ENTITIES), 'kensington');
    assert.deepEqual(searchListings(ENTITIES, OCC, '   ', NOW).total, 0);
  });

  it('spells out short forms and keeps three letters a whole word', () => {
    assert.equal(expandAbbreviations('ATP'), 'alberta theatre projects');
    assert.equal(expandAbbreviations('jazz'), 'jazz');
    const atp = { ...base, id: 'atp', slug: 'atp', kind: 'business', title: 'Alberta Theatre Projects', name: 'Alberta Theatre Projects', categories: ['arts'], tags: ['theatre'], services: [], images: [], socials: {}, claimed: false, partner: false, editorialSelection: false, address: '' } as unknown as DiscoveryEntity;
    const photo = event('photo', 'Holiday Photos with Santa', '2026-10-20T18:00:00Z', { tags: ['photo'] });
    assert.deepEqual(Object.values(searchListings([atp, photo], [], 'atp', NOW).groups).flat().map(e => e!.id), ['atp']);
    assert.equal(searchListings([atp, photo], [], 'pho', NOW).total, 0, '"pho" is soup, not photos');
    assert.equal(searchListings([atp, photo], [], 'phot', NOW).total, 1);
  });

  it('reads Search demand words the way people mean them (Nov 2026)', () => {
    assert.deepEqual(parseListingQuery('concerts').words, ['concert'], 'a plural kind word is still a word, not "every event"');
    assert.deepEqual(parseListingQuery('things to do').kinds, ['event']);
    assert.ok(ids('things to do').includes('jazz'));
    assert.equal(expandAbbreviations('xmas market'), 'christmas market');
    assert.equal(expandAbbreviations('cfm'), 'calgary farmers market');
    assert.equal(expandAbbreviations('NYE'), 'new years eve');
    const shop = event('shop', 'Member-Only Shopping Night', '2026-10-20T02:00:00Z');
    const hall = { ...base, id: 'hall', slug: 'hall', kind: 'business', title: 'Norberg Hall', name: 'Norberg Hall', categories: [], tags: [], services: [], images: [], socials: {}, claimed: false, partner: false, editorialSelection: false, address: '' } as unknown as DiscoveryEntity;
    const breakfast = { ...hall, id: 'bf', slug: 'bf', title: 'Monki Breakfast Club', name: 'Monki Breakfast Club' } as unknown as DiscoveryEntity;
    assert.equal(searchListings([shop, hall], [], 'shooting', NOW).total, 0, '"shooting" isn\'t "shopping"');
    assert.equal(searchListings([shop, hall], [], 'halal', NOW).total, 0, '"halal" isn\'t "hall"');
    assert.equal(correctQuery('halal', [hall]), null);
    assert.equal(correctQuery('drag', [{ ...hall, title: 'Drug Mart' } as DiscoveryEntity]), null, 'four letters is too short to guess at');
    assert.equal(searchListings([breakfast], [], 'break in', NOW).total, 0, 'a safety search only takes word-for-word listings');
    assert.equal(searchListings([breakfast], [], 'breakfa', NOW).total, 1, 'prefixes still work elsewhere');
  });

  it('answers "best …" from listed places only, and names the Local service', () => {
    assert.deepEqual(bestPicks(ENTITIES, OCC, 'coffee', NOW).map(e => e.id), ['cafe']);
    assert.deepEqual(bestPicks(ENTITIES, OCC, 'jazz', NOW), [], 'events are not places to rank');
    assert.equal(serviceFor('plumbers')?.id, 'plumbing');
    assert.equal(serviceFor('snow removal')?.id, 'snow');
    assert.equal(serviceFor('window cleaners')?.id, 'windows', 'its own service, not house cleaning');
    assert.equal(serviceFor('pho'), undefined);
  });
});

describe('search demand, Nov 25: clinics, web addresses and street addresses', () => {
  const biz = (id: string, title: string, more: object) => ({ ...base, id, slug: id, kind: 'business', title, name: title, services: [], images: [], socials: {}, claimed: false, partner: false, editorialSelection: false, address: '', ...more }) as unknown as DiscoveryEntity;
  const CLINICS = [
    biz('eyes', 'Old Street Optometry', { tags: ['optometry clinic'], website: 'https://oldst.ca', address: '4825 Mount Royal Gate SW, Calgary, AB' }),
    biz('yoga', 'Yoga and Meditation Centre', { tags: ['yoga'], website: 'https://www.yogamcc.com/', address: '2028B 33 Avenue SW, Calgary, AB' }),
    biz('spa', 'Kane Medical Aesthetics', { tags: ['med spa'], website: 'https://kanemedicalaesthetics.com/', address: '908 17 Ave SW #212, Calgary, AB' }),
  ];
  const found = (q: string) => Object.values(searchListings(CLINICS, [], q, NOW).groups).flat().map(e => e!.id);
  it('finds an optometry clinic when someone types optometrist', () => assert.deepEqual(found('optometrist'), ['eyes']));
  it('finds a business by the name in its web address', () => assert.deepEqual(found('yogamcc'), ['yoga']));
  it('finds a business by its street address, suite and spelling aside', () => {
    assert.deepEqual(found('908 17 ave sw #212, calgary'), ['spa']);
    assert.deepEqual(found('908 17 Avenue SW'), ['spa']);
    assert.deepEqual(found('2028b 33 ave sw'), ['yoga']);
  });
  it('reads a street address down to its quadrant', () => {
    assert.equal(addressKey('908 17 Ave SW #212, Calgary, AB'), '908 17 ave sw');
    assert.equal(addressKey('Suite 5, 1504 14 Street SW'), '1504 14 st sw');
    assert.equal(addressKey('17 ave'), null);
  });
});

describe('bowling', () => {
  const biz = (id: string, title: string, summary: string, tags: string[]) => ({ ...base, id, slug: id, kind: 'business', title, name: title, summary, categories: ['food'], tags, services: [], images: [], socials: {}, claimed: false, partner: false, editorialSelection: false, address: '' }) as unknown as DiscoveryEntity;
  it('a bowling search finds bowling alleys, not noodle bowls', () => {
    const all = [biz('lanes', 'Paradise Lanes', 'A bowling alley with public bowling.', ['bowling']), biz('noodle', 'Oodle Noodle', 'Noodle bowls to go.', ['noodles', 'bowl'])];
    const ids = Object.values(searchListings(all, [], 'bowling', NOW).groups).flat().map(e => e.id);
    assert.deepEqual(ids, ['lanes']);
  });
  it('puts a listing typed by its exact name first, ahead of a niche owner (admin Search demand, Dec 2026)', () => {
    const biz = (id: string, title: string, more: object = {}) => ({ ...base, id, slug: id, kind: 'business', title, name: title, summary: 'A Calgary theatre company', categories: ['arts'], tags: ['theatre'], services: [], images: [], socials: {}, claimed: true, partner: false, editorialSelection: false, address: '', ...more }) as unknown as DiscoveryEntity;
    const list = [biz('owner', 'Corner Stage', { scores: { featured: 3, editorial: 0 } }), biz('named', 'Theatre Riverside')];
    assert.equal(Object.values(searchListings(list, [], 'theatre riverside', NOW).groups).flat()[0]!.id, 'named');
  });
  it('reads a business name with its sign-off or web address', () => {
    assert.equal(nameKey('Ridge Glow Inc.'), 'ridge glow');
    assert.equal(nameKey('ridgegloweinc.com'), 'ridgegloweinc');
    assert.ok(sameName('Ridge Glow', nameKey('ridge-glow')));
    assert.ok(sameName('Ridge Glow', nameKey('www.ridgeglow.ca')));
    assert.ok(!sameName('Ridge Glow Garage', nameKey('ridge glow')));
    assert.deepEqual(parseListingQuery('qrx industries ltd').words, ['qrx']);
  });
  it('finds shows that already ended, by their title or by a longer description of it', () => {
    const shows = [
      event('dead', 'Night Owls the Musical', '2026-09-20T02:00:00Z'),
      event('sailor', 'A Sailor’s Life', '2026-09-01T02:00:00Z'),
      event('old', 'Night Owls Revival', '2026-03-01T02:00:00Z'),
      event('soon', 'Night Owls Encore', '2026-10-30T02:00:00Z'),
    ];
    assert.deepEqual(endedListings(shows, 'night owls', NOW).map(e => e.id), ['dead'], 'ended, within 120 days, not the upcoming one');
    assert.deepEqual(endedListings(shows, "a sailor's life with jo smith", NOW).map(e => e.id), ['sailor']);
    assert.deepEqual(endedListings(shows, 'life', NOW), [], 'one short word is not a title');
  });
});
