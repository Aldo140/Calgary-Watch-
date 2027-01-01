/**
 * Audits the real emails for legibility and prints a table.
 *
 *   npm run digest:contrast
 *
 * Exits non-zero on any WCAG AA failure, so it can gate a build rather than
 * being something somebody remembers to look at.
 */

import {
  buildDigestSummary, unsubscribeUrl, type DigestRecipient,
} from '../../src/lib/digest.js';
import { renderCombinedHtml, renderDigestHtml, renderEventsHtml, renderWelcomeHtml, type DigestBranding } from './render.js';
import { buildEventPicks } from '../../src/lib/eventPicks.js';
import type { Event } from '../../src/types/discovery.js';
import { auditContrast } from './contrast.js';
import { validateImages } from './images.js';
import { digestImages } from './art.js';
import { GMAIL_CLIP_BYTES, htmlBytes } from './paper/index.js';
import type { Incident } from '../../src/types/index.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCityPageJson } from './paper/weather.js';

const NOW = Date.UTC(2026, 7, 17, 15);
const HOME = { lat: 51.0447, lng: -114.0719 };
const H = 3_600_000;
const near = (m: number) => ({ lat: HOME.lat + m / 111_320, lng: HOME.lng });

const mk = (o: Partial<Incident> & { id: string }): Incident => ({
  title: 'A report', description: 'x', category: 'crime', neighborhood: 'Beltline',
  ...near(300), timestamp: NOW - H, name: 'A neighbour', verified_status: 'unverified',
  report_count: 1, visibility: 'public', data_source: 'community', ...o,
} as Incident);

const INCIDENTS = [
  mk({ id: 'a', title: 'Break and enter reported on the 200 block', ...near(240), data_source: 'official', source_name: 'Calgary Police Service' }),
  mk({ id: 'b', title: 'Water main break', ...near(620), timestamp: NOW - 30 * H, category: 'infrastructure', data_source: 'official', source_name: 'Calgary 311' }),
  mk({ id: 'c', title: 'Car window smashed in the alley', ...near(880), timestamp: NOW - 52 * H }),
  mk({ id: 'd', title: 'Lane closure at 12 Ave and 4 St SW', ...near(1050), timestamp: NOW - 76 * H, category: 'traffic', data_source: 'official', source_name: '511 Alberta' }),
];

const BRANDING: DigestBranding = {
  senderName: 'Calgary Watch',
  mailingAddress: '2011 Ulster Road NW, Calgary, AB T2N 4G6',
  supportEmail: 'aldo@calgarywatch.ca',
  origin: 'https://calgarywatch.ca',
};

/**
 * Every situation a real subscriber can be in.
 *
 * Auditing only the happy path would miss the copy that exists precisely for
 * the awkward cases — the city-wide fallback, the location prompt, the quiet
 * week — which is where an unchecked colour is most likely to be hiding.
 */
const CASES: Array<{ name: string; profile: DigestRecipient; home: typeof HOME | null }> = [
  {
    name: 'address saved',
    profile: { uid: 'a', email: 'a@b.co', displayName: 'Aldo', neighborhood: 'Beltline', weeklyDigestOptIn: true, weeklyDigestOptInAt: 1 },
    home: HOME,
  },
  {
    name: 'neighbourhood only',
    profile: { uid: 'b', email: 'a@b.co', displayName: 'Aldo', neighborhood: 'Beltline', weeklyDigestOptIn: true, weeklyDigestOptInAt: 1 },
    home: null,
  },
  {
    name: 'no location at all',
    profile: { uid: 'c', email: 'a@b.co', displayName: 'Aldo', weeklyDigestOptIn: true, weeklyDigestOptInAt: 1 },
    home: null,
  },
  {
    name: 'outside our coverage',
    profile: { uid: 'd', email: 'a@b.co', displayName: 'Aldo', neighborhood: 'Saskatoon', weeklyDigestOptIn: true, weeklyDigestOptInAt: 1 },
    home: null,
  },
];

let failures = 0;
let checked = 0;

function check(label: string, html: string, scope: string): void {
  const findings = auditContrast(html);
  checked += findings.length;
  const bad = findings.filter((f) => !f.passes);

  // Images are validated against the attachments this exact message ships.
  const attached = digestImages(html);
  const imageProblems = validateImages(html, attached);
  if (htmlBytes(html) >= GMAIL_CLIP_BYTES) {
    failures += 1;
    console.log(`  FAIL  ${label.padEnd(34)} ${Math.round(htmlBytes(html) / 1024)} KB of HTML, Gmail clips at ${Math.round(GMAIL_CLIP_BYTES / 1024)} KB`);
  }
  if (imageProblems.length > 0) {
    failures += imageProblems.length;
    console.log(`  FAIL  ${label.padEnd(34)} ${imageProblems.length} image problem(s)`);
    for (const problem of imageProblems) {
      console.log(`          [${problem.kind}] ${problem.detail}`);
    }
  }

  if (bad.length === 0) {
    console.log(`  ${imageProblems.length === 0 ? 'PASS' : '    '}  ${label.padEnd(34)} `
      + `${findings.length} text nodes, ${(html.match(/<img\s/gi) ?? []).length} images, `
      + `scope=${scope}`);
  } else {
    failures += bad.length;
    console.log(`  FAIL  ${label.padEnd(34)} ${bad.length} of ${findings.length} below AA`);
    for (const f of bad.sort((x, y) => x.ratio - y.ratio)) {
      console.log(`          ${f.ratio.toFixed(2)}:1 (needs ${f.required}) `
        + `${f.colour} on ${f.background} @${f.fontPx}px${f.bold ? ' bold' : ''}`);
      console.log(`          "${f.text}"`);
    }
  }
}

for (const testCase of CASES) {
  const summary = buildDigestSummary({
    incidents: INCIDENTS, profile: testCase.profile, home: testCase.home, now: NOW,
  });
  const shared = {
    summary, displayName: 'Aldo',
    unsubscribeUrl: unsubscribeUrl(BRANDING.origin, testCase.profile.uid, 'a'.repeat(32)),
    branding: BRANDING,
  };
  // The combined email for a reader on both lists: one going, two picks.
  const ev = (id: string, title: string, days: number): Event => ({
    kind: 'event', id, slug: id, title, summary: '', description: '', categories: [], tags: [],
    sources: [{ name: 'Organizer', url: 'https://example.org', kind: 'official' }], status: 'published', verification: 'source-feed', updatedAt: '2026-08-01',
    start: new Date(NOW + days * 86_400_000).toISOString(), end: new Date(NOW + days * 86_400_000 + 7_200_000).toISOString(),
    timezone: 'America/Edmonton', pricing: 'free', organizer: 'Org', address: 'Calgary', venue: 'Central Library', neighbourhood: 'Downtown',
  } as Event);
  const picks = buildEventPicks({
    entities: [ev('a', 'Storytime', 1), ev('b', 'Jazz night', 2), ev('c', 'Night market', 3)], occurrences: [],
    interests: [], goingIds: new Set(['a']), homeArea: 'Beltline', now: new Date(NOW), days: 7, limit: 5,
  });
  const combined = renderCombinedHtml({
    summary, picks, interests: [], area: 'Beltline', displayName: 'Aldo', branding: BRANDING, firstCombined: true,
    unsubscribeAllUrl: shared.unsubscribeUrl, unsubscribeMondayUrl: shared.unsubscribeUrl, unsubscribeEventsUrl: shared.unsubscribeUrl,
  });
  const thursday = renderEventsHtml({
    picks, interests: [], area: 'Beltline', displayName: 'Aldo', branding: BRANDING, at: NOW,
    unsubscribeUrl: shared.unsubscribeUrl,
  });
  for (const [kind, html] of [
    ['digest', renderDigestHtml(shared)], ['welcome', renderWelcomeHtml(shared)], ['combined', combined], ['thursday', thursday],
  ] as const) {
    check(`${testCase.name} / ${kind}`, html, summary.scope);
  }
}

// The one-time new-look hello and the weather sections, in every weekly
// email that carries them. Weather uses the SAMPLE forecast fixture (Jan 11
// 2027), so the week and the send line up; nothing here is a real forecast.
{
  const profile = CASES[0].profile;
  const unsub = unsubscribeUrl(BRANDING.origin, profile.uid, 'a'.repeat(32));
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const MON = Date.UTC(2027, 0, 11, 15);
  const THU = Date.UTC(2027, 0, 14, 14);
  const forecast = parseCityPageJson(JSON.parse(readFileSync(join(root, 'tests/fixtures/weather/eccc-citypage-sample-week-2027-01-11.json'), 'utf8')), { now: MON });
  const weather = { forecast, warnings: [], normals: { high: -3, low: -15 } };
  const ev = (id: string, title: string, start: number): Event => ({
    kind: 'event', id, slug: id, title, summary: '', description: '', categories: [], tags: [],
    sources: [{ name: 'Organizer', url: 'https://example.org', kind: 'official' }], status: 'published', verification: 'source-feed', updatedAt: '2027-01-10',
    start: new Date(start).toISOString(), end: new Date(start + 2 * H).toISOString(),
    timezone: 'America/Edmonton', pricing: 'free', organizer: 'Org', address: 'Calgary', venue: 'Central Library', neighbourhood: 'Downtown',
  } as Event);
  for (const [when, thursdayAt, wx, tag] of [[NOW, NOW, undefined, 'new look'], [MON, THU, weather, 'weather + new look']] as const) {
    const summary = buildDigestSummary({ incidents: INCIDENTS.map((i) => ({ ...i, timestamp: i.timestamp - NOW + when })), profile, home: HOME, now: when });
    const entities = [ev('a', 'Storytime', thursdayAt + 30 * H), ev('b', 'Jazz night', thursdayAt + 37 * H), ev('c', 'Night market', thursdayAt + 56 * H)];
    const picksAt = (now: number, days: number) => buildEventPicks({ entities, occurrences: [], interests: [], goingIds: new Set(['a']), homeArea: 'Beltline', now: new Date(now), days, limit: 5 });
    const base = { displayName: 'Aldo', branding: BRANDING, newLook: true, weather: wx };
    check(`${tag} / digest`, renderDigestHtml({ ...base, summary, unsubscribeUrl: unsub }), summary.scope);
    check(`${tag} / combined`, renderCombinedHtml({
      ...base, summary, picks: picksAt(when, 7), interests: [], area: 'Beltline',
      unsubscribeAllUrl: unsub, unsubscribeMondayUrl: unsub, unsubscribeEventsUrl: unsub,
    }), summary.scope);
    check(`${tag} / thursday`, renderEventsHtml({ ...base, picks: picksAt(thursdayAt, 10), interests: [], area: 'Beltline', at: thursdayAt, unsubscribeUrl: unsub }), summary.scope);
  }
}

console.log(`\n  ${checked} text nodes checked across ${CASES.length} subscriber situations.`);
if (failures > 0) {
  console.error(`  ${failures} below WCAG AA.\n`);
  process.exit(1);
}
console.log('  All legible.\n');
