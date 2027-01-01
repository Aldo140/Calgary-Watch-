/**
 * Weather wired into the real weekly senders (render.ts + weekly.ts +
 * events.ts + art.ts), on top of the module tests in emailWeather.test.ts:
 *
 *   - Monday brief: "The week ahead" row right after the week at a glance
 *   - "Your week": the same row (blend register) after the glance
 *   - Thursday picks: each planner day's forecast plus a source line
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
  type DigestBranding,
} from '../scripts/digest/render.js';
import * as wx from '../scripts/digest/paper/weather.js';
import { digestImages } from '../scripts/digest/art.js';
import { validateImages } from '../scripts/digest/images.js';
import { GMAIL_CLIP_BYTES, htmlBytes } from '../scripts/digest/paper/index.js';
import { loadRunWeather, weatherEnabled } from '../scripts/digest/runWeather.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WEEK = JSON.parse(readFileSync(join(root, 'tests/fixtures/weather/open-meteo-sample-week-2027-01-11.json'), 'utf8'));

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

const forecast = wx.parseOpenMeteo(WEEK, { now: MON }) as wx.WeekForecast;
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
        assert.match(html, /Open-Meteo/, 'forecast source named');
        assertWhole(html, c.text(WEATHER));
      });

      it('has a plain-text twin', () => {
        const text = c.text(WEATHER);
        assert.match(text, /high \u2212?\d+, low \u2212?\d+|High \u2212?\d+, low \u2212?\d+/);
        assert.match(text, /Open-Meteo/);
      });

      it('renders exactly as before with no weather (failed fetch or kill switch)', () => {
        assert.equal(c.html(null), c.html(undefined));
        assert.equal(c.text(null), c.text(undefined));
        assert.equal(c.html({ forecast: null, warnings: null, normals: null }), c.html(undefined));
        assert.ok(!c.html(undefined).includes('cw-wx'));
        assert.ok(!c.html(undefined).includes('Open-Meteo'));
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
    assert.ok(html.includes('Weather for Calgary, in °C. Forecast: Open-Meteo.'));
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
      fetch: async (url) => { urls.push(url); return url.includes('open-meteo') ? okJson(WEEK) : okJson({ type: 'FeatureCollection', features: [] }); },
    });
    assert.ok(out?.forecast && out.forecast.days.length >= 5);
    assert.equal(urls.filter((u) => u.includes('open-meteo')).length, 1);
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
