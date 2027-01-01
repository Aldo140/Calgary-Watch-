/**
 * Weather in emails (scripts/digest/paper/weather.ts + weatherRender.ts).
 * No network: every fetch is a stub, every payload a fixture in
 * tests/fixtures/weather (real answers from 2027-01-01, plus SAMPLE files
 * that are labelled as such).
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
const fixture = (name: string): unknown => JSON.parse(readFileSync(join(root, 'tests/fixtures/weather', name), 'utf8'));

const REAL = fixture('open-meteo-calgary-2027-01-01.json');
const WEEK = fixture('open-meteo-sample-week-2027-01-11.json');
const ALERTS_BBOX = fixture('eccc-alerts-calgary-bbox-2027-01-01.json');
const ALERTS_SAMPLE = fixture('eccc-alerts-sample-warning.json');
const NORMALS = fixture('eccc-citypage-normals-2027-01-01.json');

/** Monday Jan 11 2027, 9:00 am Calgary. */
const MON_9AM = Date.UTC(2027, 0, 11, 15);
/** Friday Jan 1 2027, 5:30 am Calgary (the real fixture's fetch). */
const FRI_REAL = Date.UTC(2027, 0, 1, 11, 30);
/** Thursday Dec 31 2026, 9:00 am Calgary. */
const THU_DEC31 = Date.UTC(2026, 11, 31, 15);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const week = () => wx.parseOpenMeteo(WEEK, { now: MON_9AM }) as wx.WeekForecast;
const data = (extra: Partial<wx.WeatherData> = {}): wx.WeatherData => ({ forecast: week(), warnings: [], normals: { high: -3, low: -15 }, ...extra });
const EVIL = `<script>alert("x")</script>&'"`;

/** The hard design rules, on rendered HTML or text. */
function assertHouseRules(out: string) {
  assert.doesNotMatch(out, /[\u2014\u2013]/, 'no accent dashes');
  assert.doesNotMatch(out, /text-transform:\s*uppercase/i, 'no tracked caps');
  assert.doesNotMatch(out, /letter-spacing:\s*[1-9]/, 'no positive tracking');
  assert.doesNotMatch(out, /gradient|box-shadow/i);
  assert.doesNotMatch(out, /src="https?:/i, 'cid images only');
  assert.doesNotMatch(out, /Conditions/, 'never "Conditions" next to real weather');
  const text = out.replace(/<[^>]*>/g, ' ');
  assert.doesNotMatch(text, /(^|[\s(:,])-\d/, 'real minus signs only in words');
}

describe('parseOpenMeteo', () => {
  it('parses the real 2027-01-01 answer', () => {
    const f = wx.parseOpenMeteo(REAL, { now: FRI_REAL });
    assert.ok(f);
    assert.equal(f.days.length, 7);
    assert.equal(f.days[0].date, '2027-01-01');
    assert.equal(f.days[0].weekday, 'Fri');
    const sat = f.days[1];
    assert.equal(sat.weekday, 'Sat');
    assert.equal(sat.high, -4);
    assert.equal(sat.low, -12);
    assert.equal(sat.precipChance, 100);
    assert.equal(sat.sky.word, 'Snow');
    assert.equal(sat.sky.glyph, 'snow');
    assert.ok(Math.abs((sat.snowCm ?? 0) - 3.78) < 1e-9);
    // 9:39 am and 5:40 pm Calgary, as instants
    assert.equal(f.days[0].sunrise, Date.UTC(2027, 0, 1, 15, 39));
    assert.equal(f.days[0].sunset, Date.UTC(2027, 0, 1, 23, 40));
    assert.equal(f.hours.length, 168);
    assert.equal(f.hours[0].at, Date.UTC(2027, 0, 1, 6));
    assert.equal(f.hours[0].hour, 0);
  });

  it('rounds to whole degrees and never prints -0', () => {
    const j = clone(WEEK) as { daily: Record<string, number[]> };
    j.daily.temperature_2m_max[0] = -0.4;
    j.daily.temperature_2m_min[0] = -3.6;
    const f = wx.parseOpenMeteo(j, { now: MON_9AM })!;
    assert.equal(Object.is(f.days[0].high, -0), false);
    assert.equal(f.days[0].high, 0);
    assert.equal(f.days[0].low, -4);
    assert.equal(wr.temp(-0), '0');
    assert.equal(wr.temp(-14), '\u221214');
  });

  it('refuses the wrong UTC offset', () => {
    const j = clone(REAL) as Record<string, unknown>;
    j.utc_offset_seconds = -25200;
    assert.equal(wx.parseOpenMeteo(j, { now: FRI_REAL }), null);
  });

  it('refuses a forecast that does not start today (Calgary)', () => {
    assert.equal(wx.parseOpenMeteo(REAL, { now: Date.UTC(2027, 0, 5, 15) }), null);
  });

  it('refuses non-consecutive dates, junk and non-objects', () => {
    const j = clone(REAL) as { daily: Record<string, unknown[]> };
    j.daily.time[3] = '2027-01-09';
    assert.equal(wx.parseOpenMeteo(j, { now: FRI_REAL }), null);
    assert.equal(wx.parseOpenMeteo(null, { now: FRI_REAL }), null);
    assert.equal(wx.parseOpenMeteo('<html>', { now: FRI_REAL }), null);
    assert.equal(wx.parseOpenMeteo({ utc_offset_seconds: -21600 }, { now: FRI_REAL }), null);
  });

  it('drops single bad days, and the whole forecast when fewer than 5 survive', () => {
    const j = clone(REAL) as { daily: Record<string, unknown[]> };
    j.daily.temperature_2m_max[2] = null;
    j.daily.weather_code[4] = 1234;
    const f = wx.parseOpenMeteo(j, { now: FRI_REAL })!;
    assert.deepEqual(f.days.map((d) => d.weekday), ['Fri', 'Sat', 'Mon', 'Wed', 'Thu']);
    j.daily.temperature_2m_min[5] = 99; // out of range
    assert.equal(wx.parseOpenMeteo(j, { now: FRI_REAL }), null);
  });

  it('does not trust a low above the high', () => {
    const j = clone(REAL) as { daily: Record<string, number[]> };
    j.daily.temperature_2m_min[0] = 5;
    const f = wx.parseOpenMeteo(j, { now: FRI_REAL })!;
    assert.equal(f.days[0].date, '2027-01-02');
  });
});

describe('WMO code mapping', () => {
  it('maps to plain words and a glyph', () => {
    assert.deepEqual(wx.skyFor(0), { word: 'Sunny', glyph: 'sun', precip: null });
    assert.deepEqual(wx.skyFor(0, { night: true }), { word: 'Clear', glyph: 'cloud', precip: null });
    assert.equal(wx.skyFor(1).word, 'Mainly sunny');
    assert.equal(wx.skyFor(2).glyph, 'partsun');
    assert.equal(wx.skyFor(3).word, 'Cloudy');
    assert.equal(wx.skyFor(45).word, 'Fog');
    assert.equal(wx.skyFor(63).precip, 'rain');
    assert.equal(wx.skyFor(66).word, 'Freezing rain');
    assert.equal(wx.skyFor(71).word, 'Flurries');
    assert.equal(wx.skyFor(73).word, 'Snow');
    assert.equal(wx.skyFor(75).word, 'Heavy snow');
    assert.equal(wx.skyFor(86).precip, 'snow');
    assert.equal(wx.skyFor(95).word, 'Thunderstorms');
  });
  it('covers every known code with an existing glyph and no dashes', () => {
    for (const code of wx.WMO_CODES) {
      for (const night of [false, true]) {
        const s = wx.skyFor(code, { night });
        assert.ok(wr.GLYPH_KEYS.includes(s.glyph), `${code}`);
        assert.doesNotMatch(s.word, /[\u2014\u2013-]/);
        if (night) assert.notEqual(s.glyph, 'sun');
      }
    }
  });
});

describe('Calgary clock and day selection', () => {
  it('uses the Calgary date, not UTC, late on Sunday', () => {
    // Monday 03:30 UTC is Sunday 9:30 pm in Calgary.
    const lateSunday = Date.UTC(2027, 0, 11, 3, 30);
    assert.equal(wx.calgaryDate(lateSunday), '2027-01-10');
    assert.equal(wx.weekdayOf(wx.calgaryDate(lateSunday)), 'Sun');
    assert.deepEqual(wx.calgaryClock(lateSunday), { hour: 21, minute: 30 });
  });

  it('weekend from Thursday is the coming Fri, Sat, Sun', () => {
    const f = wx.parseOpenMeteo(REAL, { now: THU_DEC31 })!;
    assert.deepEqual(wx.weekendDays(f, THU_DEC31).map((d) => `${d.weekday} ${d.date}`), ['Fri 2027-01-01', 'Sat 2027-01-02', 'Sun 2027-01-03']);
  });

  it('weekend on a late Sunday (UTC Monday) is only what is left of Sunday', () => {
    const f = wx.parseOpenMeteo(REAL, { now: FRI_REAL })!;
    const lateSunday = Date.UTC(2027, 0, 4, 3, 30); // Sun Jan 3, 9:30 pm Calgary
    assert.deepEqual(wx.weekendDays(f, lateSunday).map((d) => d.date), ['2027-01-03']);
    const sat = Date.UTC(2027, 0, 2, 18);
    assert.deepEqual(wx.weekendDays(f, sat).map((d) => d.weekday), ['Sat', 'Sun']);
  });

  it('week ahead is Mon-Sun, and from a late Sunday it is tomorrow onward', () => {
    const f = week();
    assert.deepEqual(wx.weekAheadDays(f, MON_9AM).map((d) => d.weekday), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    assert.equal(wx.weekAheadDays(f, MON_9AM)[0].date, '2027-01-11');
    const j = clone(WEEK) as { daily: { time: string[] } };
    // Shift the fixture one day back so it starts on Sunday Jan 10 (8 days: Sun 10 to Sun 17).
    const shifted = clone(j);
    shifted.daily.time = j.daily.time.map((d) => wx.addDays(d, -1));
    const lateSunday = Date.UTC(2027, 0, 11, 3, 30);
    const g = wx.parseOpenMeteo(shifted, { now: lateSunday })!;
    assert.ok(g);
    const ahead = wx.weekAheadDays(g, lateSunday);
    assert.equal(ahead[0].date, '2027-01-11');
    assert.equal(ahead[0].weekday, 'Mon');
    assert.equal(ahead.length, 7);
  });

  it('per-event lookup by Calgary date and nearest hour', () => {
    const f = week();
    // Sunday Jan 17, 7:30 pm Calgary = Monday 01:30 UTC.
    const start = Date.UTC(2027, 0, 18, 1, 30);
    const ew = wx.forecastForEvent(f, start)!;
    assert.equal(ew.day.date, '2027-01-17');
    assert.equal(ew.day.weekday, 'Sun');
    assert.equal(ew.hour?.date, '2027-01-17');
    assert.equal(ew.hour?.hour, 20); // 7:30 rounds to the 8 pm hour
    assert.equal(ew.afterSunset, true);
    assert.equal(wx.forecastForEvent(f, Date.UTC(2027, 1, 1)), null);
    assert.equal(wx.forecastForEvent(null, start), null);
  });
});

describe('grid and per-run cache', () => {
  it('snaps homes to a ~5 km cell and falls back to the city point', () => {
    const a = wx.snapToGrid({ lat: 51.0381234, lng: -114.0823456 });
    const b = wx.snapToGrid({ lat: 51.0412, lng: -114.0601 });
    assert.deepEqual(a, b, 'two homes a couple of km apart share a cell');
    assert.ok(Math.abs(a.lat - 51.0381234) <= wx.GRID_LAT_DEG / 2 + 1e-9);
    assert.ok(String(a.lat).split('.')[1].length <= 4);
    assert.deepEqual(wx.snapToGrid(null), wx.CALGARY_POINT);
    assert.deepEqual(wx.snapToGrid({ lat: Number.NaN, lng: 0 }), wx.CALGARY_POINT);
  });

  it('never puts a raw home coordinate in the request URL', () => {
    const url = wx.openMeteoUrl(wx.snapToGrid({ lat: 51.0381234, lng: -114.0823456 }));
    assert.doesNotMatch(url, /51\.0381|114\.0823/);
    assert.match(url, /timezone=America%2FEdmonton/);
    assert.match(url, /forecast_days=8/);
  });

  it('one fetch serves every reader; failures are cached as null, not retried per reader', async () => {
    const urls: string[] = [];
    const stub: wx.Fetcher = async (url) => {
      urls.push(url);
      const body = url.includes('open-meteo') ? WEEK : url.includes('weather-alerts') ? ALERTS_SAMPLE : NORMALS;
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body };
    };
    const run = wx.createWeatherRun({ now: MON_9AM, fetch: stub });
    const results = await Promise.all(Array.from({ length: 50 }, () => run.data()));
    assert.equal(run.requests, 3);
    assert.equal(urls.length, 3);
    assert.ok(results.every((r) => r.forecast === results[0].forecast));
    assert.equal(results[0].warnings?.[0].name, 'Extreme cold warning');
    assert.deepEqual(results[0].normals, { high: -3, low: -15 });
    await run.forecast({ lat: 51.1601, lng: -114.2102 });
    await run.forecast({ lat: 51.1612, lng: -114.2153 });
    assert.equal(run.requests, 4, 'one more request for one more grid cell');

    let calls = 0;
    const down: wx.Fetcher = async () => { calls++; return { ok: false, status: 503, headers: { get: () => null }, json: async () => ({}) }; };
    const run2 = wx.createWeatherRun({ now: MON_9AM, fetch: down, backoffMs: 0 });
    const d1 = await run2.data();
    const d2 = await run2.data();
    assert.deepEqual(d1, wx.NO_WEATHER);
    assert.deepEqual(d2, wx.NO_WEATHER);
    assert.equal(calls, 6, 'three sources x (1 try + 1 retry), once per run');
  });

  it('does not retry a 4xx, does retry a 429, and survives a throwing fetch and a timeout', async () => {
    let n = 0;
    const s404: wx.Fetcher = async () => { n++; return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}) }; };
    assert.equal(await wx.getJson('https://api.open-meteo.com/x', { fetch: s404, backoffMs: 0 }), null);
    assert.equal(n, 1);
    n = 0;
    const s429: wx.Fetcher = async () => { n++; return n === 1
      ? { ok: false, status: 429, headers: { get: () => null }, json: async () => ({}) }
      : { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ fine: true }) }; };
    assert.deepEqual(await wx.getJson('https://api.open-meteo.com/x', { fetch: s429, backoffMs: 0 }), { fine: true });
    const boom: wx.Fetcher = async () => { throw new Error('ECONNRESET'); };
    assert.equal(await wx.getJson('https://api.open-meteo.com/x', { fetch: boom, backoffMs: 0 }), null);
    const hang: wx.Fetcher = (_url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
    const t0 = Date.now();
    assert.equal(await wx.getJson('https://api.open-meteo.com/x', { fetch: hang, timeoutMs: 50, retries: 0 }), null);
    assert.ok(Date.now() - t0 < 2000);
    const html: wx.Fetcher = async () => ({ ok: true, status: 200, headers: { get: () => 'text/html' }, json: async () => ({}) });
    assert.equal(await wx.getJson('https://api.open-meteo.com/x', { fetch: html }), null);
  });

  it('asks once more with Etc/GMT+6 when the server answers the wrong offset', async () => {
    const urls: string[] = [];
    const stale = clone(WEEK) as Record<string, unknown>;
    stale.utc_offset_seconds = -25200;
    const stub: wx.Fetcher = async (url) => {
      urls.push(url);
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => (url.includes('Etc%2FGMT%2B6') ? WEEK : stale) };
    };
    const f = await wx.fetchForecast(wx.CALGARY_POINT, MON_9AM, { fetch: stub });
    assert.ok(f);
    assert.equal(urls.length, 2);
  });

  it('enabled:false makes no request at all', async () => {
    let n = 0;
    const run = wx.createWeatherRun({ now: MON_9AM, enabled: false, fetch: async () => { n++; throw new Error('no'); } });
    assert.deepEqual(await run.data(), wx.NO_WEATHER);
    assert.equal(n, 0);
  });
});

describe('ECCC warnings and normals', () => {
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
  it('normals from the city page', () => {
    assert.deepEqual(wx.parseEcccNormals(NORMALS), { high: -3, low: -15 });
    assert.equal(wx.parseEcccNormals({}), null);
  });
});

describe('week facts (generated copy)', () => {
  it('sample week: cold snap first, then the west-wind warm-up', () => {
    const facts = wr.weekFacts(wx.weekAheadDays(week(), MON_9AM));
    assert.deepEqual(facts.map((f) => f.kind), ['cold', 'warm']);
    assert.equal(wr.sentence(facts[0]), 'Coldest Wednesday: low \u221224, feels like \u221231.');
    assert.equal(facts[0].parts[1], '\u221224');
    assert.equal(wr.sentence(facts[1]), 'Warming to 2 on Friday, 11 degrees up on Thursday, with west winds.');
  });
  it('never says chinook, and a quiet week gets the range line', () => {
    const f = wx.parseOpenMeteo(REAL, { now: FRI_REAL })!;
    const facts = wr.weekFacts(f.days);
    assert.deepEqual(facts.map((x) => x.kind), ['range']);
    assert.equal(wr.sentence(facts[0]), 'Highs \u22127 to 4 all week, snow Saturday.');
    for (const x of [...facts, ...wr.weekFacts(week().days)]) assert.doesNotMatch(wr.sentence(x), /chinook/i);
  });
});

describe('renderWeather', () => {
  it('record week block: rows, highlight, callout, source, one h2, house rules', () => {
    const html = wr.renderWeather('safety', data(), { slot: 'week', now: MON_9AM });
    assert.match(html, /<h2[^>]*>The week ahead<\/h2>/);
    assert.match(html, /Weather in Calgary · Mon, Jan 11 to Sun, Jan 17 · Forecast as of 9:00 am/);
    assert.equal((html.match(/class="wx-row"/g) ?? []).length, 8, 'header + 7 days');
    assert.match(html, /Coldest Wednesday: low <span class="cw-hl"[^>]*>\u221224<\/span>, feels like \u221231\./);
    assert.match(html, />Warm-up<\/span>/);
    assert.match(html, /High \u221215, low \u221224/, '200% zoom text');
    assert.match(html, /Normal for mid-January: high \u22123, low \u221215\. Temperatures in °C\. Forecast: Open-Meteo\. Warnings and normals: Environment and Climate Change Canada\./);
    assert.match(html, /aria-hidden="true" style="width:40%/);
    assert.match(html, /about 4&nbsp;cm/);
    assert.match(html, /Snow, 70&nbsp;%/);
    assert.match(html, /id="weather"/);
    assertHouseRules(html);
  });

  it('quiet week and blend: one fact, no callout box, blend stamped with the weekday', () => {
    const quiet = wr.renderWeather('safety', data(), { slot: 'week', now: MON_9AM, quiet: true });
    assert.doesNotMatch(quiet, /Warm-up/);
    const blend = wr.renderWeather('both', data(), { slot: 'week', now: MON_9AM });
    assert.doesNotMatch(blend, /Warm-up/);
    assert.match(blend, /Forecast as of Monday 9 am/);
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

  it("source line only credits what was fetched", () => {
    const html = wr.renderWeather('safety', data({ warnings: null, normals: null }), { slot: 'week', now: MON_9AM });
    assert.match(html, />Temperatures in °C\. Forecast: Open-Meteo\.<\/div>/);
    assert.doesNotMatch(html, /Normal for|Environment and Climate/);
  });

  it('returns empty for every slot when data is missing or failed', () => {
    const slots: [paper.Register, wr.WeatherSlot][] = [
      ['safety', { slot: 'week', now: MON_9AM }],
      ['both', { slot: 'week', now: MON_9AM }],
      ['both', { slot: 'weekend-row', now: MON_9AM }],
      ['events', { slot: 'planner-day', date: '2027-01-16' }],
      ['events', { slot: 'pick', pick: { start: Date.UTC(2027, 0, 17, 2, 30), tags: ['outdoor'] }, style: 'pill' }],
      ['notice', { slot: 'caption', now: MON_9AM }],
      ['stoppress', { slot: 'alert' }],
    ];
    for (const d of [null, undefined, wx.NO_WEATHER]) {
      for (const [register, opts] of slots) {
        assert.equal(wr.renderWeather(register, d, opts), '', `${opts.slot} html`);
        assert.equal(wr.renderWeatherText(register, d, opts), '', `${opts.slot} text`);
      }
    }
  });

  it('drops the week block when fewer than 5 days of the week are covered', () => {
    const lateInRange = Date.UTC(2027, 0, 14, 15); // Thursday: next week is mostly beyond the forecast
    assert.equal(wr.renderWeather('safety', data(), { slot: 'week', now: lateInRange }), '');
  });

  it('slot/register mismatch renders nothing', () => {
    assert.equal(wr.renderWeather('notice', data(), { slot: 'week', now: MON_9AM }), '');
    assert.equal(wr.renderWeather('events', data(), { slot: 'alert' }), '');
    assert.equal(wr.renderWeather('stoppress', data(), { slot: 'caption', now: MON_9AM }), '');
  });

  it('planner day head and its injection into the kit planner', () => {
    const d = data();
    const frag = wr.renderWeather('events', d, { slot: 'planner-day', date: '2027-01-12' });
    assert.match(frag, /\u221212<\/span>/);
    assert.match(frag, /Low \u221221<br>Snow, 70&nbsp;%/);
    assert.match(frag, /About 4&nbsp;cm/);
    assert.match(frag, /cid:cw-wx-colour-snow/);
    const planner = paper.weekendPlanner([
      { day: 'Fri', date: 'Jan 15', entries: [] },
      { day: 'Sat', date: 'Jan 16', entries: [] },
      { day: 'Sun', date: 'Jan 17', entries: [] },
    ]);
    const thu = Date.UTC(2027, 0, 14, 15);
    const out = wr.injectPlannerWeather(planner, d, wr.plannerDates(d, thu));
    assert.equal((out.match(/cw-wx-colour-/g) ?? []).length, 3);
    assert.ok(out.indexOf('Jan 15') < out.indexOf('Low \u221210'));
    assert.equal(wr.injectPlannerWeather(planner, wx.NO_WEATHER, {}), planner);
  });

  it('per-pick line only for outdoor, outdoor market or after sunset, and never outside the city', () => {
    const d = data();
    const sunAfternoonIndoor = { start: Date.UTC(2027, 0, 17, 20), tags: ['indoor'] }; // Sun 2 pm
    const sunAfternoonOutdoor = { start: Date.UTC(2027, 0, 17, 20), tags: ['Outdoors'] };
    const market = { start: Date.UTC(2027, 0, 16, 17), outdoorMarket: true }; // Sat 11 am
    const evening = { start: Date.UTC(2027, 0, 16, 1, 30) }; // Fri 7:30 pm
    const canmore = { start: Date.UTC(2027, 0, 16, 1, 30), outsideCity: true };
    assert.equal(wr.renderWeather('events', d, { slot: 'pick', pick: sunAfternoonIndoor }), '');
    assert.match(wr.renderWeather('events', d, { slot: 'pick', pick: sunAfternoonOutdoor }), /at 2 pm/);
    assert.match(wr.renderWeather('events', d, { slot: 'pick', pick: market }), /at 11 am/);
    const line = wr.renderWeather('events', d, { slot: 'pick', pick: evening, style: 'line' });
    assert.match(line, />\u2212?\d+ at 7:30 pm<br><span style="font-weight:600">feels like \u2212\d+<\/span>/);
    assert.equal(wr.renderWeather('events', d, { slot: 'pick', pick: canmore }), '');
    assertHouseRules(line);
  });

  it('dress warm at most once, only when feels like is -15 or colder', () => {
    const d = data();
    const picks = [
      { start: Date.UTC(2027, 0, 16, 1, 30), going: true }, // Fri 7:30 pm, mild
      { start: Date.UTC(2027, 0, 14, 1, 30), hero: true }, // Wed 7:30 pm, the cold snap
      { start: Date.UTC(2027, 0, 14, 3), going: true }, // Wed 9 pm, also cold: still only one line
    ];
    const at = wx.dressWarmIndex(d.forecast, picks);
    assert.equal(at, 1);
    const pill = wr.renderWeather('events', d, { slot: 'pick', pick: picks[1], style: 'pill', dress: true, dressNoun: 'show' });
    assert.match(pill, /<strong>Dress warm for the 7:30 show\.<\/strong><br>\u2212\d+ at 7:30 pm, feels like \u2212\d+\./);
    const mild = wr.renderWeather('events', d, { slot: 'pick', pick: picks[0], style: 'pill', dress: true });
    assert.doesNotMatch(mild, /Dress warm/);
    assert.match(mild, /<strong>At 7:30 pm: /);
  });

  it('indoor chip only from tags', () => {
    assert.match(wr.renderWeather('events', null, { slot: 'indoor-chip', tags: ['Indoor'] }), />Indoor<\/span>/);
    assert.equal(wr.renderWeather('events', null, { slot: 'indoor-chip', tags: ['heated tent'] }), '');
    assert.equal(wr.renderWeather('events', null, { slot: 'indoor-chip' }), '');
  });

  it('blend weekend row: Fri, Sat, Sun of the Monday week, stamped', () => {
    const html = wr.renderWeather('both', data(), { slot: 'weekend-row', now: MON_9AM });
    assert.match(html, /Forecast for those days, as of Monday 9 am/);
    assert.equal((html.match(/cw-wx-colour-/g) ?? []).length, 3);
    assert.match(html, /Friday, high <\/span><span[^>]*>2<\/span>/);
  });

  it('welcome caption is one escaped sentence', () => {
    assert.equal(wr.renderWeather('notice', data(), { slot: 'caption', now: MON_9AM }), 'Today in Calgary: high \u22127, cloudy.');
    assert.equal(wr.renderWeatherText('safety', data(), { slot: 'caption', now: MON_9AM }), 'Today in Calgary: high \u22127, cloudy.');
  });

  it('stop press: only warnings and watches, with the right link words', () => {
    const list = wx.parseEcccAlerts(ALERTS_SAMPLE, { now: MON_9AM })!;
    const html = wr.renderWeather('stoppress', data({ warnings: list }), { slot: 'alert' });
    assert.match(html, /Extreme cold warning from Environment Canada, until Wednesday 11 am\./);
    assert.match(html, /Read the warning on weather\.gc\.ca/);
    assert.doesNotMatch(html, /Fog advisory/);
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
    assert.match(text, /Coldest Wednesday: low \u221224, feels like \u221231\./);
    assert.match(text, /Tue 12: high \u221212, low \u221221\. Snow, 70 per cent, about 4 centimetres\./);
    assert.match(flat, /Warm-up: Warming to 2 on Friday, 11 degrees up on Thursday, with west winds\./);
    assert.match(flat, /Normal for mid-January: high \u22123, low \u221215\. Temperatures in degrees Celsius\./);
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
