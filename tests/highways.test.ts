import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORRIDORS,
  conditionLevel,
  corridorById,
  corridorHeadline,
  decodePolyline,
  highwayAnswerFor,
  highwayNumbers,
  onCorridor,
  type LatLng,
} from '../src/lib/highways.ts';
import { buildHighwaysSnapshot } from '../scripts/ingest/highways-build.ts';

const ids = (q: string) => highwayAnswerFor(q)?.corridors.map(c => c.id) ?? null;

/** Google polyline encoder, the inverse of decodePolyline. */
function encode(points: LatLng[]): string {
  let out = '', pl = 0, pg = 0;
  const one = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    let s = '';
    while (n >= 0x20) { s += String.fromCharCode((0x20 | (n & 0x1f)) + 63); n >>= 5; }
    return s + String.fromCharCode(n + 63);
  };
  for (const [lat, lng] of points) {
    const a = Math.round(lat * 1e5), b = Math.round(lng * 1e5);
    out += one(a - pl) + one(b - pg);
    pl = a; pg = b;
  }
  return out;
}

test('city-to-city highway searches find the route', () => {
  assert.deepEqual(ids('edmonton to calgary highway'), ['calgary-edmonton']);
  assert.equal(highwayAnswerFor('edmonton to calgary highway')?.reverse, true);
  assert.equal(highwayAnswerFor('calgary to edmonton highway')?.reverse, false);
  assert.deepEqual(ids('calgary to red deer'), ['calgary-edmonton']);
  assert.deepEqual(ids('calgary to banff road conditions'), ['calgary-banff']);
  assert.deepEqual(ids('lethbridge highway'), ['calgary-lethbridge']);
  assert.deepEqual(ids('road to jasper'), ['icefields-parkway']);
});

test('highway names and numbers find the route, with direction', () => {
  assert.deepEqual(ids('trans highway 1 w'), ['calgary-banff']);
  assert.deepEqual(ids('trans canadahighway'), ['calgary-banff', 'calgary-medicine-hat']);
  assert.deepEqual(ids('trans canada highway east'), ['calgary-medicine-hat']);
  assert.deepEqual(ids('qe2'), ['calgary-edmonton', 'calgary-lethbridge']);
  assert.deepEqual(ids('highway 2 north'), ['calgary-edmonton']);
  assert.deepEqual(ids('hwy 40'), ['kananaskis']);
  assert.deepEqual(ids('highway 1a'), ['calgary-cochrane']);
});

test('general road searches get the overview', () => {
  for (const q of ['road conditions', 'highway conditions', 'alberta highways', '511', 'highway conditions today']) {
    assert.equal(highwayAnswerFor(q)?.overview, true, q);
  }
});

test('ordinary searches are left alone', () => {
  for (const q of ['banff', 'edmonton', 'things to do in banff', 'banff trail', 'edmonton trail', 'riverside road', 'check stops', 'deerfoot closure', 'road', 'pizza', 'red deer lake', 'highwayman tattoo']) {
    assert.equal(highwayAnswerFor(q), null, q);
  }
});

test('511 winter road wording maps to a level', () => {
  assert.equal(conditionLevel('Bare Dry'), 0);
  assert.equal(conditionLevel('Bare Wet'), 0);
  assert.equal(conditionLevel('Partly Snow Covered'), 1);
  assert.equal(conditionLevel('Snow Covered'), 2);
  assert.equal(conditionLevel('Ice Covered'), 2);
  assert.equal(conditionLevel('Travel Not Recommended'), 3);
  assert.equal(conditionLevel('Closed'), 3);
  assert.equal(conditionLevel('Bare Dry', ['Black Ice']), 2);
  assert.equal(conditionLevel('Bare Dry', [], 'Poor'), 1);
  assert.equal(conditionLevel(''), -1);
  assert.equal(conditionLevel('No Report'), -1);
});

test('roadway names give highway numbers', () => {
  assert.deepEqual(highwayNumbers('HWY-2'), ['2']);
  assert.deepEqual(highwayNumbers('Highway 2A'), ['2a']);
  assert.deepEqual(highwayNumbers('93'), ['93']);
  assert.deepEqual(highwayNumbers('Trans-Canada Hwy'), ['1']);
  assert.deepEqual(highwayNumbers('Premier Way'), []);
});

test('polylines decode', () => {
  const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.deepEqual(pts, [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
  const round = decodePolyline(encode([[51.29, -113.995], [51.43, -114.03]]));
  assert.deepEqual(round, [[51.29, -113.995], [51.43, -114.03]]);
});

test('reports match only their own highway', () => {
  const qe2 = corridorById('calgary-edmonton')!;
  // On the QEII near Red Deer.
  assert.ok(onCorridor(qe2, 'Highway 2', [[52.26, -113.82], [52.28, -113.8]]));
  // A crossing highway at the same spot is not the QEII.
  assert.equal(onCorridor(qe2, 'Highway 11', [[52.27, -113.81]]), null);
  // Highway 2 near Fort Macleod is the Lethbridge drive, not Edmonton.
  assert.equal(onCorridor(qe2, 'Highway 2', [[49.8, -113.42]]), null);
  assert.ok(onCorridor(corridorById('calgary-lethbridge')!, 'Highway 2', [[49.8, -113.42]]));
});

test('snapshot puts reports, closures and temperatures on the right routes', () => {
  const now = Date.UTC(2026, 11, 26, 3, 0);
  const s = now / 1000;
  const snap = buildHighwaysSnapshot({
    now,
    winterRoads: [
      { Id: 1, RoadwayName: 'Hwy 2', LocationDescription: 'Olds to Innisfail', 'Primary Condition': 'SNOW COVERED', 'Secondary Conditions': ['Drifting'], Visibility: 'Fair', EncodedPolyline: [encode([[51.8, -113.99], [52.0, -113.96]])], LastUpdated: s - 600 },
      { Id: 2, RoadwayName: 'Hwy 2', LocationDescription: 'Airdrie to Crossfield', 'Primary Condition': 'Bare Dry', 'Secondary Conditions': [], Visibility: 'Good', EncodedPolyline: [encode([[51.3, -113.995], [51.42, -114.03]])], LastUpdated: s - 600 },
      { Id: 3, RoadwayName: 'Hwy 1', LocationDescription: 'Canmore to Banff', 'Primary Condition': 'Partly Covered Snow', 'Secondary Conditions': [], Visibility: null, EncodedPolyline: [encode([[51.09, -115.36], [51.18, -115.57]])], LastUpdated: s - 600 },
      { Id: 4, RoadwayName: 'Hwy 11', LocationDescription: 'Red Deer east', 'Primary Condition': 'Ice Covered', EncodedPolyline: [encode([[52.27, -113.8], [52.27, -113.6]])], LastUpdated: s },
    ],
    events: [
      { ID: 10, RoadwayName: 'HWY-1', DirectionOfTravel: 'Westbound', Description: 'Collision near Exshaw. Right lane blocked.', EventType: 'accidentsAndIncidents', EventSubType: 'collision', IsFullClosure: false, Latitude: 51.06, Longitude: -115.2, StartDate: s - 1800, PlannedEndDate: null, LastUpdated: s - 300 },
      { ID: 11, RoadwayName: 'HWY-2', DirectionOfTravel: 'Northbound', Description: 'Roadwork', EventType: 'roadwork', EventSubType: 'constructionWork', IsFullClosure: false, Latitude: 52.5, Longitude: -113.72, StartDate: s - 86400 * 60, LastUpdated: s },
      { ID: 12, RoadwayName: 'HWY-2', Description: 'Old closure', EventType: 'closures', IsFullClosure: true, Latitude: 52.5, Longitude: -113.72, StartDate: s - 86400, PlannedEndDate: s - 3600, LastUpdated: s - 7200 },
    ],
    weather: [
      { Id: 20, Latitude: 52.03, Longitude: -113.955, LastUpdated: s - 600, AirTemperature: '-14.2', PavementTemperature: '-9.8', WindSpeed: '31' },
      { Id: 21, Latitude: 53.6, Longitude: -116.0, LastUpdated: s - 600, AirTemperature: '-20' },
    ],
  });

  const qe2 = snap['calgary-edmonton'];
  assert.deepEqual(qe2.segments.map(x => x.id), ['2', '1'], 'Calgary end first, Highway 11 left out');
  assert.equal(qe2.segments[1].condition, 'Snow Covered');
  assert.equal(qe2.level, 2);
  assert.equal(qe2.events.length, 0, 'plain roadwork and ended closures dropped');
  assert.equal(qe2.weather.length, 1);
  assert.equal(qe2.weather[0].air, -14.2);
  assert.match(corridorHeadline(corridorById('calgary-edmonton')!, qe2), /^Snow Covered near (Olds|Red Deer)/);

  const banff = snap['calgary-banff'];
  assert.equal(banff.segments.length, 1);
  assert.equal(banff.events.length, 1);
  assert.equal(banff.events[0].kind, 'collision');
  assert.equal(banff.level, 1);
  assert.equal(snap['calgary-medicine-hat'].segments.length, 0);
  assert.equal(snap['calgary-medicine-hat'].level, -1);
});

test('every route has a sane shape', () => {
  for (const c of CORRIDORS) {
    assert.ok(c.path.length >= 2, c.id);
    assert.equal(c.stops[0].at, 0, c.id);
    assert.equal(c.stops.at(-1)!.at, 1, c.id);
    for (const [lat, lng] of c.path) assert.ok(lat > 49 && lat < 54 && lng < -110 && lng > -119, c.id);
  }
});

test('real 511 shorthand and side roads (Dec 27 2026 feed)', () => {
  assert.equal(conditionLevel('Ptly Cvd Snw'), 1);
  assert.equal(conditionLevel('Cvd Snw'), 2);
  assert.equal(conditionLevel('Cvd Ice'), 2);
  assert.equal(conditionLevel('Bare Dry', ['Shoulder Ice/snow']), 0);
  assert.equal(conditionLevel('Bare Dry', ['Shoulder Ice/snow', 'Icy Sections']), 1);
  const ice = corridorById('icefields-parkway')!;
  assert.equal(onCorridor(ice, 'Toe of Athabasca Glacier Rd', [[52.21, -117.23]]), null);
  assert.ok(onCorridor(ice, 'Hwy 93 N', [[52.22, -117.22]]));
  const now = Date.UTC(2026, 11, 27, 12);
  const snap = buildHighwaysSnapshot({ now, winterRoads: [], weather: [], events: [
    { ID: 1, RoadwayName: 'HWY-40', Description: 'Seasonal Road Closure on HWY-40 Both Directions Near HWY-742. All lanes closed.', EventType: 'closures', IsFullClosure: true, Latitude: 50.7, Longitude: -115.08, StartDate: now / 1000 - 86400 * 20 },
    { ID: 2, RoadwayName: 'HWY-93', Description: 'General Information on HWY-93. Activities: Drive with caution', EventType: 'generalInfo', IsFullClosure: false, Latitude: 51.97, Longitude: -116.72, StartDate: now / 1000 - 3600 },
  ] });
  assert.equal(snap.kananaskis.events.length, 0);
  assert.equal(snap['icefields-parkway'].events.length, 0);
});

test('headline names what made the stretch a caution', () => {
  const c = corridorById('calgary-edmonton')!;
  const seg = (id: string, at: number) => ({ id, road: 'Hwy 2', where: '', condition: 'Bare Dry', secondary: ['Shoulder Ice/snow', 'Icy Sections'], level: 1 as const, at, updatedAt: 0 });
  assert.equal(corridorHeadline(c, { level: 1, segments: [seg('a', 0.05), seg('b', 0.06)], events: [], weather: [] }), 'Icy Sections near Airdrie');
});
