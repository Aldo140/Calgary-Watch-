/**
 * Weather wired into the real weekly senders (render.ts + weekly.ts +
 * events.ts + art.ts), on top of the module tests in emailWeather.test.ts:
 *
 *   - Monday brief: "The week ahead" row right after the week at a glance
 *   - "Your week": the same row (blend register) after the glance
 *   - Thursday picks: each planner day's forecast plus a source line, and the
 *     per-pick line on the tickets (ECCC period forecast)
 *   - "Your week" back half: the Fri to Sun night card
 *   - welcome: the cover caption ("Today in Calgary: ...")
 *   - instant alerts: the Environment Canada warning / watch card
 *   - plain-text twins for all three
 *   - no weather data (failed fetch, kill switch) = the email exactly as before
 *   - weather glyphs ship as inline cid parts through digestImages()
 *   - runWeather: one fetch per run, kill switch, time budget, fail soft
 *
 * Run with: node --import tsx --test tests/email-weather-wiring.test.ts
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { buildDigestSummary, unsubscribeUrl, type DigestRecipient } from '../src/lib/digest.js';
import { buildEventPicks, type EventInterestId } from '../src/lib/eventPicks.js';
import { allUnsubscribeUrl, eventsUnsubscribeUrl } from '../src/lib/eventsDigest.js';
import type { Event } from '../src/types/discovery.js';
import type { Incident } from '../src/types/index.js';
import {
  renderCombinedHtml, renderCombinedText, renderDigestHtml, renderDigestText, renderEventsHtml, renderEventsText,
  renderWelcomeHtml, renderWelcomeText, type DigestBranding,
} from '../scripts/digest/render.js';
import { renderAlertEmail } from '../scripts/alerts/render.js';
import * as wx from '../scripts/digest/paper/weather.js';
import { digestImages } from '../scripts/digest/art.js';
import { validateImages } from '../scripts/digest/images.js';
import { GMAIL_CLIP_BYTES, htmlBytes } from '../scripts/digest/paper/index.js';
import { loadRunWarnings, loadRunWeather, weatherEnabled } from '../scripts/digest/runWeather.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
/** SAMPLE city page (the real GeoMet shape, made-up values) issued Monday Jan 11 2027, 5 am Calgary. */
const WEEK = JSON.parse(readFileSync(join(root, 'tests/fixtures/weather/eccc-citypage-sample-week-2027-01-11.json'), 'utf8'));
const CREDIT = 'Forecast: Environment Canada.';

/** Monday Jan 11 2027, 9:00 am Calgary (UTC-6). */
const MON = Date.UTC(2027, 0, 11, 15);
/** Thursday Jan 14 2027, 8:00 am Calgary. */
const THU = Date.UTC(2027, 0, 14, 14);
const HOUR = 3_600_000;
const HOME = { lat: 51.0447, lng: -114.0719 };
const BRANDING: DigestBranding = {
  senderName: 'Calgary Watch', mailingAddress: '4825 Mount Royal Gate SW, Calgary, AB T3E 6K6',
  supportEmail: 'hello@calgarywatch.ca', origin: 'https://calgarywatch.ca',
};
const PROFILE: DigestRecipient = { uid: 'u1', email: 'vicky@example.com', displayName: 'Vicky Penny', neighborhood: 'Beltline', weeklyDigestOptIn: true, weeklyDigestOptInAt: Date.UTC(2026, 6, 2) };
const SAMPLE: Incident[] = [{
  id: 'p1', title: 'Break and enter on the 200 block', description: 'Body', category: 'crime', neighborhood: 'Beltline',
  lat: HOME.lat + 0.002, lng: HOME.lng, timestamp: MON - 8 * HOUR, name: 'A neighbour', verified_status: 'unverified',
  report_count: 1, visibility: 'public', data_source: 'official', source_name: 'Calgary Police Service',
} as Incident];
const summary = buildDigestSummary({ incidents: SAMPLE, profile: PROFILE, home: HOME, now: MON });
const quiet = buildDigestSummary({ incidents: [], profile: PROFILE, home: HOME, now: MON });
const unsub = unsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32));

const forecast = wx.parseCityPageJson(WEEK, { now: MON }) as wx.WeekForecast;
const WEATHER: wx.WeatherData = { forecast, warnings: [], normals: { high: -3, low: -15 } };

const ev = (id: string, title: string, start: number): Event => ({
  kind: 'event', id, slug: id, title, summary: '', description: '', categories: [], tags: [],
  sources: [{ name: 'Organizer', url: 'https://example.org', kind: 'official' }], status: 'published', verification: 'source-feed', updatedAt: '2027-01-10',
  start: new Date(start).toISOString(), end: new Date(start + 2 * HOUR).toISOString(), timezone: 'America/Edmonton', pricing: 'paid', organizer: 'Organizer', address: 'Calgary',
  venue: 'Ironwood Stage', neighbourhood: 'Inglewood',
} as Event);
// Friday 9 pm and Saturday 7 pm Calgary.
const EVENTS = [ev('jazz', 'Late-night jazz at the Ironwood', THU + 1 * 24 * HOUR + 13 * HOUR), ev('phil', 'Calgary Phil plays Beethoven 7', THU + 2 * 24 * HOUR + 11 * HOUR)];
const picks = (now: number, days: number) => buildEventPicks({ entities: EVENTS, occurrences: [], interests: ['music'], homeArea: 'Beltline', goingIds: new Set(), now: new Date(now), days, limit: 8 });

const monday = (weather?: wx.WeatherData | null, s = summary) => ({ summary: s, displayName: PROFILE.displayName, unsubscribeUrl: unsub, branding: BRANDING, recipient: PROFILE.email, offerThursday: true, weather });
const thursday = (weather?: wx.WeatherData | null) => ({
  picks: picks(THU, 10), interests: ['music'] as EventInterestId[], area: 'Beltline', displayName: PROFILE.displayName,
  unsubscribeUrl: eventsUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)), branding: BRANDING, at: THU, recipient: PROFILE.email, weather,
});
const combined = (weather?: wx.WeatherData | null) => ({
  summary, picks: picks(MON, 7), interests: ['music'] as EventInterestId[], area: 'Beltline', displayName: PROFILE.displayName, branding: BRANDING, recipient: PROFILE.email,
  unsubscribeAllUrl: allUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)), unsubscribeMondayUrl: unsub,
  unsubscribeEventsUrl: eventsUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)), weather,
});

function assertWhole(html: string, text: string) {
  assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, 'one h1');
  const problems = validateImages(html, digestImages(html));
  assert.deepEqual(problems, [], problems.map((p) => `${p.kind}: ${p.detail}`).join('; '));
  assert.ok(!/<img[^>]+src="https?:/i.test(html), 'cid images only');
  assert.ok(htmlBytes(html) < GMAIL_CLIP_BYTES, `${Math.round(htmlBytes(html) / 1024)} KB`);
  assert.ok(!/text-transform:\s*uppercase/i.test(html));
  assert.ok(html.includes('4825 Mount Royal Gate SW') && text.includes('4825 Mount Royal Gate SW'));
  const long = text.split('\n').filter((l) => l.length > 72 && !/https?:\/\//.test(l));
  assert.deepEqual(long, []);
  assert.ok(!/undefined|NaN|\[object Object\]/.test(html + text));
}

const CASES = [
  { name: 'monday', html: (w?: wx.WeatherData | null) => renderDigestHtml(monday(w)), text: (w?: wx.WeatherData | null) => renderDigestText(monday(w)), marker: 'id="weather"' },
  { name: 'monday quiet', html: (w?: wx.WeatherData | null) => renderDigestHtml(monday(w, quiet)), text: (w?: wx.WeatherData | null) => renderDigestText(monday(w, quiet)), marker: 'id="weather"' },
  { name: 'combined', html: (w?: wx.WeatherData | null) => renderCombinedHtml(combined(w)), text: (w?: wx.WeatherData | null) => renderCombinedText(combined(w)), marker: 'id="weather"' },
  { name: 'thursday', html: (w?: wx.WeatherData | null) => renderEventsHtml(thursday(w)), text: (w?: wx.WeatherData | null) => renderEventsText(thursday(w)), marker: 'cid:cw-wx-colour-' },
];

describe('weather in the weekly emails', () => {
  for (const c of CASES) {
    describe(c.name, () => {
      it('shows weather when the run fetched it, and ships its glyphs inline', () => {
        const html = c.html(WEATHER);
        assert.ok(html.includes(c.marker), 'weather section present');
        // The week row has wx- classes and needs the section CSS; planner-day fragments are inline-only.
        if (c.marker === 'id="weather"') assert.ok(html.includes('/*cw-wx*/'), 'weather CSS in the head');
        assert.equal((html.match(/\/\*cw-wx\*\//g) ?? []).length, html.includes('class="wx-') || /class="[^"]*\bwx-/.test(html) ? 1 : 0, 'CSS exactly when needed');
        assert.ok(digestImages(html).some((i) => i.cid.startsWith('cw-wx-')), 'glyph parts attached');
        assert.ok(html.includes(CREDIT), 'forecast source named');
        assert.ok(html.includes('Open Government Licence - Canada'), 'licence attribution');
        assert.ok(!/Open-Meteo/.test(html), 'no Open-Meteo anywhere in an email');
        assertWhole(html, c.text(WEATHER));
      });

      it('has a plain-text twin', () => {
        const text = c.text(WEATHER);
        assert.match(text, /high \u2212?\d+, low \u2212?\d+|High \u2212?\d+, low \u2212?\d+/);
        assert.ok(text.replace(/\s+/g, ' ').includes(CREDIT), 'source named (lines may wrap)');
        assert.ok(!/Open-Meteo/.test(text));
      });

      it('renders exactly as before with no weather (failed fetch or kill switch)', () => {
        assert.equal(c.html(null), c.html(undefined));
        assert.equal(c.text(null), c.text(undefined));
        assert.equal(c.html({ forecast: null, warnings: null, normals: null }), c.html(undefined));
        assert.ok(!c.html(undefined).includes('cw-wx'));
        assert.ok(!c.html(undefined).includes(CREDIT));
        assert.ok(!c.text(undefined).replace(/\s+/g, ' ').includes(CREDIT));
        assertWhole(c.html(undefined), c.text(undefined));
      });
    });
  }

  it('Monday: the week ahead sits after the week at a glance and before the reports', () => {
    const html = renderDigestHtml(monday(WEATHER));
    const at = html.indexOf('id="weather"');
    assert.ok(at > html.indexOf('The week at a glance') || at > html.search(/at a glance/i), 'after the glance');
    const text = renderDigestText(monday(WEATHER));
    assert.ok(text.indexOf('Weather in Calgary') > text.indexOf('The Week at a Glance'));
  });

  it('Thursday: every planner day head gets its own forecast, labelled Calgary in the source line', () => {
    const html = renderEventsHtml(thursday(WEATHER));
    assert.ok((html.match(/cid:cw-wx-colour-/g) ?? []).length >= 2, 'one glyph per planner day');
    assert.ok(html.includes('Weather for Calgary, in °C. Lows are overnight. Forecast: Environment Canada. Contains information licensed under the Open Government Licence - Canada.'));
    const text = renderEventsText(thursday(WEATHER));
    assert.match(text, /Weekend Weather in Calgary\nFriday: High/);
  });
});

describe('runWeather', () => {
  const okJson = (body: unknown) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body });

  it('honours the kill switch without a request', async () => {
    assert.equal(weatherEnabled({}), true);
    assert.equal(weatherEnabled({ DIGEST_WEATHER: 'off' }), false);
    assert.equal(weatherEnabled({ DIGEST_WEATHER: 'FALSE' }), false);
    let n = 0;
    const out = await loadRunWeather(MON, 'test', { env: { DIGEST_WEATHER: 'off' }, fetch: async () => { n++; throw new Error('no'); } });
    assert.equal(out, null);
    assert.equal(n, 0);
  });

  it('is null (no weather) when every source fails', async () => {
    const out = await loadRunWeather(MON, 'test', { env: {}, fetch: async () => { throw new Error('down'); } });
    assert.equal(out, null);
  });

  it('gives up at the time budget instead of holding the send', async () => {
    const started = Date.now();
    const out = await loadRunWeather(MON, 'test', { env: {}, budgetMs: 50, fetch: () => new Promise(() => {}) });
    assert.equal(out, null);
    assert.ok(Date.now() - started < 2_000);
  });

  it('returns the parsed forecast from one request per source', async () => {
    const urls: string[] = [];
    const out = await loadRunWeather(MON, 'test', {
      env: {},
      fetch: async (url) => { urls.push(url); return url.includes('citypageweather') ? okJson(WEEK) : okJson({ type: 'FeatureCollection', features: [] }); },
    });
    assert.ok(out?.forecast && out.forecast.days.length >= 5);
    assert.deepEqual(out?.normals, { high: -3, low: -15 }, 'normals from the same city page');
    assert.equal(urls.length, 2, 'city page + warnings, nothing else');
    assert.equal(urls.filter((u) => u.includes('citypageweather-realtime/items/ab-52')).length, 1);
    assert.ok(urls.every((u) => !u.includes(String(HOME.lat + 0.002))), 'no reader point in any URL');
  });
});

describe('sender wiring', () => {
  const weekly = readFileSync(new URL('../scripts/digest/weekly.ts', import.meta.url), 'utf8');
  const events = readFileSync(new URL('../scripts/digest/events.ts', import.meta.url), 'utf8');
  it('fetches once per run, before the reader loop, and passes it to every weekly render', () => {
    assert.equal((weekly.match(/loadRunWeather\(/g) ?? []).length, 1);
    assert.ok(weekly.indexOf('loadRunWeather(') < weekly.indexOf('for (const profile of recipients)'));
    assert.match(weekly, /newLook,\n\s+weather,/);
    assert.match(weekly, /newLook: !isFirstEmail && newLook,\n\s+weather,/);
    assert.equal((events.match(/loadRunWeather\(/g) ?? []).length, 1);
    assert.ok(events.indexOf('loadRunWeather(') < events.indexOf('for (const profile of planned)'));
    assert.match(events, /weather,\n\s+offerMonday/);
  });
});

describe('Gmail clip headroom, worst case', () => {
  it('combined with weather, the new-look card, the first-combined notice and a long editor note stays under the clip', () => {
    const note = { weekKey: '2027-W02', weekStart: MON, headline: 'A note from the desk', body: 'Word '.repeat(300).trim() + '\n\n## What to know\n\n- One point\n- Another point', style: 'news-brief' as const, status: 'published' as const, ctaLabel: 'Read more', ctaUrl: 'https://calgarywatch.ca/plans' };
    const html = renderCombinedHtml({ ...combined(WEATHER), newLook: true, firstCombined: true, contribution: note });
    assert.ok(htmlBytes(html) < GMAIL_CLIP_BYTES, `${Math.round(htmlBytes(html) / 1024)} KB`);
    const brief = renderDigestHtml({ ...monday(WEATHER), newLook: true, contribution: note });
    assert.ok(htmlBytes(brief) < GMAIL_CLIP_BYTES, `${Math.round(htmlBytes(brief) / 1024)} KB`);
    console.log(`worst-case combined ${Math.round(htmlBytes(html) / 1024)} KB, Monday ${Math.round(htmlBytes(brief) / 1024)} KB`);
  });
});

describe('the weather slots finished for launch', () => {
  const flat = (s: string) => s.replace(/\s+/g, ' ');
  const stripTags = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

  it('Thursday tickets: the period forecast for evening picks, in HTML and text, credited once', () => {
    const html = renderEventsHtml(thursday(WEATHER));
    // Friday 9 pm and Saturday 7 pm are after sunset: the night periods of the Monday forecast.
    assert.match(stripTags(html), /Friday night: low \u22126 , a few clouds\./, 'hero pill');
    assert.match(stripTags(html), /Saturday night: low \u22129 Chance of flurries, 40 %/, 'ticket line');
    const text = flat(renderEventsText(thursday(WEATHER)));
    assert.match(text, /Weather: Friday night: low \u22126, a few clouds\./);
    assert.match(text, /Weather: Saturday night: low \u22129, chance of flurries, 40 per cent\./);
    assert.equal((html.match(/Open Government Licence - Canada/g) ?? []).length, 1, 'one credit line');
  });

  it('Thursday tickets: no line without a forecast, for all-day listings, or for daytime indoor picks', () => {
    assert.ok(!/Friday night: low/.test(renderEventsHtml(thursday(null))));
    const day = ev('talk', 'Lunch talk', THU + 1 * 24 * HOUR - 2 * HOUR); // Fri noon, not tagged outdoor
    const p = buildEventPicks({ entities: [day], occurrences: [], interests: [], homeArea: 'Beltline', goingIds: new Set(), now: new Date(THU), days: 10, limit: 8 });
    const html = renderEventsHtml({ ...thursday(WEATHER), picks: p, interests: [] });
    assert.ok(!/Friday: high 2/.test(stripTags(html)), 'daytime, not outdoor: no line');
    const outdoor = ev('skate', 'Skate the lagoon', THU + 1 * 24 * HOUR - 2 * HOUR);
    outdoor.tags = ['outdoor'];
    const q = buildEventPicks({ entities: [outdoor], occurrences: [], interests: [], homeArea: 'Beltline', goingIds: new Set(), now: new Date(THU), days: 10, limit: 8 });
    const withLine = renderEventsHtml({ ...thursday(WEATHER), picks: q, interests: [] });
    assert.match(stripTags(withLine), /Friday: high 2 , sunny\./, 'outdoor-tagged daytime pick gets the day period');
    const allDay = ev('fair', 'All-day fair', Date.UTC(2027, 0, 16, 6)); // Sat 00:00 Calgary = all day
    allDay.tags = ['outdoor'];
    // A date-only listing (QA round 2: a bare 00:00 start with a 2 h end is a real midnight show, not "all day").
    (allDay as Event & { schedulePrecision?: 'date' }).schedulePrecision = 'date';
    const r = buildEventPicks({ entities: [allDay], occurrences: [], interests: [], homeArea: 'Beltline', goingIds: new Set(), now: new Date(THU), days: 10, limit: 8 });
    assert.ok(!/night: low/.test(stripTags(renderEventsHtml({ ...thursday(WEATHER), picks: r, interests: [] }))), 'all day: no line');
  });

  it('Thursday: dress warm only on the hero, only when the wind chill is -15 or colder', () => {
    const cold = ev('cold', 'Night skate', Date.UTC(2027, 0, 14, 2)); // Wed Jan 13, 8 pm: low -24, wind chill -31
    const p = buildEventPicks({ entities: [cold], occurrences: [], interests: [], homeArea: 'Beltline', goingIds: new Set(), now: new Date(Date.UTC(2027, 0, 12, 15)), days: 10, limit: 8 });
    const html = renderEventsHtml({ ...thursday(WEATHER), at: Date.UTC(2027, 0, 12, 15), picks: p, interests: [] });
    assert.match(html, /<strong>Dress warm for 8 pm\.<\/strong><br>Wednesday night: low \u221224, clear, wind chill \u221231\./);
    assert.equal((html.match(/Dress warm/g) ?? []).length, 1);
  });

  it('Your week back half: the Fri to Sun night card after the fold, with a text twin, nothing without a forecast', () => {
    const html = renderCombinedHtml(combined(WEATHER));
    const fold = html.indexOf('id="out-and-about"');
    const card = html.indexOf('The weekend ahead');
    assert.ok(fold > 0 && card > fold, 'in the back half');
    assert.match(html, /Forecast for those days, as of Monday 5 am/);
    assert.match(stripTags(html.slice(card, card + 6000)), /Sunday, high \u22121 Chance of flurries, 40 %/);
    const text = renderCombinedText(combined(WEATHER));
    assert.match(text, /The Weekend Ahead\nFriday: high 2, low \u22126\. Sunny\.\nSaturday: high 4, low \u22129\. Mainly sunny\.\nSunday: high \u22121\. Chance of flurries, 40 per cent\./);
    assert.ok(!renderCombinedHtml(combined(null)).includes('The weekend ahead'));
    assert.ok(!renderCombinedText(combined(null)).includes('The Weekend Ahead'));
  });

  it('welcome: the cover caption gains today, and nothing else changes without a forecast', () => {
    const w = (weather?: wx.WeatherData | null) => ({ ...monday(weather), offerThursday: true });
    const html = renderWelcomeHtml(w(WEATHER));
    assert.match(html, /It lands every Monday morning\. Today in Calgary: high \u22127, cloudy \(Environment Canada\)\. Sunset tonight \d/);
    assert.equal(renderWelcomeHtml(w(null)), renderWelcomeHtml(w(undefined)));
    assert.ok(!renderWelcomeHtml(w(null)).includes('Today in Calgary'));
    assert.equal(renderWelcomeText(w(WEATHER)), renderWelcomeText(w(null)), 'the text twin has no cover caption');
    assertWhole(html, renderWelcomeText(w(WEATHER)));
  });

  it('instant alerts: an Environment Canada warning in effect prints one card and one text line; nothing otherwise', () => {
    const incident = { ...SAMPLE[0], id: 'a1', data_source: 'community', timestamp: MON - 5 * 60_000 } as Incident;
    const warning: wx.WeatherWarning = { id: 'w', name: 'Extreme cold warning', type: 'warning', issued: MON - 3 * HOUR, expires: MON + 30 * HOUR, risk: 'orange', zone: wx.ECCC_CALGARY_ZONE };
    const advisory: wx.WeatherWarning = { ...warning, id: 'f', name: 'Fog advisory', type: 'advisory' };
    const out = renderAlertEmail([incident], MON, BRANDING.origin, { branding: BRANDING, weatherWarnings: [warning, advisory] });
    assert.match(out.html, /Extreme cold warning from Environment Canada, until Tuesday 3 pm\./);
    assert.ok(!out.html.includes('Fog advisory'));
    assert.ok(out.html.indexOf('Also in effect') < out.html.indexOf('Why you got this'), 'above "Why you got this"');
    assert.ok(out.html.includes('/*cw-wx*/'), 'card CSS');
    assert.match(flat(out.text), /Also in effect: Extreme cold warning from Environment Canada, until Tuesday 3 pm\./);
    assert.ok(out.text.indexOf('Also in effect') < out.text.indexOf('Why you got this'));
    assert.deepEqual(validateImages(out.html, out.inline), []);
    const none = renderAlertEmail([incident], MON, BRANDING.origin, { branding: BRANDING });
    for (const w of [null, [], [advisory]]) {
      const same = renderAlertEmail([incident], MON, BRANDING.origin, { branding: BRANDING, weatherWarnings: w });
      assert.equal(same.html, none.html);
      assert.equal(same.text, none.text);
    }
  });

  it('loadRunWarnings: one request, kill switch, fail soft', async () => {
    let n = 0;
    assert.equal(await loadRunWarnings(MON, 'test', { env: { DIGEST_WEATHER: 'off' }, fetch: async () => { n++; throw new Error('no'); } }), null);
    assert.equal(n, 0);
    const urls: string[] = [];
    const list = await loadRunWarnings(MON, 'test', { env: {}, fetch: async (url) => { urls.push(url); return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ type: 'FeatureCollection', features: [] }) }; } });
    assert.deepEqual(list, []);
    assert.equal(urls.length, 1);
    assert.match(urls[0], /weather-alerts\/items\?f=json&feature_id=fea1-1961/);
    assert.equal(await loadRunWarnings(MON, 'test', { env: {}, budgetMs: 50, fetch: () => new Promise(() => {}) }), null);
  });
});

describe('alert sender wiring', () => {
  const send = readFileSync(new URL('../scripts/alerts/send.ts', import.meta.url), 'utf8');
  it('fetches ECCC warnings lazily, at most once per run, and hands them to every alert', () => {
    assert.equal((send.match(/loadRunWarnings\(/g) ?? []).length, 1);
    assert.match(send, /warnings \?\?= loadRunWarnings\(now, 'alerts'\)/);
    assert.match(send, /await weatherWarnings\(\)/);
    assert.match(send, /fontsOrigin: ORIGIN, weatherWarnings,/);
  });
});
