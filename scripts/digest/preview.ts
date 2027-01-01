/**
 * Renders a sample digest to disk so it can be looked at.
 *
 *   npx tsx scripts/digest/preview.ts        → dist-preview/digest.html + .txt
 *
 * Needs no Firebase, no Resend account and no network. The whole point is that
 * the email can be reviewed, and the copy argued about, before any of the
 * external setup exists — and afterwards, whenever the template changes,
 * without spending a send or waiting for Monday.
 *
 * The fixture is deliberately mixed: a neighbour's report and three official
 * feeds, a range of distances, and one long title, because those are the rows
 * that break an email layout.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildDigestSummary, digestSubject, unsubscribeUrl, type DigestRecipient } from '../../src/lib/digest.js';
import { WELCOME } from './copy.js';
import { digestAngles } from '../../src/lib/digestInsights.js';
import { combinedEmailContent, eventsEmailContent, renderCombinedHtml, renderCombinedText, renderDigestHtml, renderDigestText, renderEventsHtml, renderEventsText, renderWelcomeHtml, type DigestBranding } from './render.js';
import { buildEventPicks } from '../../src/lib/eventPicks.js';
import { allUnsubscribeUrl, eventsUnsubscribeUrl } from '../../src/lib/eventsDigest.js';
import type { Event } from '../../src/types/discovery.js';
import { renderAlertEmail } from '../alerts/render.js';
import { mondayPoster, thursdayPoster, type Poster } from './posters.js';
import { eventsPosterInput } from './render.js';
import type { DigestSummary } from '../../src/lib/digest.js';
import { DIGEST_CONTRIBUTION_STYLES, type DigestContribution } from '../../src/lib/digestPlanner.js';
import type { Incident } from '../../src/types/index.js';

// A representative send: Monday 09:00 Calgary, which is when the job fires.
// Previewing at "now" produced "Evening, …" and misrepresented the greeting.
const NOW = Date.UTC(2026, 7, 17, 15, 0, 0);
const HOUR = 3_600_000;
const HOME = { lat: 51.0447, lng: -114.0719 };

/** Nudges a point roughly `metres` north of home, for believable distances. */
function north(metres: number) {
  // Spread around the compass by distance so the cover map shows a believable
  // scatter; distances from home stay exactly `metres`.
  const deg = (metres * 0.37) % 360;
  const rad = (deg * Math.PI) / 180;
  return {
    lat: HOME.lat + (Math.cos(rad) * metres) / 111_320,
    lng: HOME.lng + (Math.sin(rad) * metres) / (111_320 * Math.cos((HOME.lat * Math.PI) / 180)),
  };
}

const SAMPLE: Incident[] = [
  {
    id: 'p1', title: 'Break and enter reported on the 200 block',
    description: 'Garage entered overnight.', category: 'crime',
    neighborhood: 'Beltline', ...north(240), timestamp: NOW - 8 * HOUR,
    name: 'Calgary Police Service', verified_status: 'community_confirmed',
    report_count: 3, visibility: 'public', data_source: 'official',
    source_name: 'Calgary Police Service',
  },
  {
    id: 'p2', title: 'Water main break — expect low pressure until Thursday afternoon while crews excavate',
    description: 'Crews on site.', category: 'infrastructure',
    neighborhood: 'Beltline', ...north(620), timestamp: NOW - 30 * HOUR,
    name: 'Calgary 311', verified_status: 'community_confirmed',
    report_count: 1, visibility: 'public', data_source: 'official',
    source_name: 'Calgary 311',
  },
  {
    id: 'p3', title: 'Car window smashed in the alley',
    description: 'Nothing taken.', category: 'crime',
    neighborhood: 'Beltline', ...north(880), timestamp: NOW - 52 * HOUR,
    name: 'A neighbour', verified_status: 'unverified',
    report_count: 1, visibility: 'public', data_source: 'community',
  },
  {
    id: 'p4', title: 'Lane closure at 12 Ave and 4 St SW',
    description: 'Utility work.', category: 'traffic',
    neighborhood: 'Beltline', ...north(1_050), timestamp: NOW - 76 * HOUR,
    name: '511 Alberta', verified_status: 'community_confirmed',
    report_count: 1, visibility: 'public', data_source: 'official',
    source_name: '511 Alberta',
  },
  // Last week, so it only moves the week-over-week line.
  {
    id: 'p0', title: 'Bike stolen from a rack', description: 'Locked.',
    category: 'crime', neighborhood: 'Beltline', ...north(400),
    timestamp: NOW - 9 * 24 * HOUR, name: 'A neighbour',
    verified_status: 'unverified', report_count: 1, visibility: 'public',
    data_source: 'community',
  },
];

const PROFILE: DigestRecipient = {
  uid: 'preview-uid',
  email: 'preview@example.com',
  displayName: 'Vicky Penny',
  neighborhood: 'Beltline',
  weeklyDigestOptIn: true,
  weeklyDigestOptInAt: NOW - 30 * 24 * HOUR,
};

const BRANDING: DigestBranding = {
  senderName: process.env.DIGEST_SENDER_NAME || 'Calgary Watch',
  mailingAddress: process.env.DIGEST_MAILING_ADDRESS || '4825 Mount Royal Gate SW, Calgary, AB T3E 6K6',
  supportEmail: process.env.DIGEST_SUPPORT_EMAIL || 'hello@calgarywatch.ca',
  origin: process.env.DIGEST_ORIGIN || 'https://calgarywatch.ca',
};

const summary = buildDigestSummary({ incidents: SAMPLE, profile: PROFILE, home: HOME, now: NOW });
const unsub = unsubscribeUrl(BRANDING.origin, PROFILE.uid, 'a'.repeat(32));
// The Monday sample is a Monday-only reader, so it carries the Thursday offer;
// digest-both.html is the same reader who also gets Thursday picks.
const shared = { summary, displayName: PROFILE.displayName, unsubscribeUrl: unsub, branding: BRANDING, offerThursday: true };

/**
 * Swap the cid: references for data URIs.
 *
 * A browser cannot resolve `cid:` — that is a mail concept — so the preview
 * would show two broken boxes and misrepresent the thing it exists to check.
 * The real send attaches the identical bytes as inline parts.
 */
function inlineArt(html: string): string {
  const asData = (path: string) =>
    `data:image/png;base64,${readFileSync(path).toString('base64')}`;
  const map: Record<string, string> = {
    'cw-logo': 'logo', 'cw-shield': 'shield', 'cw-skyline': 'skyline', 'cw-emblem': 'emblem',
    'cw-step-signal': 'step-signal', 'cw-step-community': 'step-community',
    'cw-step-megaphone': 'step-megaphone',
  };
  return html.replace(/cid:([a-z-]+)/g, (whole, cid: string) => {
    const file = map[cid];
    return file ? asData(`public/images/email/${file}.png`) : whole;
  });
}

/**
 * A hosted proof is view-only. Keep the exact email markup and artwork, but do
 * not let a reviewer accidentally follow a fixture incident, open a mailto, or
 * submit the sample unsubscribe token. The delivered email is not transformed.
 */
let currentPoster: Poster | null = null;

/** Render with this reader's cover art, exactly as the senders do. */
async function postedMonday<O extends { summary: DigestSummary }>(render: (o: O & { poster?: Poster | null }) => string, o: O, kicker?: string): Promise<string> {
  currentPoster = await mondayPoster(o.summary, { kicker });
  return render({ ...o, poster: currentPoster });
}
async function postedThursday(o: Parameters<typeof renderEventsHtml>[0]): Promise<string> {
  currentPoster = await thursdayPoster(eventsPosterInput(o));
  return renderEventsHtml({ ...o, poster: currentPoster });
}
async function postedCombined(o: Parameters<typeof renderCombinedHtml>[0]): Promise<string> {
  const c = combinedEmailContent(o);
  currentPoster = await mondayPoster(o.summary, { kicker: 'Your week', ticket: c.mode === 'picks' ? c.list[0] : o.picks.going[0] ?? null });
  return renderCombinedHtml({ ...o, poster: currentPoster });
}

function browserPreview(html: string): string {
  const poster = currentPoster;
  currentPoster = null;
  return inlineArt(html)
    .replace(/cid:cw-poster/g, poster ? `data:${poster.image.contentType};base64,${poster.image.base64}` : 'cid:cw-poster')
    .replace('<head>', '<head><meta name="robots" content="noindex, nofollow">')
    .replace(/\s+href="[^"]*"/g, ' aria-disabled="true"');
}

const OUTPUT_DIR = process.env.DIGEST_PREVIEW_DIR?.trim() || 'dist-preview';
mkdirSync(OUTPUT_DIR, { recursive: true });

/**
 * What the admin email gallery lists: every file below, which reader gets it,
 * its real subject line and what sets it apart. Written next to the previews so
 * the gallery can never show a case the build did not render.
 */
type Family = 'monday' | 'welcome' | 'thursday' | 'combined' | 'alert' | 'opening';
const manifest: Array<{ file: string; family: Family; label: string; who: string; subject: string; notes: string; angle?: string }> = [];
const describe = (file: string, family: Family, label: string, who: string, subject: string, notes: string, angle?: string) =>
  manifest.push({ file, family, label, who, subject, notes, ...(angle ? { angle } : {}) });
const angleOf = (s: Parameters<typeof digestAngles>[0]) => digestAngles(s, 1)[0]?.headline;
writeFileSync(`${OUTPUT_DIR}/digest.html`, browserPreview(await postedMonday(renderDigestHtml, shared)));
writeFileSync(`${OUTPUT_DIR}/digest.txt`, renderDigestText(shared));
writeFileSync(`${OUTPUT_DIR}/welcome.html`, browserPreview(renderWelcomeHtml(shared)));
writeFileSync(`${OUTPUT_DIR}/digest-both.html`, browserPreview(await postedMonday(renderDigestHtml, { ...shared, offerThursday: false })));
describe('digest.html', 'monday', 'Near home', 'Monday reader with a saved address', digestSubject(summary), 'Blue cover with the count, a day-by-day strip, the CW pick angle, then reports closest first. Offers Thursday picks at the bottom.', angleOf(summary));
describe('welcome.html', 'welcome', 'Welcome, with an area', 'Anyone’s first Monday, area saved', WELCOME.subject, 'Paper cover, a short hello, a checklist of how their Mondays are set up, then a sample of this week.', angleOf(summary));

// Somebody whose blocks had nothing this week: the cyan "quiet" cover.
const quietSummary0 = buildDigestSummary({ incidents: SAMPLE.map((i) => ({ ...i, timestamp: i.timestamp - 7 * 24 * HOUR })), profile: PROFILE, home: HOME, now: NOW });
writeFileSync(`${OUTPUT_DIR}/digest-quiet.html`, browserPreview(await postedMonday(renderDigestHtml, { ...shared, summary: quietSummary0 })));
describe('digest-quiet.html', 'monday', 'Quiet week', 'Monday reader whose area had nothing', digestSubject(quietSummary0), 'Cyan cover. Says plainly nothing was reported, compares with last week, and still lists recent context.', angleOf(quietSummary0));

// A neighbourhood name but no street address: no distances, weekday rail.
const communitySummary = buildDigestSummary({ incidents: SAMPLE, profile: PROFILE, home: null, now: NOW });
writeFileSync(`${OUTPUT_DIR}/digest-community.html`, browserPreview(await postedMonday(renderDigestHtml, { ...shared, summary: communitySummary })));
describe('digest-community.html', 'monday', 'Neighbourhood only', 'Monday reader with a community but no address', digestSubject(communitySummary), 'Same cover and strip, but reports are matched by community name, so no distances are shown or invented.', angleOf(communitySummary));

// Narrowed to some topics.
writeFileSync(`${OUTPUT_DIR}/digest-topics.html`, browserPreview(await postedMonday(renderDigestHtml, { ...shared, categories: ['crime'] as const, summary: buildDigestSummary({ incidents: SAMPLE, profile: PROFILE, home: HOME, now: NOW, categories: ['crime'] }) })));
describe('digest-topics.html', 'monday', 'Chosen topics', 'Monday reader who picked crime only', digestSubject(buildDigestSummary({ incidents: SAMPLE, profile: PROFILE, home: HOME, now: NOW, categories: ['crime'] })), 'Only the topics they chose, with a line saying so and a link to change it.');
describe('digest-both.html', 'monday', 'Near home, Thursday on', 'Monday reader already on Thursday picks', digestSubject(summary), 'The plain brief with no Thursday offer (used when a both-lists reader has no events at all that week).');

const noAreaProfile: DigestRecipient = { ...PROFILE, uid: 'no-area', neighborhood: undefined };
const welcomeCity = buildDigestSummary({ incidents: SAMPLE, profile: noAreaProfile, home: null, now: NOW });
writeFileSync(`${OUTPUT_DIR}/welcome-city.html`, browserPreview(renderWelcomeHtml({ ...shared, summary: welcomeCity })));
describe('welcome-city.html', 'welcome', 'Welcome, no area yet', 'First Monday, no neighbourhood saved', WELCOME.subject, 'Checklist flags the missing area with a one-tap fix; the sample covers all of Calgary.');
writeFileSync(`${OUTPUT_DIR}/welcome-both.html`, browserPreview(renderWelcomeHtml({ ...shared, offerThursday: false })));
describe('welcome-both.html', 'welcome', 'Welcome, both lists', 'First Monday, already on Thursday picks', WELCOME.subject, 'Their one hello for both lists: the checklist shows Thursday picks on, Thursday skips them this week, and from next Monday they get the combined week.');

// Instant-alert email — the between-digest urgent nudge. A believable mix: an
// emergency (which always alerts) plus two nearby neighbour reports.
const ALERT_SAMPLE: Incident[] = [
  { ...SAMPLE[0], id: 'a-emerg', title: 'Grass fire near the pathway', category: 'emergency', neighborhood: 'Sunalta', timestamp: NOW - 12 * 60_000 },
  { ...SAMPLE[0], id: 'a-crime', title: 'Break and enter on the 200 block', category: 'crime', neighborhood: 'Beltline', timestamp: NOW - 40 * 60_000 },
  { ...SAMPLE[0], id: 'a-crime2', title: 'Catalytic converter theft reported', category: 'crime', neighborhood: 'Beltline', timestamp: NOW - 95 * 60_000 },
];
writeFileSync(`${OUTPUT_DIR}/alert.html`, browserPreview(renderAlertEmail(ALERT_SAMPLE, NOW, 'https://calgarywatch.ca').html));
writeFileSync(`${OUTPUT_DIR}/alert.txt`, renderAlertEmail(ALERT_SAMPLE, NOW, 'https://calgarywatch.ca').text);
describe('alert.html', 'alert', 'Instant alert', 'Alerts on, something close just happened', renderAlertEmail(ALERT_SAMPLE, NOW, 'https://calgarywatch.ca').subject, 'Red “Heads up” cover, each report with how long ago it was, one map button and a 911 reminder. Also sent as a push.');

// Every planner format gets a browser-openable proof. This prevents a format
// that is not currently selected in the admin UI from becoming the unreviewed
// branch of the production template.
for (const style of DIGEST_CONTRIBUTION_STYLES) {
  const contribution: DigestContribution = {
    weekKey: summary.weekKey,
    weekStart: NOW,
    headline: style === 'news-brief'
      ? 'Coverage expands across Calgary this Monday'
      : style === 'personal-story'
        ? 'What a quiet block taught us this week'
        : 'A note before this week’s brief',
    preheader: style === 'news-brief' ? 'Two new feeds, clearer attribution and the same location-first briefing.' : '',
    body: style === 'news-brief'
      ? 'Calgary Watch added two new public-data feeds this week. Reports remain **attributed, time-stamped and separated** from neighbour submissions.\n\n## What changes for readers\n\n- More timely service updates\n- The same location-first weekly brief\n\nNo account changes are required.'
      : style === 'personal-story'
        ? 'A neighbour wrote to say their block felt quiet, even though the city-wide count was busy. That distinction is why these emails begin close to home.\n\n> The useful question is not whether Calgary was busy. It is what changed around the places you know.'
        : 'A short note from the Calgary Watch team can sit here when there is useful context that the automated report list cannot provide.\n\nThe personalized neighbourhood briefing still follows underneath.',
    style,
    byline: style === 'personal-story' ? 'By Maya, community editor' : '',
    ctaLabel: style === 'news-brief' ? 'See what changed' : '',
    ctaUrl: style === 'news-brief' ? 'https://calgarywatch.ca/map' : '',
    status: 'published',
  };
  writeFileSync(`${OUTPUT_DIR}/planner-${style}.html`, browserPreview(await postedMonday(renderDigestHtml, { ...shared, contribution })));
  describe(`planner-${style}.html`, 'opening', ({ 'neighbour-note': 'Neighbour note', 'news-brief': 'News brief', 'personal-story': 'Personal story' } as Record<string, string>)[style] ?? style, 'Any week an admin adds an opening', digestSubject(summary), 'An optional opening note from the planner, set above the greeting in this format.');
}

// What somebody with no saved location receives: the city-wide variant, which
// is what eight of the first fifteen subscribers will actually get.
const CITY_AREAS = ['Beltline', 'Forest Lawn', 'Bowness', 'inglewood', 'Varsity', 'Sunalta', 'Tuxedo Park'];
const citySample: Incident[] = Array.from({ length: 47 }, (_, i) => ({
  ...SAMPLE[i % SAMPLE.length],
  id: `city${i}`,
  neighborhood: CITY_AREAS[i % CITY_AREAS.length],
  timestamp: NOW - (i % 7) * 24 * HOUR - HOUR,
}));
const cityProfile: DigestRecipient = { ...PROFILE, uid: 'city', neighborhood: undefined };
const citySummary = buildDigestSummary({ incidents: citySample, profile: cityProfile, home: null, now: NOW });
writeFileSync(`${OUTPUT_DIR}/city.html`, browserPreview(await postedMonday(renderDigestHtml, {
  summary: citySummary, displayName: PROFILE.displayName,
  unsubscribeUrl: unsub, branding: BRANDING,
})));
describe('city.html', 'monday', 'Whole city', 'Monday reader with no area saved', digestSubject(citySummary), 'Navy city cover, where reports landed by community, and a “Make it yours” card asking for their neighbourhood.', angleOf(citySummary));
console.log(`City variant: scope=${citySummary.scope}, ${citySummary.total} reports, `
  + `top areas ${citySummary.topAreas.map((a) => `${a.name} ${a.count}`).join(', ')}`);

// ── Thursday picks: one preview per case the sender can produce ─────────────
// Fixed fixture events around a Thursday 08:00 send, so every case renders the
// same way on every build (the real send uses the published inventory).
const THURSDAY = Date.UTC(2026, 7, 20, 14, 0, 0);
const at = (days: number, hour: number) => new Date(THURSDAY + days * 86_400_000 + (hour - 8) * HOUR).toISOString();
const ev = (id: string, title: string, start: string, extra: Partial<Event> = {}): Event => ({
  kind: 'event', id, slug: id, title, summary: '', description: '', categories: [], tags: [],
  sources: [{ name: 'Organizer', url: 'https://example.org', kind: 'official' }], status: 'published', verification: 'source-feed', updatedAt: '2026-08-18',
  start, end: new Date(Date.parse(start) + 2 * HOUR).toISOString(), timezone: 'America/Edmonton', pricing: 'paid', organizer: 'Organizer', address: 'Calgary', ...extra,
});
const EVENTS: Event[] = [
  ev('jazz', 'Late-night jazz at the Ironwood', at(1, 21), { venue: 'Ironwood Stage & Grill', neighbourhood: 'Inglewood', image: { src: '/images/events/clarion-live-press-2027.webp', alt: '' } }),
  ev('phil', 'Calgary Phil plays Beethoven 7', at(2, 19), { venue: 'Jack Singer Concert Hall', neighbourhood: 'Downtown' }),
  ev('market', 'Bridgeland night market', at(1, 17), { venue: 'Murdoch Park', neighbourhood: 'Bridgeland', categories: ['food'], pricing: 'free' }),
  ev('kids', 'Saturday storytime and crafts', at(2, 10), { venue: 'Central Library', neighbourhood: 'Downtown', categories: ['family'], pricing: 'free' }),
  ev('flames', 'Flames vs. Oilers', at(3, 19), { venue: 'Scotiabank Saddledome', neighbourhood: 'Beltline', categories: ['sports'] }),
  ev('talk', 'Author talk: the Bow River, upstream', at(5, 19), { venue: 'Memorial Park Library', neighbourhood: 'Beltline' }),
  ev('play', 'Theatre Calgary: opening night', at(6, 19), { venue: 'Max Bell Theatre', neighbourhood: 'Downtown', categories: ['arts'] }),
];
const eventsBase = { displayName: PROFILE.displayName, unsubscribeUrl: eventsUnsubscribeUrl('https://calgarywatch.ca', PROFILE.uid, 'a'.repeat(32)), branding: BRANDING, at: THURSDAY };
const picksFor = (interests: Parameters<typeof buildEventPicks>[0]['interests'], going: string[] = [], homeArea = 'Beltline') =>
  buildEventPicks({ entities: EVENTS, occurrences: [], interests, homeArea, goingIds: new Set(going), now: new Date(THURSDAY), days: 10, limit: 8 });
const THURSDAY_CASES: Array<[string, Parameters<typeof renderEventsHtml>[0]]> = [
  ['thursday-first', { ...eventsBase, picks: picksFor(['music', 'arts']), interests: ['music', 'arts'], area: 'Beltline', first: true, offerMonday: true }],
  ['thursday', { ...eventsBase, picks: picksFor(['music', 'sports', 'family'], ['flames']), interests: ['music', 'sports', 'family'], area: 'Beltline' }],
  ['thursday-fallback', { ...eventsBase, picks: picksFor(['outdoors']), fallback: picksFor([]), interests: ['outdoors'], area: 'Beltline', offerMonday: true }],
  ['thursday-going-only', { ...eventsBase, picks: { ...picksFor(['outdoors'], ['phil']), picks: [] }, fallback: { going: [], picks: [], considered: 0 }, interests: ['outdoors'], area: 'Beltline' }],
  ['thursday-no-area', { ...eventsBase, picks: picksFor(['food', 'family'], [], ''), interests: ['food', 'family'], area: '', offerMonday: true }],
];
const THURSDAY_META: Record<string, [string, string, string]> = {
  'thursday-first': ['First Thursday', 'Every reader’s first Thursday', 'Yellow cover, a short hello, the CW pick of the week, then the rest. Offers Monday.'],
  thursday: ['Picks + reminders', 'Reader who tapped “I’m going”', 'CW pick hero, a seven-day strip with free and nearby counts, their plans, then more picks.'],
  'thursday-fallback': ['Nothing matched', 'Interests with no listings this week', '“Something different” cover: says so plainly, then what else is on. Never an empty email.'],
  'thursday-going-only': ['Reminder only', 'Nothing new, but going to something', '“Don’t forget” cover with their plan set large.'],
  'thursday-no-area': ['No home area', 'Picks without a neighbourhood', 'No distances, and a prompt to add their area.'],
};
for (const [name, options] of THURSDAY_CASES) {
  writeFileSync(`${OUTPUT_DIR}/${name}.html`, browserPreview(await postedThursday(options)));
  const [label, who, notes] = THURSDAY_META[name];
  describe(`${name}.html`, 'thursday', label, who, eventsEmailContent(options).subject, notes);
  writeFileSync(`${OUTPUT_DIR}/${name}.txt`, renderEventsText(options));
}

// ── Combined "your week": readers on both lists, one per case ──────────────
const mondayPicks = (interests: Parameters<typeof buildEventPicks>[0]['interests'], going: string[] = []) =>
  buildEventPicks({ entities: EVENTS, occurrences: [], interests, homeArea: 'Beltline', goingIds: new Set(going), now: new Date(NOW), days: 7, limit: 5 });
const quietSummary = buildDigestSummary({ incidents: [], profile: PROFILE, home: HOME, now: NOW });
const combinedBase = {
  summary, displayName: PROFILE.displayName, branding: BRANDING, area: 'Beltline',
  unsubscribeAllUrl: allUnsubscribeUrl(BRANDING.origin, PROFILE.uid, 'a'.repeat(32)),
  unsubscribeMondayUrl: unsub,
  unsubscribeEventsUrl: eventsUnsubscribeUrl(BRANDING.origin, PROFILE.uid, 'a'.repeat(32)),
};
const COMBINED_CASES: Array<[string, Parameters<typeof renderCombinedHtml>[0]]> = [
  ['combined-first', { ...combinedBase, picks: mondayPicks(['music', 'sports'], ['jazz']), interests: ['music', 'sports'], firstCombined: true }],
  ['combined', { ...combinedBase, picks: mondayPicks(['music', 'family', 'food']), interests: ['music', 'family', 'food'] }],
  ['combined-quiet-fallback', { ...combinedBase, summary: quietSummary, picks: mondayPicks(['outdoors']), fallback: mondayPicks([]), interests: ['outdoors'] }],
  ['combined-going-only', { ...combinedBase, picks: { ...mondayPicks(['outdoors'], ['phil']), picks: [] }, fallback: { going: [], picks: [], considered: 0 }, interests: ['outdoors'], categories: ['crime', 'traffic'] }],
];
const COMBINED_META: Record<string, [string, string, string]> = {
  'combined-first': ['First combined', 'Reader on both lists, first time', 'Explains once that two emails became one, then 01 Near home and 02 Out & about.'],
  combined: ['Your week', 'Reader on both lists', 'Week at a glance, the CW pick for their blocks, reports, then the pick of the week and more.'],
  'combined-quiet-fallback': ['Quiet + nothing matched', 'Quiet week, interests with no listings', '“Quiet streets. Plenty on.”, then what else is on.'],
  'combined-going-only': ['Reminder only', 'Both lists, no new picks but going to something', 'Safety chapter plus the reminder.'],
};
for (const [name, options] of COMBINED_CASES) {
  writeFileSync(`${OUTPUT_DIR}/${name}.html`, browserPreview(await postedCombined(options)));
  const [label, who, notes] = COMBINED_META[name];
  describe(`${name}.html`, 'combined', label, who, combinedEmailContent(options).subject, notes, angleOf(options.summary));
  writeFileSync(`${OUTPUT_DIR}/${name}.txt`, renderCombinedText(options));
}

writeFileSync(`${OUTPUT_DIR}/manifest.json`, JSON.stringify({ generatedFor: summary.weekKey, emails: manifest }, null, 2));
console.log(`Wrote ${manifest.length} described previews, digest, welcome, all three planner-format previews ${THURSDAY_CASES.length} Thursday and ${COMBINED_CASES.length} combined cases to ${OUTPUT_DIR}/`);
console.log(`Subject: ${summary.total} report(s) — ring "${summary.ringLabel}", vs ${summary.previousTotal} last week`);
