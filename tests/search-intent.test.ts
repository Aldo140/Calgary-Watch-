import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bareStreetGuess, calgaryMidnight, categoriesFor, communityByStreetPrefix, editDistance, parseSearchIntent, reportsForIntent, streetLookupUrls, summarizeStreetRows, timeWindow } from '../src/lib/searchIntent';
import type { Incident } from '../src/types';

// Sat Oct 10 2026, 11:47 p.m. in Calgary (MDT, UTC-6).
const NOW = Date.parse('2026-10-11T05:47:00Z');
const names = (q: string) => parseSearchIntent(q, NOW).communities.map(c => c.community.name);

test('real searches from the admin page find the neighbourhood', () => {
  assert.deepEqual(names('panorama hills'), ['Panorama Hills']);
  assert.deepEqual(names('seton'), ['Seton']);
  assert.deepEqual(names('ranchlands'), ['Ranchlands']);
  assert.deepEqual(names('spring bank hill'), ['Springbank Hill']);
  assert.deepEqual(names('coral springs ne news'), ['Coral Springs']);
  assert.deepEqual(names('helicopter circling coral springs'), ['Coral Springs']);
  assert.deepEqual(names('Panaroma Hills'), ['Panorama Hills'], 'a transposed letter still lands');
  assert.deepEqual(names('kensington'), ['Hillhurst'], 'what people call it, not just the official name');
});

test('non-place words never turn into a community', () => {
  for (const q of ['zoo', 'cspace', 'yesterday police', 'why so much police active tonight', 'lockdowns', 'crime reports', 'yesterday', 'jazz', 'farmers market', 'family events']) {
    assert.deepEqual(names(q), [], q);
  }
});

test('streets are read as streets, with the community they are probably in', () => {
  const close = parseSearchIntent('coppersome close', NOW).street;
  assert.equal(close?.name, 'COPPERSOME');
  assert.equal(close?.suffix, 'CL');
  assert.equal(close?.likely?.community.name, 'Copperfield');
  assert.equal(parseSearchIntent('copperstone', NOW).street?.likely?.community.name, 'Copperfield');
  const apple = parseSearchIntent('applestone place', NOW);
  assert.equal(apple.street?.suffix, 'PL');
  assert.equal(apple.street?.likely?.community.name, 'Applewood Park');
  const wood = parseSearchIntent('applewood place', NOW);
  assert.deepEqual(wood.communities, [], 'a community word plus a suffix is a street there');
  assert.equal(wood.street?.likely?.community.name, 'Applewood Park');
  const house = parseSearchIntent('123 Seton Way SE', NOW).street;
  assert.equal(house?.houseNumber, '123');
  assert.equal(house?.likely?.community.name, 'Seton');
  assert.equal(parseSearchIntent('zoo', NOW).street, null);
  assert.equal(communityByStreetPrefix('sun'), undefined, 'too short to guess');
});

test('time and topic words are understood', () => {
  const y = parseSearchIntent('yesterday police', NOW);
  assert.equal(y.time?.key, 'yesterday');
  assert.deepEqual(y.topics, ['police']);
  assert.equal(y.time?.to, calgaryMidnight(NOW));
  assert.equal(y.time!.to - y.time!.from, 24 * 3_600_000);
  const t = parseSearchIntent('why so much police active tonight', NOW);
  assert.equal(t.time?.key, 'tonight');
  assert.ok(t.question);
  assert.deepEqual(parseSearchIntent('lockdowns', NOW).topics, ['lockdown']);
  assert.deepEqual(parseSearchIntent('helicopter circling coral springs', NOW).topics, ['helicopter']);
  assert.deepEqual(categoriesFor(parseSearchIntent('crime reports', NOW).topics), ['crime', 'emergency']);
  assert.equal(categoriesFor(parseSearchIntent('coral springs ne news', NOW).topics), null);
});

test('calgary midnight and tonight use Calgary time, not the browser', () => {
  assert.equal(new Date(calgaryMidnight(NOW)).toISOString(), '2026-10-10T06:00:00.000Z');
  assert.equal(new Date(timeWindow('tonight', NOW).from).toISOString(), '2026-10-10T23:00:00.000Z');
  const early = Date.parse('2026-10-11T08:30:00Z'); // 2:30 a.m. Calgary: still "tonight" from 5 p.m.
  assert.equal(new Date(timeWindow('tonight', early).from).toISOString(), '2026-10-10T23:00:00.000Z');
});

const inc = (id: string, over: Partial<Incident>): Incident => ({
  id, title: 't', description: '', category: 'crime', neighborhood: 'Beltline', lat: 51.03, lng: -114.07, timestamp: NOW - 3_600_000,
  name: 'x', verified_status: 'unverified', report_count: 1, ...over,
} as Incident);

test('reports are narrowed by place, topic and time', () => {
  const list = [
    inc('a', { neighborhood: 'SETON', timestamp: NOW - 2 * 3_600_000 }),
    inc('b', { neighborhood: 'Seton, Calgary', category: 'traffic', timestamp: NOW - 3_600_000 }),
    inc('c', { neighborhood: 'Coral Springs', title: 'Police helicopter assisting', timestamp: NOW - 30 * 3_600_000 }),
    inc('d', { neighborhood: 'Beltline', timestamp: NOW - 26 * 3_600_000 }),
    inc('e', { neighborhood: 'Coral Springs', timestamp: NOW - 2 * 3_600_000 }),
  ];
  assert.deepEqual(reportsForIntent(list, parseSearchIntent('seton', NOW), NOW).reports.map(r => r.id), ['b', 'a']);
  assert.deepEqual(reportsForIntent(list, parseSearchIntent('yesterday police', NOW), NOW).reports.map(r => r.id), ['c', 'd']);
  const heli = reportsForIntent(list, parseSearchIntent('helicopter circling coral springs', NOW), NOW);
  assert.deepEqual(heli.reports.map(r => r.id), ['c', 'e'], 'the post that mentions a helicopter leads');
  const empty = reportsForIntent(list, parseSearchIntent('ranchlands', NOW), NOW);
  assert.deepEqual(empty.reports, []);
  const widened = reportsForIntent(list, parseSearchIntent('coral springs last night', NOW), NOW);
  assert.equal(widened.widened, true, 'an empty window falls back to the latest reports there');
});

test('street lookup forgives a typo and names the community', () => {
  const urls = streetLookupUrls(parseSearchIntent('coppersome close', NOW).street!);
  assert.equal(urls.length, 3);
  assert.match(decodeURIComponent(urls[0]), /address like '% COPPERSOME CL %'/);
  assert.match(decodeURIComponent(urls[1]), /address like '% COPPERS% CL %'/);
  assert.match(decodeURIComponent(urls[2]), /address like '% COPPERSOME %'/, 'last: the same name with any suffix');
  assert.match(urls[0], /\$q=COPPERSOME&/, 'exact lookups narrow by full text first (a bare like-scan takes 90 s)');
  assert.doesNotMatch(urls[1], /\$q=/, 'the typo pass cannot use full text');
  const answer = summarizeStreetRows([
    { address: '12 COPPERSTONE CL SE', comm_name: 'COPPERFIELD' },
    { address: '14 COPPERSTONE CL SE', comm_name: 'COPPERFIELD' },
    { address: '3 COPPERSMITH CL SE', comm_name: 'COPPERFIELD' },
  ], parseSearchIntent('coppersome close', NOW).street!);
  assert.deepEqual(answer, { street: 'Copperstone Close SE', community: 'Copperfield', quadrant: 'SE', addresses: 2 });
  assert.match(decodeURIComponent(streetLookupUrls({ typed: '', name: "O'BRIEN%", suffix: 'ST' })[0]), /'% O''BRIEN ST %'/, 'quotes escaped, wildcards dropped');
});

test('edit distance is capped', () => {
  assert.equal(editDistance('seton', 'setno'), 1);
  assert.equal(editDistance('abcdefgh', 'zzzzzzzz', 2), 3);
});

test('Oct 21 zero-result searches: Lynnwood is in Ogden, "westside" is the rec centre', () => {
  assert.deepEqual(names('lynnwood'), ['Ogden']);
  assert.deepEqual(names('lynn wood'), ['Ogden']);
  assert.deepEqual(names('millican'), ['Ogden']);
  const west = parseSearchIntent('westside', NOW);
  assert.equal(west.landmark?.name, 'Westside Recreation Centre');
  assert.deepEqual(west.communities, []);
  assert.equal(west.street, null);
  assert.equal(parseSearchIntent('westside rec', NOW).landmark?.name, 'Westside Recreation Centre');
  assert.equal(parseSearchIntent('westgate', NOW).landmark, undefined);
});

test('"best …" reads the thing asked for and leaves the place', () => {
  const best = (q: string) => parseSearchIntent(q, NOW).best?.thing;
  assert.equal(best('best pho'), 'pho');
  assert.equal(best('best pho places in calgary'), 'pho');
  assert.equal(best('top 10 pizza spots'), 'pizza');
  assert.equal(best('best window cleaners'), 'window cleaners');
  assert.equal(best('whats the best junk removal company'), 'junk removal');
  const local = parseSearchIntent('best pizza in beltline', NOW);
  assert.equal(local.best?.thing, 'pizza');
  assert.deepEqual(local.communities.map(c => c.community.name), ['Beltline']);
  assert.equal(parseSearchIntent('best pizza place', NOW).street, null, '"place" is not a street suffix here');
  assert.equal(best('police best'), undefined);
  assert.equal(best('best'), undefined);
});

test('Oct 27 admin misses: "altafor" is Altadore, a near-miss on another word is not', () => {
  assert.deepEqual(names('altafor'), ['Altadore']);
  assert.equal(parseSearchIntent('altafor', NOW).communities[0]?.via, 'typo');
  assert.deepEqual(names('western'), [], 'two edits from the "West End" alias, but aliases need a closer match');
});

test('a lone word with no other answer is tried as a street, exact match only', () => {
  const madigan = bareStreetGuess(parseSearchIntent('madigan', NOW), 'madigan');
  assert.deepEqual(madigan, { typed: 'Madigan', name: 'MADIGAN', bare: true });
  assert.equal(streetLookupUrls(madigan!).length, 1, 'no typo pass for a bare word');
  assert.match(decodeURIComponent(streetLookupUrls(madigan!)[0]), /address like '% MADIGAN %'/);
  assert.match(streetLookupUrls(madigan!)[0], /\$q=MADIGAN&/);
  const rows = [
    { address: '5620 MADIGAN DR NE', comm_name: 'MARLBOROUGH PARK' },
    { address: '6103 MADIGAN DR NE', comm_name: 'MARLBOROUGH PARK' },
  ];
  assert.deepEqual(summarizeStreetRows(rows, madigan!), { street: 'Madigan Drive NE', community: 'Marlborough Park', quadrant: 'NE', addresses: 2 });
  assert.equal(summarizeStreetRows([{ address: '12 MADIGAN BAY ESTATES RD NE', comm_name: 'X' }], madigan!), null, 'part of a longer name is not the street');
  // Anything search already answers, or too short to be a street name, isn't guessed.
  for (const q of ['seton', 'zoo', 'yesterday police', 'best pho', 'jazz night', '1234']) {
    assert.equal(bareStreetGuess(parseSearchIntent(q, NOW), q), null, q);
  }
});

test('Nov 12 admin terms: postal codes, quadrant slips, towns, the city, quadrants', async () => {
  const { answerCount, quadrantOnly } = await import('../src/lib/searchIntent');
  const t2k = parseSearchIntent('t2k 2e2', NOW);
  assert.equal(t2k.postal?.area.fsa, 'T2K');
  assert.deepEqual(t2k.communities.map(c => c.community.name), ['Thorncliffe', 'Tuxedo Park']);
  assert.ok(answerCount(t2k) >= 1);
  assert.equal(parseSearchIntent('T3G', NOW).communities[0]?.community.name, 'Hawkwood');
  assert.equal(parseSearchIntent('t4c 1a1', NOW).town?.name, 'Cochrane');
  assert.equal(parseSearchIntent('2e2', NOW).postal, undefined, 'half a code alone is not a postal area');

  const sq = parseSearchIntent('hazelwood crescent sq', NOW);
  assert.equal(sq.street?.name, 'HAZELWOOD');
  assert.equal(sq.street?.suffix, 'CR');
  assert.equal(sq.quadrant, 'SW', 'q sits next to w');

  assert.equal(parseSearchIntent('cochrane', NOW).town?.name, 'Cochrane');
  assert.equal(parseSearchIntent('banff trail', NOW).town, undefined, 'a community, not the town');
  assert.equal(parseSearchIntent('cochrane rd', NOW).town, undefined, 'a street, not the town');

  const city = parseSearchIntent('calgary', NOW);
  assert.ok(city.city && answerCount(city) === 1);
  assert.ok(!parseSearchIntent('calgary zoo', NOW).city);

  assert.equal(quadrantOnly(parseSearchIntent('north east', NOW)), 'NE');
  assert.equal(quadrantOnly(parseSearchIntent('northwest', NOW)), 'NW');
  assert.equal(quadrantOnly(parseSearchIntent('coral springs ne', NOW)), undefined);
});

test('two plain words aren’t a street just because one starts like a community', () => {
  assert.equal(parseSearchIntent('apple expert', NOW).street, null);
  assert.equal(parseSearchIntent('copperstone', NOW).street?.likely?.community.name, 'Copperfield');
});

test('Dec 2026 search demand: a street the register lacks still names its community from same-name streets', () => {
  const street = parseSearchIntent('10 hollyhock place nw', NOW).street!;
  assert.equal(street.suffix, 'PL');
  const answer = summarizeStreetRows([
    { address: '100 HOLLYHOCK CL NW', comm_name: 'SAGE HILL' },
    { address: '12 HOLLYHOCK CI NW', comm_name: 'SAGE HILL' },
    { address: '40 HOLLYHOCK RD NW', comm_name: 'SAGE HILL' },
  ], street);
  assert.equal(answer?.community, 'Sage Hill');
  assert.equal(answer?.sameNameOnly, true);
  // Same name in two communities: no guess.
  assert.equal(summarizeStreetRows([
    { address: '1 ELM CL NW', comm_name: 'VARSITY' }, { address: '2 ELM RD SE', comm_name: 'OGDEN' },
  ], parseSearchIntent('elm place nw', NOW).street!), null);
});

test('Dec 2026 search demand: checkstops, road blocks, hospitals and campuses get answers', () => {
  const check = parseSearchIntent('check stops', NOW);
  assert.ok(check.checkstop);
  assert.ok(check.topics.includes('police') && check.topics.includes('traffic'));
  assert.ok(parseSearchIntent('checkstops tonight', NOW).checkstop);
  assert.ok(parseSearchIntent('road block on 16 ave', NOW).topics.includes('traffic'));
  assert.ok(parseSearchIntent('gunshots last night', NOW).topics.includes('crime'));
  assert.equal(parseSearchIntent('sait', NOW).landmark?.name, 'SAIT');
  assert.equal(parseSearchIntent('foothills hospital', NOW).landmark?.name, 'Foothills Medical Centre');
  assert.equal(parseSearchIntent('oval', NOW).landmark?.name, 'Olympic Oval');
  assert.equal(parseSearchIntent('hollyhock sq', NOW).street?.suffix, 'SQ');
  // Words that only look alike stay what they were.
  assert.equal(parseSearchIntent('highwood', NOW).landmark, undefined);
  assert.ok(!parseSearchIntent('banff trail', NOW).checkstop);
});
