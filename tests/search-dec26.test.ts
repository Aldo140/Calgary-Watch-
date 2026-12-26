import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthDayIn, normalizeWords, parseSearchIntent, streetLookupUrls, summarizeCrossRows } from '../src/lib/searchIntent';
import { nearbyListings, searchListings, stem } from '../src/lib/listingSearch';
import { communityCentre, kmBetween } from '../src/lib/communityDistance';
import type { DiscoveryEntity } from '../src/types/discovery';

// Sat Dec 26 2026, 3 p.m. in Calgary (UTC-6).
const NOW = Date.parse('2026-12-26T21:00:00Z');
const base = { summary: '', description: '', categories: [], tags: [], sources: [], status: 'published', verification: 'source-checked', updatedAt: '2026-12-01' };
const biz = (id: string, title: string, neighbourhood?: string) => ({ ...base, id, slug: id, kind: 'business', title, name: title, neighbourhood, services: [], images: [], socials: {}, claimed: false, partner: false, editorialSelection: false, address: '' }) as unknown as DiscoveryEntity;
const ev = (id: string, title: string, start: string, more: object = {}) => ({ ...base, id, slug: id, kind: 'event', title, start, end: start.replace('T02', 'T05'), timezone: 'America/Edmonton', pricing: 'paid', organizer: 'x', address: '', ...more }) as unknown as DiscoveryEntity;

test('US spellings find the Canadian ones', () => {
  assert.equal(stem('center'), stem('centre'));
  assert.equal(stem('theaters'), stem('theatre'));
  const all = [biz('a', 'Riverside Arts Centre'), biz('b', 'Riverside Center for Kids')];
  const ids = Object.values(searchListings(all, [], 'arts center', new Date(NOW)).groups).flat().map(e => e!.id);
  assert.deepEqual(ids, ['a']);
});

test('a short form in a listing title matches the spelled-out search and the short one', () => {
  const all = [biz('club', 'Example Laugh Club'), ev('nye', 'NYE Late Show at Example Laugh Club', '2027-01-01T02:00:00Z')];
  const ids = (q: string) => Object.values(searchListings(all, [], q, new Date(NOW)).groups).flat().map(e => e!.id);
  assert.equal(ids('laugh club nye')[0], 'nye', 'the show that matches every word leads');
  assert.ok(ids('new years eve').includes('nye'));
});

test('the first word of a community name on its own is the community', () => {
  const names = (q: string) => parseSearchIntent(q, NOW).communities.map(c => c.community.name);
  assert.deepEqual(names('huntington'), ['Huntington Hills']);
  assert.equal(parseSearchIntent('huntington', NOW).street, null);
  assert.deepEqual(names('chinook'), [], 'an everyday or other-place word stays out');
  assert.ok(parseSearchIntent('huntington way', NOW).street, 'with a street word it is still a street');
});

test('a month and day narrows a community search to that day, never a day still to come', () => {
  const p = parseSearchIntent('seton mar 3', NOW);
  assert.deepEqual(p.communities.map(c => c.community.name), ['Seton']);
  assert.equal(p.time?.label, 'On Mar 3');
  assert.equal(new Date(p.time!.from).toISOString(), '2026-03-03T07:00:00.000Z', 'Calgary midnight, before the switch to UTC-6');
  assert.equal(parseSearchIntent('beltline 3rd december', NOW).time?.label, 'On Dec 3');
  assert.equal(parseSearchIntent('dec 30 police', NOW).time?.label, 'On Dec 30, 2025');
  assert.equal(parseSearchIntent('some show dec 31', NOW).time, null, 'no place or topic: a date is about what is on');
  assert.equal(monthDayIn(normalizeWords('show dec 31'), NOW, true)?.date, '2026-12-31');
});

test('two numbered streets are an intersection, placed by the closest addresses', () => {
  const s = parseSearchIntent('9th avenue 2nd street se', NOW).street!;
  assert.deepEqual(s.cross, { name: '2', suffix: 'ST', quadrant: 'SE' });
  assert.equal(s.typed, '9 Avenue & 2 Street SE');
  assert.equal(streetLookupUrls(s).length, 2);
  const answer = summarizeCrossRows([
    [{ address: '210 9 AV SE', comm_name: 'EXAMPLE PARK' }, { address: '1500 9 AV SE', comm_name: 'FAR AWAY' }],
    [{ address: '5 905 2 ST SE', comm_name: 'EXAMPLE PARK' }],
  ], s);
  assert.equal(answer?.community, 'Example Park');
  assert.equal(answer?.intersection, true);
  assert.equal(summarizeCrossRows([[{ address: '1500 9 AV SE', comm_name: 'FAR AWAY' }], []], s), null, 'nothing within two blocks');
});

test('nearby listings are ranked by distance from the community, not quadrant order', () => {
  assert.ok(communityCentre('Britannia') && communityCentre('Briar Hill'));
  assert.ok(kmBetween(communityCentre('Britannia')!, communityCentre('Elboya')!) < 2);
  const all = [biz('other', 'Other Side', 'Saddle Ridge'), biz('mid', 'Mid Place', 'Mission'), biz('near', 'Near Place', 'Elboya'), biz('next', 'Next Place', 'Windsor Park')];
  const got = nearbyListings(all, [], 'SW', new Date(NOW), 6, 'Britannia').map(e => e.id);
  assert.equal(got[0], 'near');
  assert.ok(!got.includes('other'), 'across the city is not near');
});
