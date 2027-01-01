/**
 * Copy, brand and design-rule QA for the v4 emails (QA pass, 2027-01-01).
 *
 * Two kinds of test live here:
 *  - guards that pass today and must keep passing (approved new-look copy,
 *    hard design bans, no sample text in the send paths);
 *  - `todo` tests that pin a copy/fact defect found in QA. They fail today
 *    and are reported as todo (they do not fail `npm test`). When the fix
 *    lands, drop the `todo` option so the test guards it.
 *
 * Fixtures only: no network, no Firestore, no Resend.
 *
 * Run with: node --import tsx --test tests/email-copy-brand-qa.test.ts
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { buildDigestSummary, digestSubject, unsubscribeUrl, type DigestRecipient } from '../src/lib/digest.js';
import { buildEventPicks, type EventInterestId } from '../src/lib/eventPicks.js';
import { allUnsubscribeUrl, eventsUnsubscribeUrl } from '../src/lib/eventsDigest.js';
import type { Event } from '../src/types/discovery.js';
import type { Incident } from '../src/types/index.js';
import {
  renderCombinedHtml, renderCombinedText, renderDigestHtml, renderDigestText, renderEventsHtml, renderEventsText,
  renderWelcomeHtml, renderWelcomeText, type DigestBranding,
} from '../scripts/digest/render.js';
import { NEW_LOOK_NOTE } from '../scripts/digest/newLook.js';
import { weekFacts, sentence } from '../scripts/digest/paper/weatherRender.js';
import { parseCityPageJson } from '../scripts/digest/paper/weather.js';
import { alertPreviewCases } from '../scripts/alerts/previews.js';
import { renderAlertEmail } from '../scripts/alerts/render.js';

// ── Fixtures ──────────────────────────────────────────────────────────────
// Monday Jan 4 2027, 09:00 Calgary (UTC-6 all year): the first live send.
const NOW = Date.UTC(2027, 0, 4, 15, 0, 0);
const THURSDAY = Date.UTC(2027, 0, 7, 14, 0, 0);
const HOUR = 3_600_000;
const HOME = { lat: 51.0447, lng: -114.0719 };
const north = (m: number) => ({ lat: HOME.lat + m / 111_320, lng: HOME.lng });
const BRANDING: DigestBranding = {
  senderName: 'CalgaryWatch', mailingAddress: '100 1 St SW, Calgary, AB T2P 0A1',
  supportEmail: 'hello@calgarywatch.ca', origin: 'https://calgarywatch.ca',
};
const PROFILE: DigestRecipient = {
  uid: 'qa-uid', email: 'reader@calgarywatch.test', displayName: 'Robin Reader', neighborhood: 'Beltline',
  weeklyDigestOptIn: true, weeklyDigestOptInAt: Date.UTC(2026, 9, 1),
};
const base = (id: string, title: string, at: number, m: number, extra: Partial<Incident> = {}): Incident => ({
  id, title, description: 'Body.', category: 'crime', neighborhood: 'Beltline', ...north(m), timestamp: at,
  name: 'A neighbour', verified_status: 'unverified', report_count: 1, visibility: 'public', data_source: 'community', ...extra,
});
// Same shape as the preview week, with em-dash-free titles so any dash found is ours.
// Times in Calgary: Mon 01:00, Sun 03:00, Sat 05:00, Fri 05:00, and one older row.
const INCIDENTS: Incident[] = [
  base('p1', 'Break and enter reported on the 200 block', NOW - 8 * HOUR, 240, { data_source: 'official', source_name: 'Calgary Police Service', name: 'Calgary Police Service', verified_status: 'community_confirmed' }),
  base('p2', 'Water main break, low pressure until Thursday', NOW - 30 * HOUR, 620, { category: 'infrastructure', data_source: 'official', source_name: 'Calgary 311', name: 'Calgary 311' }),
  base('p3', 'Car window smashed in the alley', NOW - 52 * HOUR, 880),
  base('p4', 'Lane closure at 12 Ave and 4 St SW', NOW - 76 * HOUR, 1_050, { category: 'traffic', data_source: 'official', source_name: '511 Alberta', name: '511 Alberta' }),
  base('p0', 'Bike stolen from a rack', NOW - 9 * 24 * HOUR, 400),
];
const UNSUB = unsubscribeUrl(BRANDING.origin, PROFILE.uid, 'a'.repeat(32));
const homeSummary = buildDigestSummary({ incidents: INCIDENTS, profile: PROFILE, home: HOME, now: NOW });
const communitySummary = buildDigestSummary({ incidents: INCIDENTS, profile: PROFILE, home: null, now: NOW });
const quietSummary = buildDigestSummary({ incidents: [], profile: PROFILE, home: HOME, now: NOW });
const citySummary = buildDigestSummary({ incidents: INCIDENTS, profile: { ...PROFILE, neighborhood: undefined }, home: null, now: NOW });
const mondayOpts = (extra: Record<string, unknown> = {}) => ({
  summary: homeSummary, displayName: PROFILE.displayName, unsubscribeUrl: UNSUB, branding: BRANDING,
  offerThursday: true, usual: [2, 6, 3], readerSince: PROFILE.weeklyDigestOptInAt, recipient: PROFILE.email, ...extra,
});

const at = (from: number, days: number, hour: number) => new Date(from + days * 86_400_000 + (hour - 8) * HOUR).toISOString();
const ev = (id: string, title: string, start: string, extra: Partial<Event> = {}): Event => ({
  kind: 'event', id, slug: id, title, summary: '', description: '', categories: [], tags: [],
  sources: [{ name: 'Organizer', url: 'https://calgarywatch.ca', kind: 'official' }], status: 'published', verification: 'source-feed', updatedAt: '2027-01-01',
  start, end: new Date(Date.parse(start) + 2 * HOUR).toISOString(), timezone: 'America/Edmonton', pricing: 'paid', organizer: 'Organizer', address: 'Calgary', ...extra,
});
const EVENTS: Event[] = [
  ev('jazz', 'Late-night jazz at the Ironwood', at(THURSDAY, 1, 21), { venue: 'Ironwood Stage & Grill', neighbourhood: 'Inglewood' }),
  ev('kids', 'Saturday storytime and crafts', at(THURSDAY, 2, 10), { venue: 'Central Library', neighbourhood: 'Downtown', categories: ['family'], pricing: 'free' }),
  ev('flames', 'Flames vs. Oilers', at(THURSDAY, 3, 19), { venue: 'Scotiabank Saddledome', neighbourhood: 'Beltline', categories: ['sports'] }),
];
const picksFor = (now: number, interests: EventInterestId[], going: string[] = []) =>
  buildEventPicks({ entities: EVENTS, occurrences: [], interests, homeArea: 'Beltline', goingIds: new Set(going), now: new Date(now), days: 10, limit: 8 });
const eventsOpts = (extra: Record<string, unknown> = {}) => ({
  recipient: PROFILE.email, displayName: PROFILE.displayName, branding: BRANDING, at: THURSDAY,
  unsubscribeUrl: eventsUnsubscribeUrl(BRANDING.origin, PROFILE.uid, 'a'.repeat(32)),
  picks: picksFor(THURSDAY, ['music', 'sports', 'family'], ['flames']), interests: ['music', 'sports', 'family'] as EventInterestId[], area: 'Beltline', ...extra,
});
const combinedOpts = (extra: Record<string, unknown> = {}) => ({
  summary: homeSummary, displayName: PROFILE.displayName, branding: BRANDING, area: 'Beltline', recipient: PROFILE.email,
  readerSince: PROFILE.weeklyDigestOptInAt, usual: [2, 6, 3],
  unsubscribeAllUrl: allUnsubscribeUrl(BRANDING.origin, PROFILE.uid, 'a'.repeat(32)), unsubscribeMondayUrl: UNSUB,
  unsubscribeEventsUrl: eventsUnsubscribeUrl(BRANDING.origin, PROFILE.uid, 'a'.repeat(32)),
  picks: picksFor(NOW, ['music', 'family']), interests: ['music', 'family'] as EventInterestId[], ...extra,
});

/** Visible text of an email: no head, styles, comments or tags; entities decoded. */
function visible(html: string): string {
  return html
    .replace(/<head[\s\S]*?<\/head>/i, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|h[1-6]|li|td)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
    .replace(/[ \t\u00a0\u200c]+/g, ' ');
}
const order = (text: string, titles: string[]) => titles.map((t) => text.indexOf(t)).filter((i) => i >= 0);
const isSorted = (xs: number[]) => xs.every((x, i) => i === 0 || xs[i - 1] <= x);

// Every variant the senders can produce for this fixture, HTML + text.
function allVariants(): Array<[string, string, string]> {
  const m = mondayOpts();
  const e = eventsOpts();
  const c = combinedOpts();
  return [
    ['monday', renderDigestHtml(m), renderDigestText(m)],
    ['monday-new-look', renderDigestHtml({ ...m, newLook: true }), renderDigestText({ ...m, newLook: true })],
    ['monday-community', renderDigestHtml({ ...m, summary: communitySummary }), renderDigestText({ ...m, summary: communitySummary })],
    ['monday-quiet', renderDigestHtml({ ...m, summary: quietSummary }), renderDigestText({ ...m, summary: quietSummary })],
    ['welcome', renderWelcomeHtml(m), renderWelcomeText(m)],
    ['welcome-both', renderWelcomeHtml({ ...m, offerThursday: false }), renderWelcomeText({ ...m, offerThursday: false })],
    ['thursday', renderEventsHtml(e), renderEventsText(e)],
    ['thursday-new-look', renderEventsHtml({ ...e, newLook: true }), renderEventsText({ ...e, newLook: true })],
    ['combined', renderCombinedHtml(c), renderCombinedText(c)],
    ['combined-new-look', renderCombinedHtml({ ...c, newLook: true }), renderCombinedText({ ...c, newLook: true })],
    ['combined-quiet', renderCombinedHtml({ ...c, summary: quietSummary }), renderCombinedText({ ...c, summary: quietSummary })],
    ['monday-city', renderDigestHtml({ ...m, summary: citySummary }), renderDigestText({ ...m, summary: citySummary })],
  ];
}

// ── Guards that pass today ─────────────────────────────────────────────────

describe('approved copy and hard design bans (guards)', () => {
  it('new-look note is the exact approved copy in HTML and text, in all three registers', () => {
    const approvedBody = 'Hey there. This is our first email in a brand new design, and we’re so grateful to have you as part of the CalgaryWatch community. We hope you like the new look. Tell us what you think by replying right to this email. A real person on our team reads every reply.';
    assert.equal(NEW_LOOK_NOTE.heading, 'Happy new year. New year, new look.');
    assert.equal(NEW_LOOK_NOTE.body, approvedBody);
    assert.equal(NEW_LOOK_NOTE.signoff, 'The CalgaryWatch team');
    for (const [name, html, text] of allVariants().filter(([n]) => n.endsWith('new-look'))) {
      const v = visible(html).replace(/\s+/g, ' ');
      assert.ok(v.includes('Happy new year. New year, new look.'), `${name}: heading`);
      assert.ok(v.includes(approvedBody), `${name}: body`);
      assert.ok(v.includes('The CalgaryWatch team'), `${name}: sign-off`);
      assert.ok(text.replace(/\s+/g, ' ').includes(approvedBody), `${name}: text body`);
      // Placed before the greeting / headline.
      assert.ok(v.indexOf('Happy new year') < v.search(/Good morning, Robin|Hi Robin/), `${name}: note sits above the greeting`);
    }
  });

  it('no banned CSS in any variant: uppercase, positive tracking, rules, pseudo-elements', () => {
    for (const [name, html] of allVariants()) {
      assert.doesNotMatch(html, /text-transform\s*:\s*uppercase/i, `${name}: uppercase`);
      assert.doesNotMatch(html, /letter-spacing\s*:\s*\+?0*[1-9]|letter-spacing\s*:\s*0?\.\d*[1-9]/i, `${name}: positive letter-spacing`);
      assert.doesNotMatch(html, /<hr\b/i, `${name}: <hr>`);
      assert.doesNotMatch(html, /border-(top|bottom)\s*:\s*[1-9]/i, `${name}: hairline rule`);
      assert.doesNotMatch(html, /::?(before|after)\b/, `${name}: pseudo-element`);
      assert.doesNotMatch(visible(html), /\b0[1-9]\s?\/\s/, `${name}: numbered eyebrow`);
      assert.doesNotMatch(visible(html), /(^|\n)\s*[—–-]\s*[A-Z][a-z]+/, `${name}: accent dash before a label`);
    }
  });

  it('no leftover mockup text in the real render paths', () => {
    for (const [name, html, text] of allVariants()) {
      for (const bad of [/Vicky/, /example\.(com|org)/, /Sample address/i, /\bSAMPLE\b/, /lorem/i]) {
        assert.doesNotMatch(html, bad, `${name}: html ${bad}`);
        assert.doesNotMatch(text, bad, `${name}: text ${bad}`);
      }
    }
    // The senders never import the preview fixtures.
    for (const f of ['scripts/digest/weekly.ts', 'scripts/digest/events.ts', 'scripts/alerts/send.ts']) {
      assert.doesNotMatch(readFileSync(f, 'utf8'), /previews?\.(js|ts)|gallery\.(js|ts)|sample-week/, f);
    }
  });

  it('times in the new weather copy use "am/pm", never "a.m./p.m."', () => {
    const j = JSON.parse(readFileSync('tests/fixtures/weather/eccc-citypage-sample-week-2027-01-11.json', 'utf8'));
    const MON = Date.UTC(2027, 0, 11, 15);
    const forecast = parseCityPageJson(j, { now: MON });
    const weather = { forecast, warnings: [], normals: { high: -3, low: -15 } };
    const s = buildDigestSummary({ incidents: [], profile: PROFILE, home: HOME, now: MON });
    const html = renderDigestHtml(mondayOpts({ summary: s, weather }));
    const section = visible(html).split('The week ahead')[1]?.split('Contains information')[0] ?? '';
    assert.ok(section.length > 0);
    assert.doesNotMatch(section, /[ap]\.m\./);
  });
});

// ── Defects found in QA (todo until fixed) ─────────────────────────────────

describe('copy and fact defects (todo until fixed)', () => {
  it('"Nearest first" under Closest to home is true of the rows', () => {
    const v = visible(renderDigestHtml(mondayOpts()));
    assert.match(v, /Nearest first/);
    const section = v.split('Closest to home')[1].split('Worth knowing')[0];
    // 240 m, 620 m, 880 m, 1.05 km, then the older 400 m context row last.
    const idx = order(section, ['Break and enter', 'Water main break', 'Car window', 'Lane closure']);
    assert.ok(isSorted(idx), `rows are not nearest first: ${JSON.stringify(idx)}`);
  });

  it('"Newest first" in the community edition is true of the rows', () => {
    const v = visible(renderDigestHtml(mondayOpts({ summary: communitySummary })));
    const section = v.split('In Beltline')[1]?.split('Worth knowing')[0] ?? v;
    const idx = order(section, ['Break and enter', 'Water main break', 'Car window', 'Lane closure']); // Mon, Sun, Sat, Fri
    assert.ok(isSorted(idx), `rows are not newest first: ${JSON.stringify(idx)}`);
  });

  it('community edition does not print "came in in Beltline"', () => {
    assert.doesNotMatch(visible(renderDigestHtml(mondayOpts({ summary: communitySummary }))), /came in in /);
  });

  it('plain-text report list shows the same reports, in the same order, as the HTML', () => {
    const titles = ['Break and enter', 'Water main break', 'Car window', 'Lane closure', 'Bike stolen'];
    for (const [name, html, text] of [['monday', renderDigestHtml(mondayOpts()), renderDigestText(mondayOpts())], ['combined', renderCombinedHtml(combinedOpts()), renderCombinedText(combinedOpts())]] as const) {
      const shownHtml = titles.filter((t) => visible(html).includes(t)).sort((a, b) => visible(html).indexOf(a) - visible(html).indexOf(b));
      const shownText = titles.filter((t) => text.includes(t)).sort((a, b) => text.indexOf(a) - text.indexOf(b));
      assert.deepEqual(shownText, shownHtml, name);
    }
  });

  it('combined "Near home" does not claim more reports than it shows without a "more" line', () => {
    const v = visible(renderCombinedHtml(combinedOpts()));
    const section = (v.split('Four reports came in')[1] ?? '').split('Out and about')[0];
    assert.ok(section.length > 0, 'Near home section found');
    const shown = ['Break and enter', 'Water main break', 'Car window', 'Lane closure'].filter((t) => section.includes(t)).length;
    assert.ok(shown === 4 || /more came in this week/.test(section), `claims four, shows ${shown}`);
  });

  it('a report labelled "morning" is not counted as overnight in Worth knowing', () => {
    const v = visible(renderDigestHtml(mondayOpts()));
    const mornings = (v.match(/came in \w+ morning/g) ?? []).length;
    const tiles = v.split('Worth knowing')[1] ?? '';
    const morningTile = Number(/(\d+)\s*Morning/.exec(tiles)?.[1] ?? 'NaN');
    if (/Morning/.test(tiles)) assert.equal(morningTile, mornings, 'tile count disagrees with the row labels');
    assert.doesNotMatch(tiles, /All four reports came in between 6 (pm|p\.m\.) and 6 (am|a\.m\.)/);
  });

  it('times read "6 pm", like every other time in the emails', () => {
    for (const [name, html, text] of allVariants()) {
      assert.doesNotMatch(visible(html), /\d [ap]\.m\./, `${name} html`);
      assert.doesNotMatch(text, /\d [ap]\.m\./, `${name} text`);
    }
  });

  it('greeting never doubles the full stop or prints an email address', () => {
    for (const displayName of ['Dr. Smith', 'J.', 'sam.lee@gmail.com']) {
      const t = renderDigestText(mondayOpts({ displayName }));
      const line = t.split('\n').find((l) => l.startsWith('Good ')) ?? '';
      assert.doesNotMatch(line, /\.\.$/, line);
      assert.doesNotMatch(line, /@/, line);
    }
  });

  it('plain-text pick line does not capitalise "In your area" mid-line', () => {
    assert.doesNotMatch(renderEventsText(eventsOpts()), /, In your area/);
  });

  it('interest lists read as English ("live music, sports and family & kids")', () => {
    const t = renderEventsText(eventsOpts());
    // QA round 2: the first regex also rejected the title's own good example
    // ("live music, sports and family & kids"); this one flags only a list whose
    // last item has no "and" before it.
    assert.match(t, /Chosen for [^.]+, with things/);
    assert.doesNotMatch(t, /Chosen for (?:[^.,]+, )+(?![^,.]* and )[^,.]+, with things/, 'no "and" before the last interest');
  });

  it('warm-up callout says "warmer than Thursday", not "up on Thursday"', () => {
    const j = JSON.parse(readFileSync('tests/fixtures/weather/eccc-citypage-sample-week-2027-01-11.json', 'utf8'));
    const forecast = parseCityPageJson(j, { now: Date.UTC(2027, 0, 11, 15) })!;
    const warm = weekFacts(forecast.days.slice(0, 7)).find((f) => f.kind === 'warm');
    assert.ok(warm);
    assert.doesNotMatch(sentence(warm), /degrees up on/);
  });

  it('welcome for both lists does not promise picks that are not in it', () => {
    const v = visible(renderWelcomeHtml(mondayOpts({ offerThursday: false })));
    if (/folded into this email/.test(v)) assert.match(v, /I’m going/, 'claims picks are inside, shows none');
  });

  it('Monday subject lines carry no em dash', { todo: 'src/lib/digest.ts:697 and :701 "... this week — Beltline" / "This week in Calgary — 47 reports"' }, () => {
    for (const s of [homeSummary, citySummary]) assert.doesNotMatch(digestSubject(s), /—/);
  });

  it('quiet and city copy carries no em dash', () => {
    for (const [name, html, text] of allVariants()) {
      assert.doesNotMatch(visible(html), /—/, `${name} html`);
      assert.doesNotMatch(text, /—/, `${name} text`);
    }
  });

  it('an official emergency alert is not signed off "These are reports, not police confirmations."', () => {
    const c = alertPreviewCases().find((x) => x.file === 'alert-emergency.html')!;
    const r = renderAlertEmail(c.alerts, c.now, 'https://calgarywatch.ca', c.ctx);
    assert.doesNotMatch(r.text, /not police confirmations/);
  });
});
