/**
 * Weather in emails (scripts/digest/paper/weather.ts + weatherRender.ts).
 * No network: every fetch is a stub, every payload a fixture in
 * tests/fixtures/weather: real Environment Canada answers from 2027-01-01
 * (GeoMet JSON and Datamart XML of the same issue, a Datamart folder
 * listing, the alerts feed), plus SAMPLE files that are labelled as such
 * (make-sample-week.py rebuilds the sample week from the real page).
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import * as wx from '../scripts/digest/paper/weather.js';
import * as wr from '../scripts/digest/paper/weatherRender.js';
import * as paper from '../scripts/digest/paper/index.js';
import { validateImages, pngSize } from '../scripts/digest/images.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const raw = (name: string): string => readFileSync(join(root, 'tests/fixtures/weather', name), 'utf8');
const fixture = (name: string): unknown => JSON.parse(raw(name));

/** Real GeoMet city page for Calgary, issued 2027-01-01 11:00 UTC (5 am Calgary). */
const REAL = fixture('eccc-citypage-ab-52-2027-01-01T1207Z.json');
/** The same issue as Datamart XML. */
const REAL_XML = raw('eccc-citypage-s0000047-2027-01-01T1206Z.xml');
/** Real Datamart folder listing (trimmed to Calgary and one neighbour). */
const LISTING = raw('dd-citypage-AB-12-listing-2027-01-01.html');
/** SAMPLE: the real GeoMet shape with made-up values, issued Mon Jan 11 2027 5 am. */
const WEEK = fixture('eccc-citypage-sample-week-2027-01-11.json');
const ALERTS_BBOX = fixture('eccc-alerts-calgary-bbox-2027-01-01.json');
const ALERTS_SAMPLE = fixture('eccc-alerts-sample-warning.json');

/** Monday Jan 11 2027, 9:00 am Calgary. */
const MON_9AM = Date.UTC(2027, 0, 11, 15);
/** Friday Jan 1 2027, 7:00 am Calgary (an hour after the real fixture was fetched). */
const FRI_REAL = Date.UTC(2027, 0, 1, 13);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const week = () => wx.parseCityPageJson(WEEK, { now: MON_9AM }) as wx.WeekForecast;
const data = (extra: Partial<wx.WeatherData> = {}): wx.WeatherData => ({ forecast: week(), warnings: [], normals: { high: -3, low: -15 }, ...extra });
const EVIL = `<script>alert("x")</script>&'"`;
type Page = { id: string; properties: { forecastGroup: { timestamp: { en: string }; forecasts: Record<string, any>[] }; lastUpdated: string } };
const page = (): Page => clone(REAL) as Page;
const okJson = (body: unknown) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body });
const okText = (body: string, type = 'text/xml') => ({ ok: true, status: 200, headers: { get: () => type }, json: async () => { throw new Error('not json'); }, text: async () => body });
const status = (code: number) => ({ ok: false, status: code, headers: { get: () => null }, json: async () => ({}) });

/** The hard design rules, on rendered HTML or text. */
function assertHouseRules(out: string) {
  assert.doesNotMatch(out, /[\u2014\u2013]/, 'no accent dashes');
  assert.doesNotMatch(out, /text-transform:\s*uppercase/i, 'no tracked caps');
  assert.doesNotMatch(out, /letter-spacing:\s*[1-9]/, 'no positive tracking');
  assert.doesNotMatch(out, /gradient|box-shadow/i);
  assert.doesNotMatch(out, /src="https?:/i, 'cid images only');
  assert.doesNotMatch(out, /Conditions/, 'never "Conditions" next to real weather');
  assert.doesNotMatch(out, /Open-Meteo/, 'the email forecast is Environment Canada only');
  const text = out.replace(/<[^>]*>/g, ' ');
  assert.doesNotMatch(text, /(^|[\s(:,])-\d/, 'real minus signs only in words');
}

describe('ECCC city page: GeoMet JSON (the real 2027-01-01 answer)', () => {
  const f = wx.parseCityPageJson(REAL, { now: FRI_REAL })!;

  it('reads seven days, each a day period paired with the night after it', () => {
    assert.ok(f);
    assert.equal(f.source, 'eccc');
    assert.equal(f.issuedAt, Date.UTC(2027, 0, 1, 11));
    assert.deepEqual(f.days.map((d) => `${d.weekday} ${d.date} ${d.high}/${d.low}`), [
      'Fri 2027-01-01 -2/-11', 'Sat 2027-01-02 -6/-9', 'Sun 2027-01-03 -6/-8', 'Mon 2027-01-04 -6/-11',
      'Tue 2027-01-05 -5/-4', 'Wed 2027-01-06 7/-1', 'Thu 2027-01-07 4/null',
    ]);
    assert.equal(f.periods.length, 13);
    assert.equal(f.periods[1].name, 'Tonight');
    assert.equal(f.periods[1].part, 'night');
    assert.equal(f.days[0].night?.name, 'Tonight');
  });

  it('keeps a warming night above the high, and the last day without a night', () => {
    const tue = f.days[4];
    assert.ok((tue.low as number) > tue.high, 'Tuesday night -4 is warmer than Tuesday -5');
    assert.equal(f.days[6].low, null);
    assert.equal(f.days[6].night, null);
  });

  it("uses ECCC's own words, icons mapped to our glyphs", () => {
    assert.deepEqual(f.days[0].sky, { word: 'Mainly sunny', glyph: 'partsun', precip: null });
    assert.deepEqual(f.days[1].sky, { word: 'Snow', glyph: 'snow', precip: 'snow' });
    assert.equal(f.days[2].sky.word, 'A mix of sun and cloud');
    assert.equal(f.days[0].night?.sky.word, 'A few clouds');
    assert.equal(f.days[0].night?.sky.glyph, 'cloud', 'no sun at night');
  });

  it('POP from the words (the JSON drops the field), snow, wind chill, winds', () => {
    assert.equal(f.days[3].precipChance, 40, '"A mix of sun and cloud with 40 percent chance of flurries"');
    assert.equal(f.days[2].night?.precipChance, 40);
    assert.equal(f.days[0].precipChance, null);
    assert.equal(f.days[1].snowCm, 3, 'accumulation amount');
    assert.equal(f.days[0].windChillDay, -14);
    assert.equal(f.days[0].windChillNight, -16, '"minus 9 this evening and minus 16 overnight": the coldest, from the words');
    assert.equal(f.days[0].gustMax, 40);
    assert.equal(f.days[0].windDir, 270, 'bearing 27 is in tens of degrees');
  });

  it('sunrise and sunset: ECCC for its own date, sky.ts for the rest', () => {
    assert.equal(f.days[0].sunrise, Date.UTC(2027, 0, 1, 15, 40));
    assert.equal(f.days[0].sunset, Date.UTC(2027, 0, 1, 23, 40));
    const sat = f.days[1].sunset as number;
    assert.ok(Math.abs(sat - Date.UTC(2027, 0, 2, 23, 42)) <= 3 * 60_000, new Date(sat).toISOString());
  });

  it('the 24 hourly rows, Calgary clock, night words at night', () => {
    assert.equal(f.hours.length, 24);
    assert.equal(f.hours[0].at, Date.UTC(2027, 0, 1, 13));
    assert.equal(f.hours[0].hour, 7);
    assert.equal(f.hours[0].temp, -7);
    assert.equal(f.hours[0].windChill, -13);
    assert.equal(f.hours[0].sky?.word, 'Partly cloudy');
    assert.equal(f.hours[6].sky?.glyph, 'sun', '1 pm, sunny');
    assert.equal(f.hours[11].sky?.glyph, 'cloud', '6 pm: after sunset, no sun');
    assert.equal(f.hours[0].precipChance, 0);
  });

  it('normals from the same page', () => {
    assert.deepEqual(wx.parseEcccNormals(REAL), { high: -3, low: -15 });
    assert.equal(wx.parseEcccNormals({}), null);
  });
});

describe('ECCC city page: Datamart XML', () => {
  it('the XML of the same issue gives exactly the same forecast and normals as the JSON', () => {
    const fromXml = wx.parseCityPageXml(REAL_XML, { now: FRI_REAL });
    const fromJson = wx.parseCityPageJson(REAL, { now: FRI_REAL });
    assert.ok(fromXml);
    assert.deepEqual(fromXml, fromJson);
    assert.deepEqual(wx.cityPageNormals(wx.readCityPageXml(REAL_XML)), { high: -3, low: -15 });
  });
  it('reads the stated POP field when the XML has one', () => {
    const raw = wx.readCityPageXml(REAL_XML)!;
    assert.equal(raw.periods[5].pop, '40');
    assert.equal(raw.periods[0].pop, '');
  });
  it('refuses junk and other sites', () => {
    assert.equal(wx.parseCityPageXml('<html>no</html>', { now: FRI_REAL }), null);
    assert.equal(wx.parseCityPageXml(null, { now: FRI_REAL }), null);
    assert.equal(wx.parseCityPageXml(REAL_XML.replace('code="s0000047"', 'code="s0000045"'), { now: FRI_REAL }), null);
  });
  it('decodes entities and strips markup in the words', () => {
    const x = REAL_XML.replace('<textSummary>Mainly sunny</textSummary>', '<textSummary>Sun &amp; cloud &lt;b&gt;</textSummary>');
    assert.equal(wx.parseCityPageXml(x, { now: FRI_REAL })!.days[0].sky.word, 'Sun & cloud <b>');
  });
  it('finds the newest English Calgary file in a folder listing', () => {
    assert.equal(wx.latestDatamartFile(LISTING), '20270101T120602.674Z_MSC_CitypageWeather_s0000047_en.xml');
    assert.equal(wx.latestDatamartFile('<html>nothing</html>'), null);
    assert.equal(wx.latestDatamartFile(null), null);
    assert.equal(wx.datamartHourUrl(9), 'https://dd.weather.gc.ca/today/citypage_weather/AB/09/');
  });
});

describe('ECCC city page: validation', () => {
  it('refuses a stale page (GeoMet has served weeks-old pages for some cities) and one from the future', () => {
    assert.equal(wx.parseCityPageJson(REAL, { now: Date.UTC(2027, 0, 2, 6) }), null, '19 h after issue');
    assert.ok(wx.parseCityPageJson(REAL, { now: Date.UTC(2027, 0, 2, 4) }), '17 h after issue is still fine');
    assert.equal(wx.parseCityPageJson(REAL, { now: Date.UTC(2027, 0, 1, 9) }), null, 'issued 2 h in the future');
  });
  it('refuses another city, junk and non-objects', () => {
    const p = page(); p.id = 'ab-50';
    assert.equal(wx.parseCityPageJson(p, { now: FRI_REAL }), null);
    assert.equal(wx.parseCityPageJson(null, { now: FRI_REAL }), null);
    assert.equal(wx.parseCityPageJson('<html>', { now: FRI_REAL }), null);
    assert.equal(wx.parseCityPageJson({ id: 'ab-52', properties: {} }, { now: FRI_REAL }), null);
  });
  it('refuses periods out of order or with a label it cannot date', () => {
    const p = page();
    [p.properties.forecastGroup.forecasts[2], p.properties.forecastGroup.forecasts[4]] = [p.properties.forecastGroup.forecasts[4], p.properties.forecastGroup.forecasts[2]];
    assert.equal(wx.parseCityPageJson(p, { now: FRI_REAL }), null);
    const q = page();
    q.properties.forecastGroup.forecasts[3].period.value.en = 'Later';
    assert.equal(wx.parseCityPageJson(q, { now: FRI_REAL }), null);
  });
  it('drops a period it cannot read, and the whole forecast under 5 days', () => {
    const p = page();
    p.properties.forecastGroup.forecasts[2].temperatures.temperature[0].value.en = 99; // Saturday: out of range
    const f = wx.parseCityPageJson(p, { now: FRI_REAL })!;
    assert.deepEqual(f.days.map((d) => d.weekday), ['Fri', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'], 'a gap, never a shift');
    assert.equal(f.periods.find((x) => x.name === 'Saturday night')?.temp, -9, 'its night survives');
    for (const i of [4, 6, 8]) p.properties.forecastGroup.forecasts[i].abbreviatedForecast.textSummary.en = '   ';
    assert.equal(wx.parseCityPageJson(p, { now: FRI_REAL }), null);
  });
  it('an afternoon page that starts with Tonight: today has no day, the week starts tomorrow', () => {
    const p = page();
    p.properties.forecastGroup.forecasts.shift();
    p.properties.forecastGroup.timestamp.en = '2027-01-01T22:00:00Z';
    const at = Date.UTC(2027, 0, 1, 23);
    const f = wx.parseCityPageJson(p, { now: at })!;
    assert.equal(f.days[0].date, '2027-01-02');
    assert.equal(f.periods[0].name, 'Tonight');
    assert.equal(f.periods[0].date, '2027-01-01');
    assert.equal(wr.renderWeatherText('notice', { ...wx.NO_WEATHER, forecast: f }, { slot: 'caption', now: at }), 'Tonight in Calgary: low \u221211, a few clouds (Environment Canada).');
  });
  it('rounds to whole degrees and never prints -0', () => {
    const p = page();
    p.properties.forecastGroup.forecasts[0].temperatures.temperature[0].value.en = -0.4;
    const f = wx.parseCityPageJson(p, { now: FRI_REAL })!;
    assert.equal(Object.is(f.days[0].high, -0), false);
    assert.equal(f.days[0].high, 0);
    assert.equal(wr.temp(-0), '0');
    assert.equal(wr.temp(-14), '\u221214');
  });
});

describe('ECCC icon codes and words', () => {
  it('maps icons to glyphs, mixed and unknown icons by the words, then the temperature', () => {
    assert.equal(wx.skyFromEccc('Sunny', 0)?.glyph, 'sun');
    assert.equal(wx.skyFromEccc('Sunny', 0, { night: true })?.glyph, 'cloud');
    assert.equal(wx.skyFromEccc('Clear', 30)?.glyph, 'cloud');
    assert.equal(wx.skyFromEccc('Chance of flurries', 8)?.precip, 'snow');
    assert.equal(wx.skyFromEccc('Rain', 12)?.glyph, 'rain');
    assert.equal(wx.skyFromEccc('Rain or snow', 15, { temp: -2 })?.glyph, 'snow');
    assert.equal(wx.skyFromEccc('Rain or snow', 15, { temp: 3 })?.glyph, 'rain');
    assert.equal(wx.skyFromEccc('Chance of flurries or rain showers', 7, { temp: 4 })?.glyph, 'rain');
    assert.equal(wx.skyFromEccc('Periods of snow', null)?.glyph, 'snow');
    assert.equal(wx.skyFromEccc('Windy', 43)?.glyph, 'wind');
    assert.equal(wx.skyFromEccc('Something new', 99)?.glyph, 'cloud');
    assert.equal(wx.skyFromEccc('  ', 1), null);
    assert.equal(wx.skyFromEccc('mainly\nsunny', 1)?.word, 'Mainly sunny');
  });
  it('every documented icon gives an existing glyph, and night never gets the sun', () => {
    for (const code of wx.ECCC_ICON_CODES) {
      for (const night of [false, true]) {
        const s = wx.skyFromEccc('Words', code, { night })!;
        assert.ok(wr.GLYPH_KEYS.includes(s.glyph), `${code}`);
        assert.notEqual(s.glyph, 'chinook', 'chinook is only ever the warm-up callout');
        if (night) assert.ok(s.glyph !== 'sun' && s.glyph !== 'partsun', `${code} at night`);
      }
    }
  });
});

describe('Calgary clock and day selection', () => {
  it('uses the Calgary date, not UTC, late on Sunday', () => {
    const lateSunday = Date.UTC(2027, 0, 11, 3, 30);
    assert.equal(wx.calgaryDate(lateSunday), '2027-01-10');
    assert.equal(wx.weekdayOf(wx.calgaryDate(lateSunday)), 'Sun');
    assert.deepEqual(wx.calgaryClock(lateSunday), { hour: 21, minute: 30 });
  });

  it('weekend from Friday morning is what is left of it; from Saturday, Sat and Sun', () => {
    const f = wx.parseCityPageJson(REAL, { now: FRI_REAL })!;
    assert.deepEqual(wx.weekendDays(f, FRI_REAL).map((d) => `${d.weekday} ${d.date}`), ['Fri 2027-01-01', 'Sat 2027-01-02', 'Sun 2027-01-03']);
    assert.deepEqual(wx.weekendDays(f, Date.UTC(2027, 0, 2, 18)).map((d) => d.weekday), ['Sat', 'Sun']);
    assert.deepEqual(wx.weekendDays(f, Date.UTC(2027, 0, 4, 3, 30)).map((d) => d.date), ['2027-01-03'], 'late Sunday (UTC Monday)');
  });

  it('week ahead from the Monday 9 am run is Mon to Sun; Sunday has no low', () => {
    const ahead = wx.weekAheadDays(week(), MON_9AM);
    assert.deepEqual(ahead.map((d) => d.weekday), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    assert.equal(ahead[0].date, '2027-01-11');
    assert.equal(ahead[6].low, null);
  });

  it('per-event lookup: the hour inside 24 hours, else the day or night period', () => {
    const f = week();
    const tonight = wx.forecastForEvent(f, Date.UTC(2027, 0, 12, 1, 30))!; // Mon 7:30 pm
    assert.equal(tonight.hour?.at, Date.UTC(2027, 0, 12, 2), '7:30 rounds to the 8 pm row');
    assert.equal(tonight.period?.name, 'Tonight');
    const fri = wx.forecastForEvent(f, Date.UTC(2027, 0, 16, 1, 30))!; // Fri 7:30 pm
    assert.equal(fri.hour, null);
    assert.equal(fri.period?.name, 'Friday night');
    assert.equal(fri.afterSunset, true);
    const satNoon = wx.forecastForEvent(f, Date.UTC(2027, 0, 16, 18))!;
    assert.equal(satNoon.period?.name, 'Saturday');
    assert.equal(satNoon.afterSunset, false);
    const smallHours = wx.forecastForEvent(f, Date.UTC(2027, 0, 16, 7, 30))!; // Sat 1:30 am
    assert.equal(smallHours.period?.name, 'Friday night', 'the small hours belong to the night before');
    const sunNight = wx.forecastForEvent(f, Date.UTC(2027, 0, 18, 2)); // Sun 8 pm: the page ends on Sunday's day
    assert.equal(sunNight, null);
    assert.equal(wx.forecastForEvent(f, Date.UTC(2027, 1, 1)), null);
    assert.equal(wx.forecastForEvent(null, Date.UTC(2027, 0, 16, 1, 30)), null);
  });
});

describe('fetching and the per-run cache', () => {
  it('one GeoMet request serves every reader (forecast and normals), plus one for warnings', async () => {
    const urls: string[] = [];
    const stub: wx.Fetcher = async (url) => { urls.push(url); return okJson(url.includes('weather-alerts') ? ALERTS_SAMPLE : WEEK); };
    const run = wx.createWeatherRun({ now: MON_9AM, fetch: stub });
    const results = await Promise.all(Array.from({ length: 50 }, () => run.data()));
    assert.equal(run.requests, 2);
    assert.deepEqual(urls.sort(), [
      'https://api.weather.gc.ca/collections/citypageweather-realtime/items/ab-52?f=json',
      'https://api.weather.gc.ca/collections/weather-alerts/items?f=json&feature_id=fea1-1961&limit=50',
    ]);
    assert.equal(run.via, 'geomet');
    assert.ok(results.every((r) => r.forecast === results[0].forecast));
    assert.equal(results[0].warnings?.[0].name, 'Extreme cold warning');
    assert.deepEqual(results[0].normals, { high: -3, low: -15 });
  });

  it('falls back to the Datamart XML when GeoMet is down, trying the hour before when this one is empty', async () => {
    const urls: string[] = [];
    const stub: wx.Fetcher = async (url) => {
      urls.push(url);
      if (url.includes('citypageweather-realtime')) return status(503);
      if (url.includes('weather-alerts')) return okJson({ type: 'FeatureCollection', features: [] });
      if (url.endsWith('/AB/13/')) return status(404);
      if (url.endsWith('/AB/12/')) return okText(LISTING, 'text/html;charset=UTF-8');
      if (url.endsWith('20270101T120602.674Z_MSC_CitypageWeather_s0000047_en.xml')) return okText(REAL_XML);
      return status(404);
    };
    const run = wx.createWeatherRun({ now: FRI_REAL, fetch: stub, backoffMs: 0 });
    const d = await run.data();
    assert.equal(run.via, 'datamart');
    assert.deepEqual(d.forecast, { ...wx.parseCityPageJson(REAL, { now: FRI_REAL })! });
    assert.deepEqual(d.normals, { high: -3, low: -15 });
    assert.equal(urls.filter((u) => u.includes('citypageweather-realtime')).length, 2, 'one try + one retry');
    assert.ok(urls.includes('https://dd.weather.gc.ca/today/citypage_weather/AB/13/'));
    assert.ok(urls.includes('https://dd.weather.gc.ca/today/citypage_weather/AB/12/20270101T120602.674Z_MSC_CitypageWeather_s0000047_en.xml'));
  });

  it('also falls back when GeoMet answers a stale page', async () => {
    const stale = page(); stale.properties.forecastGroup.timestamp.en = '2026-12-09T11:00:00Z';
    const stub: wx.Fetcher = async (url) => (url.includes('citypageweather-realtime') ? okJson(stale)
      : url.endsWith('/AB/13/') ? okText(LISTING, 'text/html') : url.endsWith('.xml') ? okText(REAL_XML) : status(404));
    const run = wx.createWeatherRun({ now: FRI_REAL, fetch: stub, backoffMs: 0 });
    assert.ok(await run.forecast());
    assert.equal(run.via, 'datamart');
  });

  it('everything down: no weather, a bounded number of requests, once per run', async () => {
    let calls = 0;
    const down: wx.Fetcher = async () => { calls++; return status(503); };
    const run = wx.createWeatherRun({ now: FRI_REAL, fetch: down, backoffMs: 0 });
    assert.deepEqual(await run.data(), wx.NO_WEATHER);
    assert.deepEqual(await run.data(), wx.NO_WEATHER);
    // GeoMet 2, Datamart hours 13, 12, 11 once each, alerts 2.
    assert.equal(calls, 7);
  });

  it('does not retry a 4xx, does retry a 429, and survives a throwing fetch, a timeout and the wrong type', async () => {
    let n = 0;
    const s404: wx.Fetcher = async () => { n++; return status(404); };
    assert.equal(await wx.getJson('https://api.weather.gc.ca/x', { fetch: s404, backoffMs: 0 }), null);
    assert.equal(n, 1);
    n = 0;
    const s429: wx.Fetcher = async () => { n++; return n === 1 ? status(429) : okJson({ fine: true }); };
    assert.deepEqual(await wx.getJson('https://api.weather.gc.ca/x', { fetch: s429, backoffMs: 0 }), { fine: true });
    const boom: wx.Fetcher = async () => { throw new Error('ECONNRESET'); };
    assert.equal(await wx.getJson('https://api.weather.gc.ca/x', { fetch: boom, backoffMs: 0 }), null);
    assert.equal(await wx.getText('https://dd.weather.gc.ca/x', { fetch: boom, backoffMs: 0 }), null);
    const hang: wx.Fetcher = (_url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
    const t0 = Date.now();
    assert.equal(await wx.getJson('https://api.weather.gc.ca/x', { fetch: hang, timeoutMs: 50, retries: 0 }), null);
    assert.ok(Date.now() - t0 < 2000);
    const html: wx.Fetcher = async () => okText('<html>', 'text/html');
    assert.equal(await wx.getJson('https://api.weather.gc.ca/x', { fetch: html }), null);
    assert.equal(await wx.getText('https://dd.weather.gc.ca/x', { fetch: async () => okJson({}) }), null);
  });

  it('enabled:false makes no request at all', async () => {
    let n = 0;
    const run = wx.createWeatherRun({ now: MON_9AM, enabled: false, fetch: async () => { n++; throw new Error('no'); } });
    assert.deepEqual(await run.data(), wx.NO_WEATHER);
    assert.equal(n, 0);
  });
});

describe('ECCC warnings', () => {
  it('keeps only the City of Calgary zone (the bbox fixture is Rocky View fog)', () => {
    assert.deepEqual(wx.parseEcccAlerts(ALERTS_BBOX, { now: FRI_REAL }), []);
  });
  it('drops ended and expired, orders warning before advisory, sentence case', () => {
    const list = wx.parseEcccAlerts(ALERTS_SAMPLE, { now: MON_9AM })!;
    assert.deepEqual(list.map((w) => `${w.type}:${w.name}`), ['warning:Extreme cold warning', 'advisory:Fog advisory']);
    assert.equal(wx.majorWarnings(list).length, 1);
    assert.equal(wx.blockWarnings(list).length, 2);
    assert.deepEqual(wx.parseEcccAlerts(ALERTS_SAMPLE, { now: Date.UTC(2027, 0, 14) }), []);
  });
  it('null for junk', () => {
    assert.equal(wx.parseEcccAlerts({ type: 'x' }, { now: MON_9AM }), null);
    assert.equal(wx.parseEcccAlerts(null, { now: MON_9AM }), null);
  });
});

describe('week facts (generated copy)', () => {
  it('sample week: cold night first, then the west-wind warm-up', () => {
    const facts = wr.weekFacts(wx.weekAheadDays(week(), MON_9AM));
    assert.deepEqual(facts.map((f) => f.kind), ['cold', 'warm']);
    assert.equal(wr.sentence(facts[0]), 'Coldest Wednesday night: low \u221224, wind chill \u221231.');
    assert.equal(facts[0].parts[1], '\u221224');
    assert.equal(wr.sentence(facts[1]), 'Warming to 2 on Friday, 11 degrees warmer than Thursday, with west winds.');
  });
  it('a cold day by wind chill alone says so', () => {
    const days = wx.weekAheadDays(week(), MON_9AM).map((d) => ({ ...d, low: d.low === null ? null : Math.max(d.low, -15), windChillNight: null, windChillDay: d.weekday === 'Tue' ? -28 : null }));
    const facts = wr.weekFacts(days);
    assert.equal(wr.sentence(facts[0]), 'Coldest Tuesday: wind chill \u221228.');
  });
  it('never says chinook, and the real week gets the range line with its snow day', () => {
    const f = wx.parseCityPageJson(REAL, { now: FRI_REAL })!;
    const facts = wr.weekFacts(f.days);
    assert.deepEqual(facts.map((x) => x.kind), ['range']);
    assert.equal(wr.sentence(facts[0]), 'Highs \u22126 to 7 all week, snow Saturday.');
    for (const x of [...facts, ...wr.weekFacts(week().days)]) assert.doesNotMatch(wr.sentence(x), /chinook/i);
  });
});

describe('renderWeather', () => {
  it('record week block: rows, highlight, source, licence, one h2, house rules', () => {
    const html = wr.renderWeather('safety', data(), { slot: 'week', now: MON_9AM });
    assert.match(html, /<h2[^>]*>The week ahead<\/h2>/);
    assert.match(html, /Weather in Calgary · Mon, Jan 11 to Sun, Jan 17 · Forecast as of 5:00 am/, 'stamped with the ECCC issue time');
    assert.equal((html.match(/class="wx-row"/g) ?? []).length, 8, 'header + 7 days');
    assert.match(html, /Coldest Wednesday night: low <span class="cw-hl"[^>]*>\u221224<\/span>, wind chill \u221231\./);
    assert.match(html, />Warm-up<\/span>/);
    assert.match(html, /High \u221215, low \u221224/, '200% zoom text');
    assert.match(html, />High \u22121<\/div>/, 'Sunday: the page ends on a day, so no low');
    assert.match(html, /Normal for mid-January: high \u22123, low \u221215\. Temperatures in °C\. Lows are overnight\. Forecast: Environment Canada\. Contains information licensed under the Open Government Licence - Canada\./);
    assert.match(html, /aria-hidden="true" style="width:40%/);
    assert.match(html, /about 4&nbsp;cm/);
    assert.match(html, /Snow, 70&nbsp;%/);
    assert.match(html, /wind chill \u221231/);
    assert.match(html, /id="weather"/);
    assertHouseRules(html);
  });

  it('a warming night (low above the high) still draws a sane bar, and prints both numbers as given', () => {
    const f = week();
    const warm = { ...f, days: f.days.map((d) => (d.weekday === 'Tue' ? { ...d, low: d.high + 3 } : d)) };
    const html = wr.renderWeather('safety', { forecast: warm, warnings: [], normals: null }, { slot: 'week', now: MON_9AM });
    assert.match(html, /High \u221212, low \u22129/);
    assert.doesNotMatch(html, /width="-|width:-/, 'no negative widths');
    for (const m of html.matchAll(/class="wx-(?:fill|track)" height="8" width="(\d+)%"/g)) assert.ok(Number(m[1]) >= 0 && Number(m[1]) <= 100);
  });

  it('quiet week and blend: one fact, no callout box, blend stamped with the weekday', () => {
    const quiet = wr.renderWeather('safety', data(), { slot: 'week', now: MON_9AM, quiet: true });
    assert.doesNotMatch(quiet, /Warm-up/);
    const blend = wr.renderWeather('both', data(), { slot: 'week', now: MON_9AM });
    assert.doesNotMatch(blend, /Warm-up/);
    assert.match(blend, /Forecast as of Monday 5 am/);
  });

  it('shows an ECCC warning row at the top, escaped', () => {
    const w: wx.WeatherWarning = { id: 'x', name: `Extreme cold warning ${EVIL}`, type: 'warning', issued: Date.UTC(2027, 0, 11, 10, 12), expires: Date.UTC(2027, 0, 13, 17), risk: 'orange', zone: wx.ECCC_CALGARY_ZONE };
    const html = wr.renderWeather('safety', data({ warnings: [w] }), { slot: 'week', now: MON_9AM });
    assert.match(html, /in effect for Calgary, until Wed 11 am\./);
    assert.match(html, /Issued Mon 4:12 am\./);
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&#39;&quot;'));
    assert.ok(html.indexOf('Environment Canada</span>') < html.indexOf('Coldest Wednesday'));
  });

  it('ECCC words are escaped wherever they print', () => {
    const f = week();
    const evil = { ...f, days: f.days.map((d) => ({ ...d, sky: { ...d.sky, word: EVIL } })), periods: f.periods.map((p) => ({ ...p, sky: { ...p.sky, word: EVIL } })) };
    const d = { forecast: evil, warnings: [], normals: null };
    const outs = [
      wr.renderWeather('safety', d, { slot: 'week', now: MON_9AM }),
      wr.renderWeather('events', d, { slot: 'planner-day', date: '2027-01-16' }),
      wr.renderWeather('both', d, { slot: 'weekend-row', now: MON_9AM, card: { title: EVIL } }),
      wr.renderWeather('events', d, { slot: 'pick', pick: { start: Date.UTC(2027, 0, 16, 1, 30) }, style: 'pill' }),
      wr.renderWeather('events', d, { slot: 'pick', pick: { start: Date.UTC(2027, 0, 16, 1, 30) }, style: 'line' }),
      wr.renderWeather('safety', d, { slot: 'caption', now: MON_9AM }),
    ];
    for (const html of outs) {
      assert.ok(html.length > 0);
      assert.ok(!html.includes('<script>'), html.slice(0, 80));
    }
  });

  it('source line without normals', () => {
    const html = wr.renderWeather('safety', data({ warnings: null, normals: null }), { slot: 'week', now: MON_9AM });
    assert.match(html, />Temperatures in °C\. Lows are overnight\. Forecast: Environment Canada\. Contains information licensed under the Open Government Licence - Canada\.<\/div>/);
    assert.doesNotMatch(html, /Normal for/);
  });

  it('returns empty for every slot when data is missing or failed', () => {
    const slots: [paper.Register, wr.WeatherSlot][] = [
      ['safety', { slot: 'week', now: MON_9AM }],
      ['both', { slot: 'week', now: MON_9AM }],
      ['both', { slot: 'weekend-row', now: MON_9AM }],
      ['both', { slot: 'weekend-row', now: MON_9AM, card: { title: 'The weekend ahead' } }],
      ['events', { slot: 'planner-day', date: '2027-01-16' }],
      ['events', { slot: 'pick', pick: { start: Date.UTC(2027, 0, 17, 2, 30), tags: ['outdoor'] }, style: 'pill' }],
      ['notice', { slot: 'caption', now: MON_9AM }],
      ['stoppress', { slot: 'alert' }],
      ['stoppress', { slot: 'alert', inner: true }],
    ];
    for (const d of [null, undefined, wx.NO_WEATHER]) {
      for (const [register, opts] of slots) {
        assert.equal(wr.renderWeather(register, d, opts), '', `${opts.slot} html`);
        assert.equal(wr.renderWeatherText(register, d, opts), '', `${opts.slot} text`);
      }
    }
  });

  it('drops the week block when fewer than 5 days of the week are covered', () => {
    const lateInRange = Date.UTC(2027, 0, 14, 15); // Thursday: next week is beyond the page
    assert.equal(wr.renderWeather('safety', data(), { slot: 'week', now: lateInRange }), '');
  });

  it('slot/register mismatch renders nothing', () => {
    assert.equal(wr.renderWeather('notice', data(), { slot: 'week', now: MON_9AM }), '');
    assert.equal(wr.renderWeather('events', data(), { slot: 'alert' }), '');
    assert.equal(wr.renderWeather('stoppress', data(), { slot: 'caption', now: MON_9AM }), '');
    assert.equal(wr.renderWeather('events', data(), { slot: 'weekend-row', now: MON_9AM }), '');
  });

  it('planner day head and its injection into the kit planner', () => {
    const d = data();
    const frag = wr.renderWeather('events', d, { slot: 'planner-day', date: '2027-01-12' });
    assert.match(frag, /\u221212<\/span>/);
    assert.match(frag, /Low \u221221<br>Snow, 70&nbsp;%/);
    assert.match(frag, /About 4&nbsp;cm/);
    assert.match(frag, /cid:cw-wx-colour-snow/);
    assert.doesNotMatch(wr.renderWeather('events', d, { slot: 'planner-day', date: '2027-01-17' }), /Low/, 'Sunday has no low');
    const planner = paper.weekendPlanner([
      { day: 'Fri', date: 'Jan 15', entries: [] },
      { day: 'Sat', date: 'Jan 16', entries: [] },
      { day: 'Sun', date: 'Jan 17', entries: [] },
    ]);
    const thu = Date.UTC(2027, 0, 14, 15);
    const out = wr.injectPlannerWeather(planner, d, wr.plannerDates(d, thu));
    assert.equal((out.match(/cw-wx-colour-/g) ?? []).length, 3);
    assert.ok(out.indexOf('Jan 15') < out.indexOf('Low \u22126'));
    assert.equal(wr.injectPlannerWeather(planner, wx.NO_WEATHER, {}), planner);
  });

  it('per-pick line: outdoor, outdoor market or after sunset; period forecast past 24 hours, the hour inside it', () => {
    const d = data();
    const sunAfternoonIndoor = { start: Date.UTC(2027, 0, 17, 20), tags: ['indoor'] }; // Sun 2 pm
    const sunAfternoonOutdoor = { start: Date.UTC(2027, 0, 17, 20), tags: ['Outdoors'] };
    const market = { start: Date.UTC(2027, 0, 16, 17), outdoorMarket: true }; // Sat 11 am
    const evening = { start: Date.UTC(2027, 0, 16, 1, 30) }; // Fri 7:30 pm
    const canmore = { start: Date.UTC(2027, 0, 16, 1, 30), outsideCity: true };
    const tonight = { start: Date.UTC(2027, 0, 12, 1) }; // Mon 7 pm: inside the 24 hourly rows
    assert.equal(wr.renderWeather('events', d, { slot: 'pick', pick: sunAfternoonIndoor }), '');
    assert.match(wr.renderWeather('events', d, { slot: 'pick', pick: sunAfternoonOutdoor }), />Sunday: high \u22121<br><span style="font-weight:600">Chance of flurries, 40&nbsp;%<\/span>/);
    assert.match(wr.renderWeather('events', d, { slot: 'pick', pick: market }), />Saturday: high 4<br><span style="font-weight:600">Mainly sunny<\/span>/);
    const line = wr.renderWeather('events', d, { slot: 'pick', pick: evening, style: 'line' });
    assert.match(line, />Friday night: low \u22126<br><span style="font-weight:600">A few clouds<\/span><\/td>/);
    assert.equal(wr.renderWeather('events', d, { slot: 'pick', pick: canmore }), '');
    assert.match(wr.renderWeather('events', d, { slot: 'pick', pick: tonight, style: 'line' }), />\u221212 at 7 pm<br><span style="font-weight:600">Wind chill \u221218<\/span>/);
    assert.equal(wr.renderWeatherText('events', d, { slot: 'pick', pick: tonight }), '\u221212 at 7 pm, wind chill \u221218.');
    assert.equal(wr.renderWeatherText('events', d, { slot: 'pick', pick: sunAfternoonOutdoor }), 'Sunday: high \u22121, chance of flurries, 40 per cent.');
    assertHouseRules(line);
  });

  it('dress warm at most once, only when the wind chill (or temperature) is -15 or colder', () => {
    const d = data();
    const picks = [
      { start: Date.UTC(2027, 0, 16, 1, 30), going: true }, // Fri 7:30 pm, mild night
      { start: Date.UTC(2027, 0, 14, 1, 30), hero: true }, // Wed 7:30 pm: the cold night
      { start: Date.UTC(2027, 0, 14, 3), going: true }, // Wed 9 pm, also cold: still only one line
    ];
    const at = wx.dressWarmIndex(d.forecast, picks);
    assert.equal(at, 1);
    const pill = wr.renderWeather('events', d, { slot: 'pick', pick: picks[1], style: 'pill', dress: true, dressNoun: 'show' });
    assert.match(pill, /<strong>Dress warm for the 7:30 show\.<\/strong><br>Wednesday night: low \u221224, clear, wind chill \u221231\./);
    const mild = wr.renderWeather('events', d, { slot: 'pick', pick: picks[0], style: 'pill', dress: true });
    assert.doesNotMatch(mild, /Dress warm/);
    assert.match(mild, /<strong>Friday night: low \u22126<\/strong>, a few clouds\./);
    assert.equal(wr.renderWeatherText('events', d, { slot: 'pick', pick: picks[1], style: 'pill', dress: true }), 'Dress warm for 7:30 pm. Wednesday night: low \u221224, clear, wind chill \u221231.');
  });

  it('indoor chip only from tags', () => {
    assert.match(wr.renderWeather('events', null, { slot: 'indoor-chip', tags: ['Indoor'] }), />Indoor<\/span>/);
    assert.equal(wr.renderWeather('events', null, { slot: 'indoor-chip', tags: ['heated tent'] }), '');
    assert.equal(wr.renderWeather('events', null, { slot: 'indoor-chip' }), '');
  });

  it('blend weekend row: Fri, Sat, Sun of the Monday page, stamped; as a card it has a heading and the credit', () => {
    const html = wr.renderWeather('both', data(), { slot: 'weekend-row', now: MON_9AM });
    assert.match(html, /Forecast for those days, as of Monday 5 am/);
    assert.equal((html.match(/cw-wx-colour-/g) ?? []).length, 3);
    assert.match(html, /Friday, high <\/span><span[^>]*>2<\/span>/);
    assert.doesNotMatch(html, /role="heading"/);
    const card = wr.renderWeather('both', data(), { slot: 'weekend-row', now: MON_9AM, card: { title: 'The weekend ahead' } });
    assert.match(card, /bgcolor="#[0-9A-F]{6}" class="wx-night"/i);
    assert.match(card, /role="heading" aria-level="3"[^>]*>The weekend ahead<\/div>/);
    assert.match(card, /Temperatures in °C\. Forecast: Environment Canada\./);
    assertHouseRules(card);
  });

  it('welcome caption is one escaped sentence, credited', () => {
    assert.equal(wr.renderWeather('notice', data(), { slot: 'caption', now: MON_9AM }), 'Today in Calgary: high \u22127, cloudy (Environment Canada).');
    assert.equal(wr.renderWeatherText('safety', data(), { slot: 'caption', now: MON_9AM }), 'Today in Calgary: high \u22127, cloudy (Environment Canada).');
    assert.equal(wr.renderWeatherText('safety', data(), { slot: 'caption', now: Date.UTC(2027, 0, 25, 15) }), '', 'beyond the page: nothing');
  });

  it('stop press: only warnings and watches, with the right link words', () => {
    const list = wx.parseEcccAlerts(ALERTS_SAMPLE, { now: MON_9AM })!;
    const html = wr.renderWeather('stoppress', data({ warnings: list }), { slot: 'alert' });
    assert.match(html, /Extreme cold warning from Environment Canada, until Wednesday 11 am\./);
    assert.match(html, /Read the warning on weather\.gc\.ca/);
    assert.doesNotMatch(html, /Fog advisory/);
    const bare = wr.renderWeather('stoppress', data({ warnings: list }), { slot: 'alert', inner: true });
    assert.ok(bare.startsWith('<table'), 'inner: just the card');
    const advisoryOnly = list.filter((w) => w.type === 'advisory');
    assert.equal(wr.renderWeather('stoppress', data({ warnings: advisoryOnly }), { slot: 'alert' }), '');
    assert.equal(wr.renderWeather('stoppress', data({ warnings: [] }), { slot: 'alert' }), '');
    assertHouseRules(html);
  });
});

describe('plain text', () => {
  it('week text mirrors the block, fits 72 columns, units in words', () => {
    const text = wr.renderWeatherText('safety', data(), { slot: 'week', now: MON_9AM });
    const flat = text.replace(/\s+/g, ' ');
    assert.match(text, /^\nThe week ahead\n/);
    assert.match(text, /Coldest Wednesday night: low \u221224, wind chill \u221231\./);
    assert.match(text, /Tue 12: high \u221212, low \u221221\. Snow, 70 per cent, about 4 centimetres\./);
    assert.match(text, /Sun 17: high \u22121\. Chance of flurries, 40 per cent\./);
    assert.match(flat, /Warm-up: Warming to 2 on Friday, 11 degrees warmer than Thursday, with west winds\./);
    assert.match(flat, /Normal for mid-January: high \u22123, low \u221215\. Temperatures in degrees Celsius\. Lows are overnight\. Forecast: Environment Canada\./);
    assert.deepEqual(paper.longTextLines(text), []);
    assertHouseRules(text);
  });
  it('alert text has the link', () => {
    const list = wx.parseEcccAlerts(ALERTS_SAMPLE, { now: MON_9AM })!;
    const text = wr.renderWeatherText('stoppress', data({ warnings: list }), { slot: 'alert' });
    assert.match(text.replace(/\s+/g, ' '), /Also in effect: Extreme cold warning from Environment Canada, until Wednesday 11 am\./);
    assert.match(text, /weather\.gc\.ca\/warnings/);
  });
});

describe('glyph attachments', () => {
  it('weatherImages returns exactly the referenced glyphs, and the kit + glyphs pass validateImages', () => {
    const rows = [
      wr.renderWeather('safety', data(), { slot: 'week', now: MON_9AM }),
      paper.sectionRow({ register: 'events', inner: wr.renderWeather('events', data(), { slot: 'planner-day', date: '2027-01-16' }) }),
    ];
    const html = wr.withWeatherCss(paper.paperDocument({ title: 'T', preheader: 'P', register: 'safety', body: rows }));
    const glyphs = wr.weatherImages(html);
    assert.ok(glyphs.length > 0);
    assert.ok(glyphs.every((g) => g.cid.startsWith(wr.WEATHER_CID_PREFIX) && g.contentType === 'image/png'));
    const all = paper.paperImages(html, glyphs);
    assert.deepEqual(validateImages(html, all), []);
    assert.equal(wr.weatherImages('<p>no weather</p>').length, 0);
  });

  it('every glyph file exists, is a small square PNG', () => {
    for (const style of ['ink', 'night', 'colour'] as const) {
      for (const key of wr.GLYPH_KEYS) {
        const buf = readFileSync(join(root, wr.glyphPath(style, key)));
        assert.ok(buf.length < 4096, `${style}-${key} is ${buf.length} bytes`);
        const size = pngSize(buf.toString('base64'));
        assert.deepEqual(size, { width: wr.GLYPH_PX, height: wr.GLYPH_PX });
      }
    }
  });

  it('withWeatherCss adds the style once, and only when a weather section is present', () => {
    const doc = paper.paperDocument({ title: 'T', preheader: 'P', register: 'safety', body: [wr.renderWeather('safety', data(), { slot: 'week', now: MON_9AM })] });
    const once = wr.withWeatherCss(doc);
    assert.equal(wr.withWeatherCss(once), once);
    assert.equal((once.match(/\/\*cw-wx\*\//g) ?? []).length, 1);
    const plain = paper.paperDocument({ title: 'T', preheader: 'P', register: 'safety', body: [] });
    assert.equal(wr.withWeatherCss(plain), plain);
    assert.ok(paper.htmlBytes(once) < paper.GMAIL_CLIP_BYTES);
  });
});
