/**
 * Edge-case fuzz for every v4 paper email renderer.
 *
 * Each renderer (Monday brief, welcome, Thursday picks, "Your week", instant
 * alerts, every lifecycle notice) is fed missing, empty, huge and hostile
 * data: no reports, 50 reports, very long titles, emoji, RTL and bidi
 * controls, HTML/script in titles and names, & and quotes in URLs, missing or
 * broken photos, events with no time/venue/price, midnight and year-boundary
 * dates, Sunday late night UTC, negative and NaN distances, a null home.
 *
 * Every rendered email must:
 *   - not throw
 *   - escape every hostile string (no live <script>, <img src=x>, or broken
 *     attribute), and never double-escape (&amp;amp;) in HTML or leak
 *     entities (&amp; &lt; &#39;) into the plain-text part
 *   - never print "undefined", "NaN", "null", "Infinity" or "[object Object]"
 *   - stay under the Gmail clip budget (100 KB)
 *   - keep exactly one <h1>
 *   - link only to https:, mailto: or in-page targets
 *   - have a sensible plain-text part (non-empty, no HTML tags, CASL lines)
 *
 * Tests marked `todo` pin a finding from the QA pass (docs/email-v4 fuzz
 * lens): they report but do not fail the suite until the fix lands.
 *
 * Fixtures only, no network, no Firestore, no send.
 * Run with: node --import tsx --test tests/email-v4-fuzz.test.ts
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildDigestSummary, unsubscribeUrl, type DigestRecipient } from '../src/lib/digest.js';
import { buildEventPicks, type EventInterestId, type EventPicks, type PickItem } from '../src/lib/eventPicks.js';
import { allUnsubscribeUrl, eventsUnsubscribeUrl } from '../src/lib/eventsDigest.js';
import type { Event } from '../src/types/discovery.js';
import type { Incident } from '../src/types/index.js';
import type { AlertPreferences } from '../src/lib/alerts.js';
import {
  renderCombinedHtml, renderCombinedText, renderDigestHtml, renderDigestText, renderEventsHtml, renderEventsText,
  renderWelcomeHtml, renderWelcomeText, type CombinedEmailOptions, type DigestBranding, type DigestOptions, type EventsEmailOptions,
} from '../scripts/digest/render.js';
import { renderAlertEmail } from '../scripts/alerts/render.js';
import { digestImages } from '../scripts/digest/art.js';
import { validateImages } from '../scripts/digest/images.js';
import { GMAIL_CLIP_BYTES, htmlBytes } from '../scripts/digest/paper/index.js';
import * as paper from '../scripts/digest/paper/index.js';
import { renderNotice, noticePlain, type NoticeSpec } from '../scripts/digest/paper/notices.js';
import { approvalEmail } from '../src/lib/claimApprovalEmail.js';
import { vendorConfirmationEmail } from '../src/lib/vendorAccount.js';
import { buildFeatureLead, leadEmailForBusiness, leadReceiptForReader } from '../src/lib/featureLeads.js';
import { followupEmail as pickFollowup } from '../src/lib/cwPicks.js';
import { WEBINAR_BRANDING, confirmationEmail, followupEmail, reminderDayBefore, reminderHourBefore } from '../src/lib/adsWebinar.js';
import { featureBySlug } from '../src/lib/features.js';
import { readFileSync } from 'node:fs';
import * as wx from '../scripts/digest/paper/weather.js';

// ── Hostile strings ─────────────────────────────────────────────────────────

const XSS = '<script>alert("x")</script><img src=x onerror=alert(1)>';
const ATTR = '" onmouseover="alert(1)" data-x=\'';
const AMP = 'Tom & Jerry’s "Café" <b>bold</b> & co.';
const EMOJI = '🔥🚒 Fire on 17 Ave 👨‍👩‍👧‍👦 🇨🇦';
const RTL = 'حريق في الشارع الرئيسي \u202Egnp.exe\u202C';
const LONG = 'A very long report title that keeps going '.repeat(40).trim();
const CTRL = 'Line one\r\nBcc: x@evil.test\u0000\u0007\u200B end';
const HOSTILE = [XSS, ATTR, AMP, EMOJI, RTL, LONG, CTRL];

// ── Shared fixture data ─────────────────────────────────────────────────────

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const HOME = { lat: 51.0447, lng: -114.0719 };
const north = (metres: number) => ({ lat: HOME.lat + metres / 111_320, lng: HOME.lng });

/** Monday Jan 4 2027, 09:00 Calgary (UTC-6): the first live Monday send. */
const MON = Date.UTC(2027, 0, 4, 15);
/** Thursday Jan 7 2027, 08:00 Calgary: the first live Thursday send. */
const THU = Date.UTC(2027, 0, 7, 14);
/** Dates worth trying around the boundaries. */
const DATES: Array<[string, number]> = [
  ['first live Monday', MON],
  ['Dec 31 23:59 Calgary', Date.UTC(2027, 0, 1, 5, 59)],
  ['Jan 1 00:00 Calgary', Date.UTC(2027, 0, 1, 6, 0)],
  ['Sunday 23:30 Calgary (Monday 05:30 UTC)', Date.UTC(2027, 0, 4, 5, 30)],
  ['Monday 00:00 UTC (Sunday 18:00 Calgary)', Date.UTC(2027, 0, 4, 0, 0)],
  ['Mar 14 2027 (US DST day; Calgary stays UTC-6)', Date.UTC(2027, 2, 14, 15)],
  ['Nov 7 2027 (DST-end-looking Sunday)', Date.UTC(2027, 10, 7, 8)],
  ['Feb 29 2028 (leap day)', Date.UTC(2028, 1, 29, 15)],
];

const BRANDING: DigestBranding = {
  senderName: 'Calgary Watch', mailingAddress: '4825 Mount Royal Gate SW, Calgary, AB T3E 6K6',
  supportEmail: 'hello@calgarywatch.ca', origin: 'https://calgarywatch.ca',
};
const PROFILE: DigestRecipient = {
  uid: 'u1', email: 'vicky@example.com', displayName: 'Vicky Penny', neighborhood: 'Beltline',
  weeklyDigestOptIn: true, weeklyDigestOptInAt: Date.UTC(2026, 6, 2),
};
const CITY: DigestRecipient = { ...PROFILE, uid: 'c1', neighborhood: undefined };

function incident(over: Partial<Incident> & { id: string }, now = MON): Incident {
  return {
    title: 'A report', description: 'Body', category: 'crime', neighborhood: 'Beltline',
    ...HOME, timestamp: now - HOUR, name: 'A neighbour', verified_status: 'unverified',
    report_count: 1, visibility: 'public', data_source: 'community', ...over,
  } as Incident;
}

/** One hostile incident per string, spread over the week and the rings. */
function hostileIncidents(now = MON): Incident[] {
  return HOSTILE.map((s, k) => incident({
    id: `h${k}`, title: s, description: s, neighborhood: k % 2 ? s : 'Beltline', name: s,
    source_name: s, source_url: k % 3 === 0 ? 'https://example.org/a?b=1&c="2"&d=<x>' : undefined,
    image_url: k % 2 ? 'https://broken.invalid/missing.jpg' : 'not a url',
    ...north(50 + k * 200), timestamp: now - (k + 1) * 11 * HOUR,
    data_source: k % 2 ? 'official' : 'community',
    category: (['crime', 'traffic', 'infrastructure', 'weather', 'emergency', 'crime', 'traffic'] as const)[k],
  }, now));
}

function manyIncidents(n: number, now = MON): Incident[] {
  return Array.from({ length: n }, (_, k) => incident({
    id: `m${k}`, title: `${k % 5 === 0 ? LONG : `Report number ${k}`} ${k % 7 === 0 ? EMOJI : ''}`.trim(),
    ...north(20 + (k * 97) % 4000), timestamp: now - ((k * 37) % (7 * 24)) * HOUR - 60_000,
    category: (['crime', 'traffic', 'infrastructure', 'weather', 'emergency'] as const)[k % 5],
    neighborhood: k % 3 ? 'Beltline' : 'Mission',
  }, now));
}

/** Records a feed could plausibly publish with broken fields. */
function brokenIncidents(now = MON): Incident[] {
  return [
    incident({ id: 'b1', title: '', description: '' }, now),
    incident({ id: 'b2', title: '   ', neighborhood: '' }, now),
    incident({ id: 'b3', title: 'No neighbourhood', neighborhood: undefined as unknown as string }, now),
    incident({ id: 'b5', title: 'Zero timestamp age', timestamp: now }, now),
    incident({ id: 'b6', title: 'Midnight report', timestamp: now - ((now % DAY) - 6 * HOUR) }, now),
    incident({ id: 'b7', title: 'Report count zero', report_count: 0 }, now),
    incident({ id: 'b8', title: 'Null source name', source_name: null as unknown as string, data_source: 'official' }, now),
  ];
}

const unsub = unsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32));
const mondayBase = { unsubscribeUrl: unsub, branding: BRANDING, recipient: PROFILE.email, readerSince: PROFILE.weeklyDigestOptInAt };

// ── Events ──────────────────────────────────────────────────────────────────

const ev = (id: string, title: string, start: string, extra: Partial<Event> = {}): Event => ({
  kind: 'event', id, slug: id, title, summary: '', description: '', categories: ['music'], tags: [],
  sources: [{ name: 'Organizer', url: 'https://example.org', kind: 'official' }], status: 'published', verification: 'source-feed', updatedAt: '2027-01-01',
  start, end: Number.isFinite(Date.parse(start)) ? new Date(Date.parse(start) + 2 * HOUR).toISOString() : start, timezone: 'America/Edmonton', pricing: 'paid', organizer: 'Organizer', address: 'Calgary', ...extra,
} as Event);
const at = (base: number, days: number, hour: number, minute = 0) => new Date(base + days * DAY + hour * HOUR + minute * 60_000 - (base % DAY) + 6 * HOUR).toISOString();

function hostileEvents(base = THU): Event[] {
  return HOSTILE.map((s, k) => ev(`e${k}`, s, at(base, 1 + (k % 4), 19), {
    summary: s, venue: k % 2 ? s : undefined, neighbourhood: k % 3 ? s : undefined, organizer: s,
    pricing: k % 2 ? 'unknown' : 'free', tickets: k % 2 ? 'https://tix.example/?a=1&b="q"' : undefined,
    image: k % 2 ? { src: 'https://broken.invalid/x.jpg', alt: s } : undefined,
  }));
}
function edgeEvents(base = THU): Event[] {
  return [
    ev('midnight', 'Starts at midnight', at(base, 2, 0)),
    ev('2359', 'Starts at 11:59 pm', at(base, 1, 23, 59)),
    ev('dateonly', 'Date-only listing', at(base, 2, 0), { schedulePrecision: 'date' }),
    ev('novenue', 'No venue, no price', at(base, 3, 14), { venue: undefined, organizer: '', pricing: 'unknown', address: '' }),
    ev('nye', 'New Year’s Eve party', '2026-12-31T21:00:00-07:00'),
    ev('nyd', 'New Year’s Day polar dip', '2027-01-01T00:00:00-07:00'),
    ev('multiday', 'Ten-day festival', at(base, 1, 10), { end: new Date(base + 10 * DAY).toISOString() }),
    ev('endbeforestart', 'End before start', at(base, 2, 20), { end: at(base, 2, 18) }),
    ev('cancelled', 'Cancelled show', at(base, 2, 20), { cancelled: true }),
    ev('badstart', 'Unparseable start', 'sometime soon'),
  ];
}
const picksFrom = (entities: Event[], interests: EventInterestId[], now: number, days = 10, going: string[] = []) =>
  buildEventPicks({ entities, occurrences: [], interests, homeArea: 'Beltline', goingIds: new Set(going), now: new Date(now), days, limit: 8 });

/** PickItems straight in, past every filter buildEventPicks applies. */
function rawPick(over: Partial<PickItem>): PickItem {
  return {
    key: 'k', entityId: 'k', kind: 'event', title: 'A pick', summary: '', path: '/events/k',
    start: at(THU, 1, 19), end: at(THU, 1, 21), free: false, interests: ['music'], matched: ['music'], distanceM: 1200, ...over,
  } as PickItem;
}
const RAW_PICKS: PickItem[] = [
  rawPick({ key: 'r1', title: XSS, venue: ATTR, neighbourhood: RTL, organizer: AMP }),
  rawPick({ key: 'r2', title: LONG, distanceM: -250 }),
  rawPick({ key: 'r3', title: EMOJI, distanceM: null }),
  rawPick({ key: 'r4', title: 'No venue no organizer', venue: undefined, organizer: undefined, neighbourhood: undefined, distanceM: null }),
  rawPick({ key: 'r7', title: 'Path with quotes', path: '/events/a"b&c<d>' }),
  rawPick({ key: 'r8', title: 'Zero distance', distanceM: 0 }),
  rawPick({ key: 'r9', title: 'Huge distance', distanceM: 9_999_999 }),
];

const eventsBase = {
  displayName: PROFILE.displayName, branding: BRANDING, recipient: PROFILE.email,
  unsubscribeUrl: eventsUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)),
};
const combinedUrls = {
  unsubscribeAllUrl: allUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)),
  unsubscribeMondayUrl: unsub,
  unsubscribeEventsUrl: eventsUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)),
};

// ── The audit every email must pass ─────────────────────────────────────────

/** Rendered text a reader (or screen reader) sees: body text plus attribute values people hear or see. */
function visibleText(html: string): string {
  const body = html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const attrs = [...body.matchAll(/\s(?:alt|title|aria-label)="([^"]*)"/g)].map((m) => m[1]).join(' ');
  return `${body.replace(/<[^>]+>/g, ' ')} ${attrs}`;
}

const LEAK = /\b(undefined|NaN|null|Infinity)\b|\[object Object\]/;

function htmlProblems(html: string, opts: { h1?: number; hostile?: boolean } = {}): string[] {
  const out: string[] = [];
  const bytes = htmlBytes(html);
  if (bytes >= GMAIL_CLIP_BYTES) out.push(`over the clip budget: ${Math.round(bytes / 1024)} KB`);
  const h1s = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1s !== (opts.h1 ?? 1)) out.push(`h1 count ${h1s}`);
  const leak = visibleText(html).match(LEAK);
  if (leak) out.push(`leaked "${leak[0]}" near: ${visibleText(html).slice(Math.max(0, (leak.index ?? 0) - 60), (leak.index ?? 0) + 40).replace(/\s+/g, ' ')}`);
  for (const m of html.matchAll(/="(undefined|NaN|null|Infinity)"|:\s*NaN(px)?\b|NaNpx/g)) out.push(`bad attribute/style: ${m[0]}`);
  if (/<script\b/i.test(html)) out.push('live <script>');
  if (/<img[^>]+src=x\b/i.test(html)) out.push('live hostile <img>');
  if (/<b>bold<\/b>/.test(html)) out.push('unescaped <b> from data');
  for (const [tag] of html.matchAll(/<[a-z][^>]*>/gi)) {
    // Drop quoted attribute values (escaped data lives there); what is left is markup.
    const bare = tag.replace(/"[^"]*"/g, '""').replace(/'[^']*'/g, "''");
    if (/\son[a-z]+\s*=/i.test(bare)) { out.push(`live event-handler attribute: ${tag.slice(0, 120)}`); break; }
    if (/\sdata-x=/i.test(bare)) { out.push(`attribute injected from data: ${tag.slice(0, 120)}`); break; }
  }
  if (/&amp;(amp|lt|gt|quot|#39);/.test(html)) out.push(`double-escaped entity: ${html.match(/&amp;(amp|lt|gt|quot|#39);/)![0]}`);
  for (const [, url] of html.matchAll(/href="([^"]*)"/g)) {
    if (!/^(https:\/\/|mailto:|tel:\d+$|#)/.test(url)) out.push(`bad href ${url.slice(0, 80)}`);
    if (/[<>\s]/.test(url)) out.push(`unsafe char in href ${url.slice(0, 80)}`);
    if (/&(?!(amp|quot|lt|gt|#39|#\d+|#x[0-9a-f]+);)/i.test(url)) out.push(`raw & in href ${url.slice(0, 80)}`);
  }
  if (opts.hostile !== false) {
    // A cid that is referenced must be shipped, no remote image.
    if (/<img[^>]+src="https?:/i.test(html)) out.push('remote <img>');
  }
  return out;
}

function textProblems(text: string, opts: { casl?: boolean } = {}): string[] {
  const out: string[] = [];
  if (!text || text.trim().length < 80) out.push('plain text part nearly empty');
  const leak = text.match(LEAK);
  if (leak) out.push(`text leaked "${leak[0]}" near: ${text.slice(Math.max(0, (leak.index ?? 0) - 60), (leak.index ?? 0) + 40).replace(/\s+/g, ' ')}`);
  const ent = text.match(/&(amp|lt|gt|quot|#39|nbsp);/);
  if (ent) out.push(`HTML entity in text: ${ent[0]}`);
  if (/<(a|td|table|div|span|p|br)\b[^>]*>/i.test(text)) out.push('markup in text part');
  if (opts.casl !== false) {
    if (!text.includes('4825 Mount Royal Gate SW') && !text.includes('Calgary, AB')) out.push('text missing mailing address');
  }
  return out;
}

function audit(html: string, text: string, opts: { h1?: number; casl?: boolean } = {}): string[] {
  return [...htmlProblems(html, opts), ...textProblems(text, opts)];
}

function assertClean(problems: string[]): void {
  assert.deepEqual(problems, [], problems.join('\n'));
}

function assertImages(html: string): void {
  const problems = validateImages(html, digestImages(html));
  assert.deepEqual(problems, [], problems.map((p) => `${p.kind}: ${p.detail}`).join('; '));
}

// ── Monday brief + welcome ──────────────────────────────────────────────────

type SummaryCase = [string, () => ReturnType<typeof buildDigestSummary>];
const summaryCases = (now: number): SummaryCase[] => [
  ['no reports, home', () => buildDigestSummary({ incidents: [], profile: PROFILE, home: HOME, now })],
  ['no reports, null home', () => buildDigestSummary({ incidents: [], profile: PROFILE, home: null, now })],
  ['no reports, city', () => buildDigestSummary({ incidents: [], profile: CITY, home: null, now })],
  ['hostile reports, home', () => buildDigestSummary({ incidents: hostileIncidents(now), profile: PROFILE, home: HOME, now })],
  ['hostile reports, null home', () => buildDigestSummary({ incidents: hostileIncidents(now), profile: PROFILE, home: null, now })],
  ['hostile reports, city', () => buildDigestSummary({ incidents: hostileIncidents(now), profile: CITY, home: null, now })],
  ['50 reports, home', () => buildDigestSummary({ incidents: manyIncidents(50, now), profile: PROFILE, home: HOME, now })],
  ['50 reports, city', () => buildDigestSummary({ incidents: manyIncidents(50, now), profile: CITY, home: null, now })],
  ['broken records, home', () => buildDigestSummary({ incidents: brokenIncidents(now), profile: PROFILE, home: HOME, now })],
  ['hostile neighbourhood name', () => buildDigestSummary({ incidents: hostileIncidents(now), profile: { ...PROFILE, neighborhood: XSS }, home: null, now })],
  ['street address typed as area', () => buildDigestSummary({ incidents: manyIncidents(5, now), profile: { ...PROFILE, neighborhood: '123 Main St SW' }, home: null, now })],
];

const NAMES: Array<string | undefined> = [undefined, '', '   ', XSS, EMOJI, RTL, LONG, 'O’Brien & "Sons"'];

describe('Monday brief: no throw, escaped, no leaks, under 100 KB', () => {
  for (const [label, make] of summaryCases(MON)) {
    it(label, () => {
      const summary = make();
      for (const displayName of [PROFILE.displayName, XSS]) {
        const o: DigestOptions = { ...mondayBase, summary, displayName, offerThursday: true, usual: [2, 6, 3] };
        const html = renderDigestHtml(o);
        const text = renderDigestText(o);
        assertClean(audit(html, text));
        assertImages(html);
      }
    });
  }

  it('every display name shape', () => {
    const summary = buildDigestSummary({ incidents: manyIncidents(6), profile: PROFILE, home: HOME, now: MON });
    for (const displayName of NAMES) {
      const o = { ...mondayBase, summary, displayName };
      assertClean(audit(renderDigestHtml(o), renderDigestText(o)));
    }
  });

  it('usual-range edge values', () => {
    const summary = buildDigestSummary({ incidents: manyIncidents(6), profile: PROFILE, home: HOME, now: MON });
    for (const usual of [[], [0, 0, 0], [1_000_000, 0, 3], [-1, 2, 3]] as number[][]) {
      const o = { ...mondayBase, summary, displayName: 'Vicky', usual };
      assertClean(audit(renderDigestHtml(o), renderDigestText(o)));
    }
  });

  it('readerSince edge values', () => {
    const summary = buildDigestSummary({ incidents: [], profile: PROFILE, home: HOME, now: MON });
    for (const readerSince of [null, 0, Number.NaN, MON + DAY, Date.UTC(2026, 11, 31, 23, 59)]) {
      const o = { ...mondayBase, summary, displayName: 'Vicky', readerSince };
      assertClean(audit(renderDigestHtml(o), renderDigestText(o)));
    }
  });

  it('recipient address edge values', () => {
    const summary = buildDigestSummary({ incidents: [], profile: PROFILE, home: HOME, now: MON });
    for (const recipient of [undefined, '', 'no-at-sign', '@example.com', `"${XSS}"@example.com`, 'a@b']) {
      const o = { ...mondayBase, summary, recipient };
      assertClean(audit(renderDigestHtml(o), renderDigestText(o)));
    }
  });

  for (const [label, now] of DATES) {
    it(`date boundary: ${label}`, () => {
      for (const [, make] of summaryCases(now).slice(0, 7)) {
        const o = { ...mondayBase, summary: make(), displayName: 'Vicky', usual: [1, 2, 3] };
        assertClean(audit(renderDigestHtml(o), renderDigestText(o)));
      }
    });
  }

  it('unsubscribe URL with & and quotes is escaped in HTML and intact in text', () => {
    const url = 'https://calgarywatch.ca/u?a=1&b="2"&c=\'3\'';
    const summary = buildDigestSummary({ incidents: [], profile: PROFILE, home: HOME, now: MON });
    const html = renderDigestHtml({ ...mondayBase, summary, unsubscribeUrl: url });
    const text = renderDigestText({ ...mondayBase, summary, unsubscribeUrl: url });
    assert.ok(html.includes('href="https://calgarywatch.ca/u?a=1&amp;b=&quot;2&quot;&amp;c=&#39;3&#39;"'));
    assert.ok(text.includes(url));
    assertClean(htmlProblems(html));
  });
});

describe('welcome: no throw, escaped, no leaks', () => {
  for (const [label, make] of summaryCases(MON)) {
    it(label, () => {
      const summary = make();
      for (const offerThursday of [true, false]) {
        const o = { ...mondayBase, summary, displayName: XSS, offerThursday };
        assertClean(audit(renderWelcomeHtml(o), renderWelcomeText(o)));
      }
    });
  }
  for (const [label, now] of DATES) {
    it(`date boundary: ${label}`, () => {
      const summary = buildDigestSummary({ incidents: hostileIncidents(now), profile: PROFILE, home: HOME, now });
      const o = { ...mondayBase, summary, displayName: 'Vicky', offerThursday: true };
      assertClean(audit(renderWelcomeHtml(o), renderWelcomeText(o)));
    });
  }
});

// ── Thursday picks ──────────────────────────────────────────────────────────

const EMPTY: EventPicks = { going: [], picks: [], considered: 0 };

describe('Thursday picks: no throw, escaped, no leaks', () => {
  const cases: Array<[string, Partial<EventsEmailOptions>]> = [
    ['no picks, no fallback', { picks: EMPTY, fallback: EMPTY }],
    ['no picks, null fallback', { picks: EMPTY, fallback: null }],
    ['hostile events via buildEventPicks', { picks: picksFrom(hostileEvents(), ['music'], THU) }],
    ['hostile events as fallback', { picks: EMPTY, fallback: picksFrom(hostileEvents(), [], THU) }],
    ['edge events (midnight, no venue, NYE, bad start)', { picks: picksFrom(edgeEvents(), ['music'], THU) }],
    ['edge events going', { picks: picksFrom(edgeEvents(), ['music'], THU, 10, ['midnight', 'novenue', 'nye']) }],
    ['raw hostile pick items', { picks: { going: [], picks: RAW_PICKS.slice(0, 8), considered: 9 } }],
    ['raw hostile going items', { picks: { going: RAW_PICKS.slice(0, 4), picks: RAW_PICKS.slice(4, 8), considered: 9 } }],
    ['hostile area and interests', { picks: picksFrom(hostileEvents(), ['music'], THU), area: XSS }],
    ['no interests, empty area', { picks: picksFrom(edgeEvents(), [], THU), interests: [], area: '' }],
  ];
  for (const [label, over] of cases) {
    it(label, () => {
      const o: EventsEmailOptions = { ...eventsBase, at: THU, interests: ['music'], area: 'Beltline', picks: EMPTY, ...over, displayName: XSS };
      const html = renderEventsHtml(o);
      const text = renderEventsText(o);
      assertClean(audit(html, text));
      assertImages(html);
    });
  }

  it('first / offerMonday / readerSince flags with hostile data', () => {
    for (const first of [true, false]) for (const offerMonday of [true, false]) {
      const o: EventsEmailOptions = { ...eventsBase, at: THU, interests: ['music'], area: 'Beltline', picks: picksFrom(hostileEvents(), ['music'], THU), first, offerMonday, readerSince: Number.NaN };
      assertClean(audit(renderEventsHtml(o), renderEventsText(o)));
    }
  });

  for (const [label, now] of DATES) {
    it(`date boundary: ${label}`, () => {
      const o: EventsEmailOptions = { ...eventsBase, at: now, interests: ['music'], area: 'Beltline', picks: picksFrom([...edgeEvents(now), ...hostileEvents(now)], ['music'], now) };
      assertClean(audit(renderEventsHtml(o), renderEventsText(o)));
    });
  }
});

// ── "Your week" ─────────────────────────────────────────────────────────────

describe('"Your week": no throw, escaped, no leaks, under 100 KB', () => {
  const summaries = summaryCases(MON);
  const pickSets: Array<[string, EventPicks, EventPicks | null]> = [
    ['empty picks', EMPTY, EMPTY],
    ['hostile picks', picksFrom(hostileEvents(MON), ['music'], MON, 7), null],
    ['edge picks', picksFrom(edgeEvents(MON), ['music'], MON, 7, ['midnight']), null],
    ['raw hostile items', { going: RAW_PICKS.slice(0, 3), picks: RAW_PICKS.slice(3, 9), considered: 9 }, null],
  ];
  for (const [sLabel, make] of summaries) {
    for (const [pLabel, picks, fallback] of pickSets) {
      it(`${sLabel} + ${pLabel}`, () => {
        const o: CombinedEmailOptions = {
          ...combinedUrls, summary: make(), picks, fallback, interests: ['music'], area: 'Beltline',
          displayName: XSS, branding: BRANDING, recipient: PROFILE.email, usual: [1, 2, 3], firstCombined: true,
        };
        const html = renderCombinedHtml(o);
        assertClean(audit(html, renderCombinedText(o)));
        assertImages(html);
      });
    }
  }
  it('worst case size: 50 reports + 8 long hostile picks + 8 going + new look', () => {
    const many = Array.from({ length: 16 }, (_, k) => rawPick({ key: `big${k}`, title: `${LONG} ${k}`, venue: LONG, organizer: LONG, summary: LONG }));
    const o: CombinedEmailOptions = {
      ...combinedUrls, summary: buildDigestSummary({ incidents: manyIncidents(50), profile: PROFILE, home: HOME, now: MON }),
      picks: { going: many.slice(0, 8), picks: many.slice(8), considered: 16 }, interests: ['music', 'family', 'food'], area: 'Beltline',
      displayName: LONG, branding: BRANDING, recipient: PROFILE.email, usual: [1, 2, 3], firstCombined: true, newLook: true,
    };
    const html = renderCombinedHtml(o);
    assertClean(htmlProblems(html));
  });
});

// ── Instant alerts ──────────────────────────────────────────────────────────

const PREFS: AlertPreferences = {
  zones: [{ id: 'home', label: 'Home', neighborhood: 'Beltline', radiusM: 0 }],
  quietHours: { startHour: 22, endHour: 7 }, categories: [], emergencyAlways: true, timezone: 'America/Edmonton',
};

describe('instant alerts: no throw, escaped, no leaks', () => {
  const alertCases: Array<[string, Incident[], Parameters<typeof renderAlertEmail>[3]]> = [
    ['hostile single', [incident({ id: 'a', title: XSS, neighborhood: ATTR, name: XSS, source_name: AMP })], {}],
    ['hostile many', hostileIncidents(), {}],
    ['hostile many, home set', hostileIncidents(), { home: HOME }],
    ['50 alerts', manyIncidents(50), { home: HOME }],
    ['broken records', brokenIncidents(), { home: HOME }],
    ['official with hostile source url', [incident({ id: 'o', data_source: 'official', source_url: 'https://x.example/?a=1&b="2"<x>', source_name: XSS })], {}],
    ['official with javascript: source url', [incident({ id: 'j', data_source: 'official', source_url: 'javascript:alert(1)' })], {}],
    ['emergency with hostile title', [incident({ id: 'e', category: 'emergency', title: XSS, neighborhood: 'Calgary' })], {}],
    ['null home, no prefs', [incident({ id: 'n' })], { home: null, prefs: undefined }],
    ['hostile zone label', [incident({ id: 'z' })], { prefs: { ...PREFS, zones: [{ id: 'z', label: XSS, neighborhood: 'Beltline', radiusM: 800, lat: HOME.lat, lng: HOME.lng } as never] } }],
    ['hostile nearby', [incident({ id: 'x' })], { nearby: hostileIncidents(), home: HOME }],
    ['hostile recipient', [incident({ id: 'r' })], { recipient: `${XSS}@example.com` }],
    ['weather warning with hostile name', [incident({ id: 'w' })], { weatherWarnings: [{ id: 'w', name: XSS, type: 'warning', issued: null, expires: null, risk: null, zone: 'x' }] }],
  ];
  for (const [label, alerts, ctx] of alertCases) {
    it(label, () => {
      const out = renderAlertEmail(alerts, MON, BRANDING.origin, { branding: BRANDING, prefs: PREFS, ...ctx });
      assertClean(audit(out.html, out.text));
      assert.ok(!/[\r\n]/.test(out.subject), 'subject has no newline');
      assert.ok(out.subject.length <= 200, `subject ${out.subject.length} chars`);
      assert.ok(!LEAK.test(out.subject), out.subject);
      assert.deepEqual(validateImages(out.html, out.inline), []);
    });
  }

  it('NaN coordinates on the alert incident', () => {
    const out = renderAlertEmail([incident({ id: 'nan', lat: Number.NaN, lng: Number.NaN })], MON, BRANDING.origin, { branding: BRANDING, prefs: PREFS, home: HOME });
    assertClean(audit(out.html, out.text));
  });

  it('zone with a negative radius', () => {
    const prefs = { ...PREFS, zones: [{ id: 'neg', label: 'Work', neighborhood: 'Beltline', radiusM: -100, lat: HOME.lat, lng: HOME.lng } as never] };
    const out = renderAlertEmail([incident({ id: 'neg' })], MON, BRANDING.origin, { branding: BRANDING, prefs });
    assertClean(audit(out.html, out.text));
  });

  for (const [label, now] of DATES) {
    it(`date boundary: ${label}`, () => {
      const out = renderAlertEmail([incident({ id: 'd', timestamp: now - 60_000 }, now)], now, BRANDING.origin, { branding: BRANDING, prefs: PREFS, home: HOME });
      assertClean(audit(out.html, out.text));
    });
  }

  it('future timestamp (clock skew) and very old timestamp', () => {
    for (const ts of [MON + 5 * 60_000, MON - 400 * DAY, 0]) {
      const out = renderAlertEmail([incident({ id: 't', timestamp: ts })], MON, BRANDING.origin, { branding: BRANDING, prefs: PREFS });
      assertClean(audit(out.html, out.text));
    }
  });
});

// ── Lifecycle notices ───────────────────────────────────────────────────────

const NBRAND = { senderName: 'CalgaryWatch', mailingAddress: '1 Test St SW, Calgary, AB', supportEmail: 'aldo@calgarywatch.ca', origin: 'https://calgarywatch.ca' };
const NOW = Date.parse('2027-01-01T18:00:00Z');

function noticeSpecs(s: string): Array<[string, NoticeSpec]> {
  const cg = featureBySlug('club-grupetto-yyc')!;
  const lead = buildFeatureLead(cg, { name: s, email: 'priya@example.com', phone: s.slice(0, 40), note: s, at: 'hero' }, NOW);
  const signup = { name: s, email: 'sam@example.com', business: s, question: s, budget: s };
  return [
    ['claim', approvalEmail({ entityId: 'biz-x', entityTitle: s, entityPath: '/local/riverside', name: s, accountEmail: 'dana@example.com', workEmail: '', reviewedAt: NOW }, { priorityEnabled: true, now: NOW, listing: { kicker: s, missing: ['hours', 'phone', 'website', 'photos'] }, stats: { views: 41, searches: { count: 6, term: s } } }).spec],
    ['claim, zero stats', approvalEmail({ entityId: 'biz-x', entityTitle: s, entityPath: '/local/riverside', name: '', accountEmail: 'dana@example.com', workEmail: '', reviewedAt: NOW }, { priorityEnabled: false, now: NOW, listing: { kicker: '', missing: [] }, stats: { views: 0, searches: { count: 0, term: '' } } }).spec],
    ['vendor', vendorConfirmationEmail({ contactName: s, businessName: s, marketTitle: s, email: 'maya@example.com', availability: s, createdAt: NOW }, { hasOrganizer: false, marketUrl: 'https://crossroadsmarket.ca/?a=1&b="2"' }, { reference: 'AbC123', now: NOW }).spec],
    ['vendor, organizer', vendorConfirmationEmail({ contactName: '', businessName: s, marketTitle: s, email: 'maya@example.com', availability: '', createdAt: NOW }, { hasOrganizer: true }, { reference: s.slice(0, 12), now: NOW }).spec],
    ['lead business', leadEmailForBusiness(cg, lead, { now: NOW }).spec],
    ['lead receipt', leadReceiptForReader(cg, lead, { now: NOW }).spec],
    ['pick follow-up', pickFollowup({ email: 'vicky@example.com', placeName: s, list: 'plumbing', place: 'bowfort', createdAt: NOW - 7 * 86_400_000, contact: 'site' }, 'abcdefghij1234567890', 'A'.repeat(24), { listLabel: s, now: NOW }).spec],
    ['webinar confirmation', confirmationEmail(signup).spec],
    ['webinar day before', reminderDayBefore(signup).spec],
    ['webinar hour before', reminderHourBefore(signup).spec],
    ['webinar follow-up', followupEmail(signup).spec],
  ];
}

describe('lifecycle notices: no throw, escaped, no leaks', () => {
  for (const s of HOSTILE) {
    const tag = s === LONG ? 'LONG' : JSON.stringify(s.slice(0, 24));
    for (const [name, spec] of noticeSpecs(s)) {
      it(`${name} with ${tag}`, () => {
        const brand = spec.kind === 'webinar' ? { ...WEBINAR_BRANDING } : NBRAND;
        const m = renderNotice(spec, brand);
        const text = noticePlain(spec, brand);
        assertClean([...htmlProblems(m.html), ...textProblems(text, { casl: false })]);
        assert.deepEqual(validateImages(m.html, m.inline), []);
      });
    }
  }
  it('empty-string inputs', () => {
    for (const [name, spec] of noticeSpecs('')) {
      const brand = spec.kind === 'webinar' ? { ...WEBINAR_BRANDING } : NBRAND;
      const m = renderNotice(spec, brand);
      assertClean([...htmlProblems(m.html), ...textProblems(noticePlain(spec, brand), { casl: false })].map((p) => `${name}: ${p}`));
    }
  });
});

// ── Kit-level components with edge values ───────────────────────────────────

describe('paper kit edge values', () => {
  it('distance() refuses negative and NaN rather than printing them', () => {
    assert.throws(() => paper.distance(-1));
    assert.throws(() => paper.distance(Number.NaN));
    assert.equal(paper.distanceWords(0), '10 metres');
  });
  it('href() refuses javascript: and data:', () => {
    assert.throws(() => paper.href('javascript:alert(1)'));
    assert.throws(() => paper.href(' data:text/html,x'));
    assert.equal(paper.href('https://a.example/?x=1&y="2"'), 'https://a.example/?x=1&amp;y=&quot;2&quot;');
  });
  it('esc() covers every attribute-breaking character', () => {
    assert.equal(paper.esc(`<>&"'`), '&lt;&gt;&amp;&quot;&#39;');
  });
});

// ── Weather (ECCC data is untrusted text) ───────────────────────────────────

describe('weather: hostile and partial ECCC data, parsed the real way', () => {
  const WEEK = JSON.parse(readFileSync(new URL('./fixtures/weather/eccc-citypage-sample-week-2027-01-11.json', import.meta.url), 'utf8'));
  const WMON = Date.UTC(2027, 0, 11, 15);
  const WTHU = Date.UTC(2027, 0, 14, 14);
  /** Walk the raw city page and rewrite leaves. */
  const mutate = (fn: (key: string, v: unknown) => unknown) => {
    const walk = (node: unknown, key = ''): unknown => {
      if (Array.isArray(node)) return node.map((n) => walk(n, key));
      if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v, k === 'en' || k === 'fr' ? key : k)]));
      return fn(key, node);
    };
    return walk(structuredClone(WEEK));
  };
  const textLeaf = (v: unknown) => typeof v === 'string' && !/^\d{4}-\d\d-\d\d|^https?:|^ab-|^[A-Z]{1,3}$|^gif$|^metric$|^[%CkmhPa/]+$/.test(v);
  const raws: Array<[string, unknown]> = [
    ['as published', WEEK],
    ['hostile words everywhere', mutate((_, v) => (textLeaf(v) ? `${XSS} ${v as string}` : v))],
    ['temperatures blanked', mutate((k, v) => (typeof v === 'number' && /temperature|value/i.test(k) ? '' : v))],
    ['every number N/A', mutate((_, v) => (typeof v === 'number' ? 'N/A' : v))],
    ['empty object', {}],
    ['null', null],
  ];
  const warnings: Array<wx.WeatherWarning[] | null> = [null, [], [
    { id: 'w1', name: XSS, type: 'warning', issued: WMON - HOUR, expires: null, risk: 'red', zone: 'fea1-1961' },
    { id: 'w2', name: `${AMP} watch`, type: 'watch', issued: null, expires: WMON + DAY, risk: null, zone: 'fea1-1961' },
  ]];
  // Hostile but not the 1,600-character title (size is checked separately in F9).
  const wSummary = buildDigestSummary({ incidents: hostileIncidents(WMON).filter((i) => i.title !== LONG), profile: PROFILE, home: HOME, now: WMON });
  const wPicks = (now: number, days: number) => picksFrom(hostileEvents(WTHU).filter((e) => e.title !== LONG), ['music'], now, days);

  for (const [label, raw] of raws) {
    it(`${label}: parse fails soft, every email renders clean`, () => {
      const forecast = wx.parseCityPageJson(raw, { now: WMON });
      for (const w of warnings) for (const normals of [null, { high: -3, low: -15 }]) {
        const weather: wx.WeatherData = { forecast, warnings: w, normals };
        const m = { ...mondayBase, summary: wSummary, displayName: 'Vicky', weather };
        assertClean(audit(renderDigestHtml(m), renderDigestText(m)));
        assertClean(audit(renderWelcomeHtml(m), renderWelcomeText(m)));
        const e: EventsEmailOptions = { ...eventsBase, at: WTHU, interests: ['music'], area: 'Beltline', picks: wPicks(WTHU, 10), weather };
        assertClean(audit(renderEventsHtml(e), renderEventsText(e)));
        const c: CombinedEmailOptions = { ...combinedUrls, summary: wSummary, picks: wPicks(WMON, 7), interests: ['music'], area: 'Beltline', branding: BRANDING, recipient: PROFILE.email, weather };
        const html = renderCombinedHtml(c);
        assertClean(audit(html, renderCombinedText(c)));
        assertImages(html);
        const a = renderAlertEmail([incident({ id: 'wx' }, WMON)], WMON, BRANDING.origin, { branding: BRANDING, prefs: PREFS, weatherWarnings: w });
        assertClean(audit(a.html, a.text));
      }
    });
  }
});

// ── Findings (todo until fixed; each reproduces one QA finding) ─────────────

describe('QA findings from the fuzz pass', () => {
  it('F1 a legacy "gas" report (allowed by firestore.rules) must not crash the Monday brief, welcome or "Your week"', () => {
    const gas = incident({ id: 'gas', title: 'Smell of gas on 12 Ave', category: 'gas' as Incident['category'], ...north(150) });
    for (const [profile, home] of [[PROFILE, HOME], [PROFILE, null], [CITY, null]] as const) {
      const summary = buildDigestSummary({ incidents: [gas], profile, home, now: MON });
      const o = { ...mondayBase, summary, displayName: 'Vicky' };
      assertClean(audit(renderDigestHtml(o), renderDigestText(o)));
      assertClean(audit(renderWelcomeHtml(o), renderWelcomeText(o)));
      const c: CombinedEmailOptions = { ...combinedUrls, summary, picks: EMPTY, interests: [], area: 'Beltline', branding: BRANDING };
      assertClean(audit(renderCombinedHtml(c), renderCombinedText(c)));
    }
  });

  it('F1b a city-edition report with no category must not crash', () => {
    const summary = buildDigestSummary({ incidents: [incident({ id: 'nocat', category: undefined as unknown as Incident['category'] })], profile: CITY, home: null, now: MON });
    const o = { ...mondayBase, summary };
    assertClean(audit(renderDigestHtml(o), renderDigestText(o)));
  });

  it('F2 reports that came in overnight on the send Monday are not called "seven days in a row with nothing"', () => {
    const early = [0, 1, 2].map((k) => incident({ id: `early${k}`, ...north(110), timestamp: Date.UTC(2027, 0, 4, 8) + k * 60_000 }));
    const summary = buildDigestSummary({ incidents: early, profile: PROFILE, home: HOME, now: MON });
    const text = renderDigestText({ ...mondayBase, summary });
    assert.match(text, /Three reports near home/);
    assert.doesNotMatch(text, /Seven days in a row with nothing|from all week/);
  });

  it('F2b the week at a glance shows seven days, not eight', () => {
    const two = [incident({ id: 'first', ...north(110), timestamp: Date.UTC(2026, 11, 28, 17) }), incident({ id: 'last', ...north(110), timestamp: Date.UTC(2027, 0, 4, 8) })];
    const text = renderDigestText({ ...mondayBase, summary: buildDigestSummary({ incidents: two, profile: PROFILE, home: HOME, now: MON }) });
    const byDay = text.split('\n').find((l) => l.startsWith('- By day:')) ?? '';
    assert.equal((byDay.match(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d/g) ?? []).length, 7, byDay);
  });

  it('F3 notice subjects never carry a newline from a listing or form field', () => {
    for (const [name, spec] of noticeSpecs(CTRL)) assert.ok(!/[\r\n\u0000-\u001f]/.test(spec.subject), `${name}: ${JSON.stringify(spec.subject)}`);
  });

  it('F4 Thursday and "Your week" subjects are one line and bounded when an event title is not', () => {
    const going = { going: [rawPick({ key: 'g', title: `${CTRL} ${LONG}` })], picks: [rawPick({ key: 'p' })], considered: 2 };
    const e = renderEventsHtml({ ...eventsBase, at: THU, interests: ['music'], area: 'Beltline', picks: going });
    const subj = e.match(/<title>([^<]*)<\/title>/)![1];
    assert.ok(!/[\r\n]/.test(subj) && subj.length <= 150, `${subj.length}: ${JSON.stringify(subj.slice(0, 80))}`);
  });

  it('F5 an event that starts at midnight is not labelled "all day"', () => {
    const p = { going: [], picks: [rawPick({ key: 'mid', title: 'Midnight screening', start: '2027-01-09T00:00:00-06:00', end: '2027-01-09T02:00:00-06:00' })], considered: 1 };
    const text = renderEventsText({ ...eventsBase, at: THU, interests: ['music'], area: 'Beltline', picks: p });
    assert.doesNotMatch(text, /all day/i);
  });

  it('F6 a NaN pick distance or usual count never prints "NaN"', () => {
    const p = { going: [], picks: [rawPick({ key: 'nan', distanceM: Number.NaN })], considered: 1 };
    assertClean(audit(renderEventsHtml({ ...eventsBase, at: THU, interests: ['music'], area: 'Beltline', picks: p }), renderEventsText({ ...eventsBase, at: THU, interests: ['music'], area: 'Beltline', picks: p })));
    const summary = buildDigestSummary({ incidents: manyIncidents(6), profile: PROFILE, home: HOME, now: MON });
    const o = { ...mondayBase, summary, usual: [Number.NaN, 2, 3] };
    assertClean(audit(renderDigestHtml(o), renderDigestText(o)));
  });

  it('F7 bidi override characters from a report title do not reach the alert subject', () => {
    const out = renderAlertEmail([incident({ id: 'bidi', title: `Free tickets \u202Egnp.exe` })], MON, BRANDING.origin, { branding: BRANDING, prefs: PREFS });
    assert.ok(!/[\u202A-\u202E\u2066-\u2069]/.test(out.subject), JSON.stringify(out.subject));
  });

  it('F8 the alert renderer stays under the clip budget on its own, whatever the caller passes', () => {
    const many = Array.from({ length: 50 }, (_, k) => incident({ id: `big${k}`, title: `${LONG} ${k}`, description: LONG, source_name: LONG, ...north(100 + k * 20) }));
    const out = renderAlertEmail(many, MON, BRANDING.origin, { branding: BRANDING, prefs: PREFS, home: HOME, nearby: many });
    assert.ok(htmlBytes(out.html) < GMAIL_CLIP_BYTES, `${Math.round(htmlBytes(out.html) / 1024)} KB`);
  });

  // Plausible, not hostile: ~60-character titles, one-line summaries, the real
  // ECCC sample week, two warnings in effect, and the Jan 4 flags (newLook for
  // everyone, firstCombined for every reader new to "Your week").
  const SIZE_WEEK = JSON.parse(readFileSync(new URL('./fixtures/weather/eccc-citypage-sample-week-2027-01-11.json', import.meta.url), 'utf8'));
  const SMON = Date.UTC(2027, 0, 11, 15);
  const STHU = Date.UTC(2027, 0, 14, 14);
  const sizeWeather = (now: number): wx.WeatherData => ({
    forecast: wx.parseCityPageJson(SIZE_WEEK, { now }),
    warnings: [
      { id: 'a', name: 'Extreme cold warning', type: 'warning', issued: now - HOUR, expires: now + DAY, risk: 'red', zone: 'fea1-1961' },
      { id: 'b', name: 'Snowfall warning', type: 'warning', issued: now - HOUR, expires: now + DAY, risk: 'orange', zone: 'fea1-1961' },
    ],
    normals: { high: -3, low: -15 },
  });
  const sizeEvents = (base: number) => Array.from({ length: 30 }, (_, k) => ev(`s${k}`, `Live music night ${k} at a Calgary venue downtown`, new Date(base + (1 + (k % 6)) * DAY + (10 + (k % 9)) * HOUR).toISOString(), {
    summary: 'An evening of local bands and a short set from a touring act, all ages.', venue: 'Ironwood Stage', neighbourhood: 'Inglewood', tags: ['outdoor'],
  }));
  const sizeReports = Array.from({ length: 12 }, (_, k) => incident({ id: `s${k}`, title: `Break and enter reported on the ${k + 1}00 block of 12 Ave SW`, ...north(100 + k * 90), timestamp: SMON - (k * 13 + 2) * HOUR, data_source: k % 2 ? 'official' : 'community', source_name: 'Calgary Police Service' }, SMON));

  for (const going of [0, 3, 8]) {
    it(`F9 "Your week" with weather, 8 picks and ${going} going stays under the Gmail clip`, () => {
      const entities = sizeEvents(SMON);
      const picks = buildEventPicks({ entities, occurrences: [], interests: ['music'], homeArea: 'Beltline', goingIds: new Set(entities.slice(0, going).map((e) => e.id)), now: new Date(SMON), days: 7, limit: 8 });
      const o: CombinedEmailOptions = {
        ...combinedUrls, summary: buildDigestSummary({ incidents: sizeReports, profile: PROFILE, home: HOME, now: SMON }), picks, interests: ['music', 'family', 'food'], area: 'Beltline',
        displayName: 'Vicky Penny', branding: BRANDING, recipient: PROFILE.email, usual: [2, 6, 3], readerSince: PROFILE.weeklyDigestOptInAt,
        newLook: true, firstCombined: true, weather: sizeWeather(SMON),
      };
      const html = renderCombinedHtml(o);
      assert.ok(htmlBytes(html) < GMAIL_CLIP_BYTES, `${(htmlBytes(html) / 1024).toFixed(1)} KB`);
    });
  }

  it('F10 Thursday picks with weather and 20 going stays under the Gmail clip', () => {
    const entities = sizeEvents(STHU);
    const picks = buildEventPicks({ entities, occurrences: [], interests: ['music'], homeArea: 'Beltline', goingIds: new Set(entities.slice(0, 20).map((e) => e.id)), now: new Date(STHU), days: 10, limit: 8 });
    const html = renderEventsHtml({ ...eventsBase, at: STHU, interests: ['music'], area: 'Beltline', picks, weather: sizeWeather(SMON), newLook: true, first: true });
    assert.ok(htmlBytes(html) < GMAIL_CLIP_BYTES, `${(htmlBytes(html) / 1024).toFixed(1)} KB, going ${picks.going.length}`);
  });
});
