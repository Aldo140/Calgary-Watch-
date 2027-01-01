/**
 * The v4 paper emails: every variant the weekly senders can produce, checked
 * for the things that break silently in an inbox.
 *
 * Monday brief (home, community, city, quiet), welcome (Monday only, both
 * lists, no area), Thursday picks (picks, first, fallback, going-only, no
 * area) and the combined "Your week" (normal, first, quiet + fallback,
 * going-only). Each one is rendered from fixture data and must:
 *
 *   - ship exactly the inline art it references, and nothing from a URL
 *   - stay under the Gmail clip budget
 *   - have exactly one <h1>
 *   - carry the CASL lines (unsubscribe, sender, mailing address) in both parts
 *   - keep every plain-text line within 72 columns, links excepted
 *   - avoid the banned patterns (tracked tiny uppercase labels, numbered eyebrows)
 *
 * Run with: node --import tsx --test tests/digest-paper.test.ts
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildDigestSummary, unsubscribeUrl, type DigestRecipient } from '../src/lib/digest.js';
import { buildEventPicks, type EventInterestId } from '../src/lib/eventPicks.js';
import { allUnsubscribeUrl, eventsUnsubscribeUrl } from '../src/lib/eventsDigest.js';
import type { Event } from '../src/types/discovery.js';
import type { Incident } from '../src/types/index.js';
import {
  combinedEmailContent,
  renderCombinedHtml,
  renderCombinedText,
  renderDigestHtml,
  renderDigestText,
  renderEventsHtml,
  renderEventsText,
  renderWelcomeHtml,
  renderWelcomeText,
  type CombinedEmailOptions,
  type DigestBranding,
  type EventsEmailOptions,
} from '../scripts/digest/render.js';
import {
  conditionsWord,
  mondayHeadline,
  quietRunLabel,
  salutation,
  thursdayHeadline,
  usualSentence,
} from '../scripts/digest/copy.js';
import { digestImages } from '../scripts/digest/art.js';
import { validateImages } from '../scripts/digest/images.js';
import { GMAIL_CLIP_BYTES, htmlBytes } from '../scripts/digest/paper/index.js';

// Monday 17 Aug 2026, 09:00 in Calgary: when the Monday job fires.
const NOW = Date.UTC(2026, 7, 17, 15, 0, 0);
// Thursday 20 Aug 2026, 08:00 in Calgary: when the Thursday job fires.
const THURSDAY = Date.UTC(2026, 7, 20, 14, 0, 0);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const HOME = { lat: 51.0447, lng: -114.0719 };
const north = (metres: number) => ({ lat: HOME.lat + metres / 111_320, lng: HOME.lng });

const BRANDING: DigestBranding = {
  senderName: 'Calgary Watch',
  mailingAddress: '4825 Mount Royal Gate SW, Calgary, AB T3E 6K6',
  supportEmail: 'hello@calgarywatch.ca',
  origin: 'https://calgarywatch.ca',
};

function incident(over: Partial<Incident> & { id: string }): Incident {
  return {
    title: 'A report', description: 'Body', category: 'crime', neighborhood: 'Beltline',
    ...HOME, timestamp: NOW - HOUR, name: 'A neighbour', verified_status: 'unverified',
    report_count: 1, visibility: 'public', data_source: 'community', ...over,
  } as Incident;
}

const SAMPLE: Incident[] = [
  incident({ id: 'p1', title: 'Break and enter on the 200 block', ...north(240), timestamp: NOW - 8 * HOUR, data_source: 'official', source_name: 'Calgary Police Service' }),
  incident({ id: 'p2', title: 'Water main break on 12 Ave', category: 'infrastructure', ...north(300), timestamp: NOW - 30 * HOUR, data_source: 'official', source_name: 'City of Calgary', source_type: 'calgary_water_main_breaks' } as Partial<Incident> & { id: string }),
  incident({ id: 'p3', title: 'Car window smashed in the alley', ...north(880), timestamp: NOW - 52 * HOUR }),
  incident({ id: 'p4', title: 'Lane closure at 12 Ave and 4 St SW', category: 'traffic', ...north(1_050), timestamp: NOW - 76 * HOUR, data_source: 'official', source_name: '511 Alberta' }),
];

const PROFILE: DigestRecipient = {
  uid: 'u1', email: 'vicky@example.com', displayName: 'Vicky Penny', neighborhood: 'Beltline',
  weeklyDigestOptIn: true, weeklyDigestOptInAt: Date.UTC(2026, 6, 2),
};
const CITY_PROFILE: DigestRecipient = { ...PROFILE, uid: 'c1', neighborhood: undefined };

const unsub = unsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32));
const home = buildDigestSummary({ incidents: SAMPLE, profile: PROFILE, home: HOME, now: NOW });
const community = buildDigestSummary({ incidents: SAMPLE, profile: PROFILE, home: null, now: NOW });
const city = buildDigestSummary({ incidents: SAMPLE, profile: CITY_PROFILE, home: null, now: NOW });
const quiet = buildDigestSummary({ incidents: SAMPLE.map((i) => ({ ...i, timestamp: i.timestamp - 9 * DAY })), profile: PROFILE, home: HOME, now: NOW });

const monday = { displayName: PROFILE.displayName, unsubscribeUrl: unsub, branding: BRANDING, recipient: PROFILE.email, readerSince: PROFILE.weeklyDigestOptInAt };

// Events around the Thursday send, the same shape the inventory publishes.
const at = (days: number, hour: number) => new Date(THURSDAY + days * DAY + (hour - 8) * HOUR).toISOString();
const ev = (id: string, title: string, start: string, extra: Partial<Event> = {}): Event => ({
  kind: 'event', id, slug: id, title, summary: '', description: '', categories: [], tags: [],
  sources: [{ name: 'Organizer', url: 'https://example.org', kind: 'official' }], status: 'published', verification: 'source-feed', updatedAt: '2026-08-18',
  start, end: new Date(Date.parse(start) + 2 * HOUR).toISOString(), timezone: 'America/Edmonton', pricing: 'paid', organizer: 'Organizer', address: 'Calgary', ...extra,
} as Event);
const EVENTS: Event[] = [
  ev('jazz', 'Late-night jazz at the Ironwood', at(1, 21), { venue: 'Ironwood Stage', neighbourhood: 'Inglewood' }),
  ev('market', 'Bridgeland night market', at(1, 17), { venue: 'Murdoch Park', neighbourhood: 'Bridgeland', categories: ['food'], pricing: 'free' }),
  ev('kids', 'Saturday storytime and crafts', at(2, 10), { venue: 'Central Library', neighbourhood: 'Downtown', categories: ['family'], pricing: 'free' }),
  ev('flames', 'Flames vs. Oilers', at(3, 19), { venue: 'Scotiabank Saddledome', neighbourhood: 'Beltline', categories: ['sports'] }),
  ev('talk', 'Author talk: the Bow River, upstream', at(5, 19), { venue: 'Memorial Park Library', neighbourhood: 'Beltline' }),
];
const picksFor = (interests: EventInterestId[], going: string[] = [], homeArea = 'Beltline', now = THURSDAY, days = 10) =>
  buildEventPicks({ entities: EVENTS, occurrences: [], interests, homeArea, goingIds: new Set(going), now: new Date(now), days, limit: 8 });
const thursdayBase = {
  displayName: PROFILE.displayName, branding: BRANDING, at: THURSDAY, recipient: PROFILE.email,
  unsubscribeUrl: eventsUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)),
};
const combinedBase = {
  summary: home, displayName: PROFILE.displayName, branding: BRANDING, area: 'Beltline', recipient: PROFILE.email,
  unsubscribeAllUrl: allUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)),
  unsubscribeMondayUrl: unsub,
  unsubscribeEventsUrl: eventsUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)),
};
const mondayPicks = (interests: EventInterestId[], going: string[] = []) => picksFor(interests, going, 'Beltline', NOW, 7);

interface Variant { name: string; html: string; text: string; unsubscribe: string }
const VARIANTS: Variant[] = [];
const add = (name: string, html: string, text: string, unsubscribe: string) => VARIANTS.push({ name, html, text, unsubscribe });

for (const [name, summary] of [['monday-home', home], ['monday-community', community], ['monday-city', city], ['monday-quiet', quiet]] as const) {
  const o = { ...monday, summary, offerThursday: true, usual: [2, 6, 3] };
  add(name, renderDigestHtml(o), renderDigestText(o), unsub);
}
for (const [name, o] of [
  ['welcome-safety', { ...monday, summary: home, offerThursday: true }],
  ['welcome-both', { ...monday, summary: home, offerThursday: false }],
  ['welcome-city', { ...monday, summary: city, offerThursday: true }],
] as const) add(name, renderWelcomeHtml(o), renderWelcomeText(o), unsub);
const THURSDAYS: Array<[string, EventsEmailOptions]> = [
  ['thursday-picks', { ...thursdayBase, picks: picksFor(['music', 'sports', 'family'], ['flames']), interests: ['music', 'sports', 'family'] as EventInterestId[], area: 'Beltline' }],
  ['thursday-first', { ...thursdayBase, picks: picksFor(['music']), interests: ['music'] as EventInterestId[], area: 'Beltline', first: true, offerMonday: true }],
  ['thursday-fallback', { ...thursdayBase, picks: picksFor(['outdoors']), fallback: picksFor([]), interests: ['outdoors'] as EventInterestId[], area: 'Beltline', offerMonday: true }],
  ['thursday-going-only', { ...thursdayBase, picks: { ...picksFor(['outdoors'], ['flames']), picks: [] }, fallback: { going: [], picks: [], considered: 0 }, interests: ['outdoors'] as EventInterestId[], area: 'Beltline' }],
  ['thursday-no-area', { ...thursdayBase, picks: picksFor(['food', 'family'], [], ''), interests: ['food', 'family'] as EventInterestId[], area: '' }],
];
for (const [name, o] of THURSDAYS) add(name, renderEventsHtml(o), renderEventsText(o), o.unsubscribeUrl);
const COMBINEDS: Array<[string, CombinedEmailOptions]> = [
  ['combined', { ...combinedBase, picks: mondayPicks(['music', 'family', 'food']), interests: ['music', 'family', 'food'] as EventInterestId[] }],
  ['combined-first', { ...combinedBase, picks: mondayPicks(['music'], ['jazz']), interests: ['music'] as EventInterestId[], firstCombined: true }],
  ['combined-quiet-fallback', { ...combinedBase, summary: quiet, picks: mondayPicks(['outdoors']), fallback: mondayPicks([]), interests: ['outdoors'] as EventInterestId[] }],
  ['combined-going-only', { ...combinedBase, picks: { ...mondayPicks(['outdoors'], ['flames']), picks: [] }, fallback: { going: [], picks: [], considered: 0 }, interests: ['outdoors'] as EventInterestId[] }],
];
for (const [name, o] of COMBINEDS) add(name, renderCombinedHtml(o), renderCombinedText(o), o.unsubscribeAllUrl);

describe('every paper variant', () => {
  it('renders all sixteen', () => assert.equal(VARIANTS.length, 16));

  for (const v of VARIANTS) {
    describe(v.name, () => {
      it('ships exactly the inline art it shows, none from a URL', () => {
        const problems = validateImages(v.html, digestImages(v.html));
        assert.deepEqual(problems, [], problems.map((p) => `${p.kind}: ${p.detail}`).join('; '));
        assert.ok(!/<img[^>]+src="https?:/i.test(v.html));
        assert.ok(!/url\(\s*['"]?https?:[^)]*\.(png|jpe?g|gif|webp)/i.test(v.html), 'no remote background images');
      });

      it('fits under the Gmail clip budget', () => {
        assert.ok(htmlBytes(v.html) < GMAIL_CLIP_BYTES, `${Math.round(htmlBytes(v.html) / 1024)} KB`);
      });

      it('has exactly one h1', () => {
        assert.equal((v.html.match(/<h1[\s>]/g) ?? []).length, 1);
      });

      it('carries the CASL lines in both parts', () => {
        assert.ok(v.html.includes(`href="${v.unsubscribe.replace(/&/g, '&amp;')}"`) || v.html.includes(`href="${v.unsubscribe}"`), 'unsubscribe link');
        assert.ok(v.text.includes(v.unsubscribe), 'text unsubscribe');
        for (const part of [v.html, v.text]) {
          assert.ok(part.includes('4825 Mount Royal Gate SW'), 'mailing address');
          assert.ok(part.includes('Calgary Watch'), 'sender name');
        }
      });

      it('never prints the full recipient address', () => {
        assert.ok(!v.html.includes('vicky@example.com'));
        assert.ok(v.html.includes('v•••@example.com'));
      });

      it('keeps plain text within 72 columns, links excepted', () => {
        const long = v.text.split('\n').filter((line) => line.length > 72 && !/https?:\/\//.test(line));
        assert.deepEqual(long, []);
        assert.ok(!/^[-=_*]{4,}$/m.test(v.text), 'no ASCII rules');
        assert.ok(!/<[a-z][^>]*>/i.test(v.text), 'no HTML in the text part');
      });

      it('avoids the banned patterns', () => {
        assert.ok(!/text-transform:\s*uppercase/i.test(v.html), 'no uppercase labels');
        assert.ok(!/>\s*0[1-9]\s*</.test(v.html), 'no numbered eyebrows');
        assert.ok(!/undefined|NaN|\[object Object\]/.test(v.html + v.text), 'no leaked placeholders');
      });

      it('links only to real destinations', () => {
        for (const [, url] of v.html.matchAll(/href="([^"]+)"/g)) {
          assert.match(url, /^(https:\/\/|mailto:|#)/, url);
        }
      });
    });
  }
});

describe('Monday brief facts', () => {
  const html = renderDigestHtml({ ...monday, summary: home, usual: [2, 6, 3] });
  const text = renderDigestText({ ...monday, summary: home, usual: [2, 6, 3] });

  it('gives 311 and open-data rows no metre distance', () => {
    const row = html.slice(html.indexOf('Water main break on 12 Ave'), html.indexOf('Water main break on 12 Ave') + 1500);
    assert.ok(!/300\s*m\b/.test(row), 'a centroid row must not print a distance');
    assert.match(text, /Water main break on 12 Ave\. Water, in your community/);
  });

  it('prints a measured distance for a report with a real location', () => {
    assert.match(html, /240\s*m/);
    assert.match(text, /240 metres from home/);
  });

  it('shows the usual range only when three earlier weeks were given', () => {
    assert.match(html, /Your usual: 2 to 6 a week/);
    assert.ok(!renderDigestHtml({ ...monday, summary: home }).includes('Your usual'));
    assert.ok(!renderDigestHtml({ ...monday, summary: home, usual: [1, 2] }).includes('Your usual'));
  });

  it('says how long they have been reading, from the real signup date', () => {
    assert.match(html, /Reading the Monday brief since July 2026/);
    assert.ok(!renderDigestHtml({ ...monday, summary: home, readerSince: null }).includes('Reading the Monday brief since'));
  });

  it('never prints the reader’s street address', () => {
    assert.ok(html.includes('We never print your street address'));
  });

  it('asks a city reader for their neighbourhood and does not invent distances', () => {
    const c = renderDigestHtml({ ...monday, summary: city });
    assert.match(c, /Add your neighbourhood and next Monday is yours\./);
    assert.ok(!/\d\s*(m|km) from home/.test(c));
  });

  it('offers Thursday picks only to readers who are not on it', () => {
    assert.ok(renderDigestHtml({ ...monday, summary: home, offerThursday: true }).includes('plans?email=thursday'));
    assert.ok(!renderDigestHtml({ ...monday, summary: home, offerThursday: false }).includes('Add Thursdays'));
  });

  it('keeps the admin preview out of subscriber links', () => {
    const preview = renderDigestHtml({ ...monday, summary: home, adminPreview: true });
    assert.match(preview, /Internal preview for CalgaryWatch administrators/);
    assert.match(preview, /\/admin"/);
  });
});

describe('Thursday picks facts', () => {
  it('links I’m going to the listing, where the button really is', () => {
    const [, o] = THURSDAYS[0];
    const html = renderEventsHtml(o);
    for (const item of o.picks.picks) assert.ok(html.includes(`href="https://calgarywatch.ca${item.path}"`), item.title);
    assert.match(html, /Opens the listing\. Tap “I’m going” there/);
  });

  it('puts the reader’s own plans on yellow stubs with a true countdown', () => {
    const html = renderEventsHtml(THURSDAYS[0][1]);
    assert.match(html, /You’re going/);
    assert.match(html, /In 3 days/); // Flames on Sunday, sent Thursday.
  });

  it('says “this weekend” only when every pick falls Friday to Sunday', () => {
    assert.equal(thursdayHeadline({ area: 'Beltline', mode: 'picks', weekendOnly: true }).text, 'What’s on near Beltline this weekend.');
    assert.equal(thursdayHeadline({ area: 'Beltline', mode: 'picks', weekendOnly: false }).text, 'What’s on near Beltline in the next ten days.');
    for (const [name, o] of THURSDAYS) {
      if (o.picks.picks.length === 0) continue;
      const list = name === 'thursday-fallback' ? o.fallback!.picks : o.picks.picks;
      const weekendOnly = [...list, ...o.picks.going].every((p) => ['Fri', 'Sat', 'Sun'].includes(
        new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Edmonton', weekday: 'short' }).format(new Date(p.start)).slice(0, 3)));
      const html = renderEventsHtml(o);
      assert.equal(/this weekend\./.test(html.slice(0, html.indexOf('</h1>'))), weekendOnly, name);
    }
  });

  it('opens the first Thursday with the hello, and only the first', () => {
    assert.match(renderEventsText(THURSDAYS[1][1]), /Welcome to Thursday picks\./);
    assert.ok(!renderEventsText(THURSDAYS[0][1]).includes('Welcome to Thursday picks.'));
  });

  it('says plainly when nothing matched, then lists what else is on', () => {
    const text = renderEventsText(THURSDAYS[2][1]);
    assert.match(text, /Nothing we’ve checked with an organizer matches your interests/);
    assert.match(text, /Also On in Calgary/);
  });

  it('asks a reader with no area for one', () => {
    assert.match(renderEventsHtml(THURSDAYS[4][1]), /Tell us your neighbourhood and picks near home come first\./);
  });
});

describe('Your week facts', () => {
  const [, o] = COMBINEDS[0];
  const html = renderCombinedHtml(o);

  it('keeps the three unsubscribe routes', () => {
    assert.match(html, />Unsubscribe from both</);
    assert.match(html, />Only stop safety reports</);
    assert.match(html, />Only stop event picks</);
  });

  it('folds the paper between near home and out and about', () => {
    assert.ok(html.indexOf('id="near-home"') < html.indexOf('id="out-and-about"'));
    assert.match(html, /Tap “I’m going” on any event to get a reminder here next Monday\./);
  });

  it('explains the merge once, on the first combined email', () => {
    assert.match(renderCombinedHtml(COMBINEDS[1][1]), /One email a week instead of two/);
    assert.ok(!html.includes('One email a week instead of two'));
  });

  it('uses the same subject the sender logs', () => {
    assert.ok(html.includes(`<title>${combinedEmailContent(o).subject.replace(/&/g, '&amp;').replace(/'/g, '&#39;')}</title>`));
  });
});

describe('Monday copy', () => {
  const days = (counts: number[]) => counts.map((count, i) => ({ label: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i], count, start: NOW + i * DAY }));

  it('greets by the Calgary clock', () => {
    assert.equal(salutation(NOW, 'Vicky'), 'Good morning, Vicky.');
  });

  it('counts a quiet run honestly', () => {
    assert.equal(quietRunLabel(days([0, 0, 0, 0, 1, 2, 2])), '4 days, nothing');
    assert.equal(quietRunLabel(days([0, 0, 0, 0, 0, 0, 0])), 'All 7 days, nothing');
    assert.equal(quietRunLabel(days([1, 0, 1, 0, 1, 0, 1])), null);
  });

  it('compares with the usual range without overstating it', () => {
    assert.match(usualSentence(9, 2, 6), /Above your usual/);
    assert.match(usualSentence(1, 2, 6), /Below your usual/);
    assert.match(usualSentence(4, 2, 6), /Inside your usual/);
  });

  it('calls an empty week calm and writes a quiet headline', () => {
    assert.equal(conditionsWord(quiet, days([0, 0, 0, 0, 0, 0, 0])), 'Calm');
    assert.match(mondayHeadline(quiet, days([0, 0, 0, 0, 0, 0, 0])).text, /quiet week/i);
  });
});

describe('usual-range bars in dark mode (QA)', async () => {
  const { usualRange } = await import('../scripts/digest/paper/digest.js');
  it('gives this week’s navy bar a dark-mode class so it does not vanish on a navy card', () => {
    const html = usualRange({ title: 'Your usual', sentence: 's', low: 2, high: 6, weeks: [{ label: 'Last week', count: 3 }, { label: 'This week', count: 4, current: true }] });
    const bars = html.match(/<div class="cw-tile[^"]*" style="height:\d+px;background:[^;]+;/g) ?? [];
    assert.equal(bars.length, 2);
    assert.match(bars[1], /cw-heat3/);
    assert.doesNotMatch(bars[0], /cw-heat3/);
  });
});
