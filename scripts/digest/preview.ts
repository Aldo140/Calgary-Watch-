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
import { inlineForPreview } from './paper/index.js';
import { parseCityPageJson } from './paper/weather.js';
import { weatherImages } from './paper/weatherRender.js';
import { digestAngles } from '../../src/lib/digestInsights.js';
import { combinedEmailContent, eventsEmailContent, renderCombinedHtml, renderCombinedText, renderDigestHtml, renderDigestText, renderEventsHtml, renderEventsText, renderWelcomeHtml, renderWelcomeText, type DigestBranding } from './render.js';
import { buildEventPicks } from '../../src/lib/eventPicks.js';
import { allUnsubscribeUrl, eventsUnsubscribeUrl } from '../../src/lib/eventsDigest.js';
import type { Event } from '../../src/types/discovery.js';
import { renderAlertEmail } from '../alerts/render.js';
import { DIGEST_CONTRIBUTION_STYLES, type DigestContribution } from '../../src/lib/digestPlanner.js';
import type { Incident } from '../../src/types/index.js';

// A representative send: Monday 09:00 Calgary, which is when the job fires.
// Previewing at "now" produced "Evening, …" and misrepresented the greeting.
const NOW = Date.UTC(2026, 7, 17, 15, 0, 0);
const HOUR = 3_600_000;
const HOME = { lat: 51.0447, lng: -114.0719 };

/** Nudges a point roughly `metres` north of home, for believable distances. */
function north(metres: number) {
  return { lat: HOME.lat + metres / 111_320, lng: HOME.lng };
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
// Sample-only reader facts: three earlier weeks for the usual range, a signup
// date and an address to mask. The real send reads these from the profile.
const shared = {
  summary, displayName: PROFILE.displayName, unsubscribeUrl: unsub, branding: BRANDING, offerThursday: true,
  usual: [2, 6, 3], readerSince: PROFILE.weeklyDigestOptInAt, recipient: PROFILE.email,
};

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
function browserPreview(html: string): string {
  // DIGEST_PREVIEW_RAW=1 writes the exact HTML a mail client receives (cid:
  // images, live links), for byte-budget and image-part checks.
  if (process.env.DIGEST_PREVIEW_RAW === '1') return html;
  // Legacy letterhead cids first (the alert), then the paper kit's covers and marks.
  return inlineForPreview(inlineArt(html), weatherImages(html))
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
writeFileSync(`${OUTPUT_DIR}/digest.html`, browserPreview(renderDigestHtml(shared)));
writeFileSync(`${OUTPUT_DIR}/digest.txt`, renderDigestText(shared));
writeFileSync(`${OUTPUT_DIR}/welcome.html`, browserPreview(renderWelcomeHtml(shared)));
writeFileSync(`${OUTPUT_DIR}/welcome.txt`, renderWelcomeText(shared));
writeFileSync(`${OUTPUT_DIR}/digest-both.html`, browserPreview(renderDigestHtml({ ...shared, offerThursday: false })));
describe('digest.html', 'monday', 'Near home', 'Monday reader with a saved address', digestSubject(summary), 'The Monday brief (record register): condensed headline, envelope cover with tonight’s sunset, the week at a glance with conditions and the usual range, closest to home, worth knowing, the corner card, then the Thursday offer.', angleOf(summary));
describe('welcome.html', 'welcome', 'Welcome, with an area', 'Anyone’s first Monday, area saved', WELCOME.subject, '“Beltline’s week lands here every Monday at 9.” The received notice shows exactly how their Mondays are set up (area, topics, arrives, Thursday offer), then last week as a sample.', angleOf(summary));

// Somebody whose blocks had nothing this week: the cyan "quiet" cover.
const quietSummary0 = buildDigestSummary({ incidents: SAMPLE.map((i) => ({ ...i, timestamp: i.timestamp - 7 * 24 * HOUR })), profile: PROFILE, home: HOME, now: NOW });
writeFileSync(`${OUTPUT_DIR}/digest-quiet.html`, browserPreview(renderDigestHtml({ ...shared, summary: quietSummary0 })));
writeFileSync(`${OUTPUT_DIR}/digest-quiet.txt`, renderDigestText({ ...shared, summary: quietSummary0 }));
describe('digest-quiet.html', 'monday', 'Quiet week', 'Monday reader whose area had nothing', digestSubject(quietSummary0), 'Quiet cover. Says plainly nothing was reported, counts the calm days, compares with last week, and still lists recent context.', angleOf(quietSummary0));

// A neighbourhood name but no street address: no distances, weekday rail.
const communitySummary = buildDigestSummary({ incidents: SAMPLE, profile: PROFILE, home: null, now: NOW });
writeFileSync(`${OUTPUT_DIR}/digest-community.html`, browserPreview(renderDigestHtml({ ...shared, summary: communitySummary })));
writeFileSync(`${OUTPUT_DIR}/digest-community.txt`, renderDigestText({ ...shared, summary: communitySummary }));
describe('digest-community.html', 'monday', 'Neighbourhood only', 'Monday reader with a community but no address', digestSubject(communitySummary), 'Same paper, but reports are matched by community name, so no distances are shown or invented.', angleOf(communitySummary));

// Narrowed to some topics.
writeFileSync(`${OUTPUT_DIR}/digest-topics.html`, browserPreview(renderDigestHtml({ ...shared, categories: ['crime'], summary: buildDigestSummary({ incidents: SAMPLE, profile: PROFILE, home: HOME, now: NOW, categories: ['crime'] }) })));
describe('digest-topics.html', 'monday', 'Chosen topics', 'Monday reader who picked crime only', digestSubject(buildDigestSummary({ incidents: SAMPLE, profile: PROFILE, home: HOME, now: NOW, categories: ['crime'] })), 'Only the topics they chose, with a line saying so and a link to change it.');
describe('digest-both.html', 'monday', 'Near home, Thursday on', 'Monday reader already on Thursday picks', digestSubject(summary), 'The plain brief with no Thursday offer (used when a both-lists reader has no events at all that week).');

const noAreaProfile: DigestRecipient = { ...PROFILE, uid: 'no-area', neighborhood: undefined };
const welcomeCity = buildDigestSummary({ incidents: SAMPLE, profile: noAreaProfile, home: null, now: NOW });
writeFileSync(`${OUTPUT_DIR}/welcome-city.html`, browserPreview(renderWelcomeHtml({ ...shared, summary: welcomeCity })));
describe('welcome-city.html', 'welcome', 'Welcome, no area yet', 'First Monday, no neighbourhood saved', WELCOME.subject, 'The setup notice says the area is not set yet, with a one-tap fix; the sample covers all of Calgary.');
writeFileSync(`${OUTPUT_DIR}/welcome-both.html`, browserPreview(renderWelcomeHtml({ ...shared, offerThursday: false })));
describe('welcome-both.html', 'welcome', 'Welcome, both lists', 'First Monday, already on Thursday picks', WELCOME.subject, 'Their one hello for both lists, set as the whole paper: near home and out and about in the setup notice; from next Monday they get Your week.');

// Instant-alert email — the between-digest urgent nudge. A believable mix: an
// emergency (which always alerts) plus two nearby neighbour reports.
const ALERT_SAMPLE: Incident[] = [
  { ...SAMPLE[0], id: 'a-emerg', title: 'Grass fire near the pathway', category: 'emergency', neighborhood: 'Sunalta', timestamp: NOW - 12 * 60_000 },
  { ...SAMPLE[0], id: 'a-crime', title: 'Break and enter on the 200 block', category: 'crime', neighborhood: 'Beltline', timestamp: NOW - 40 * 60_000 },
  { ...SAMPLE[0], id: 'a-crime2', title: 'Catalytic converter theft reported', category: 'crime', neighborhood: 'Beltline', timestamp: NOW - 95 * 60_000 },
];
// With branding, as the real sender always renders it (footer legal block included).
const alertRendered = renderAlertEmail(ALERT_SAMPLE, NOW, 'https://calgarywatch.ca', { branding: BRANDING, recipient: PROFILE.email, fontsOrigin: 'https://calgarywatch.ca' });
writeFileSync(`${OUTPUT_DIR}/alert.html`, browserPreview(alertRendered.html));
writeFileSync(`${OUTPUT_DIR}/alert.txt`, alertRendered.text);
describe('alert.html', 'alert', 'Instant alert', 'Alerts on, something close just happened', alertRendered.subject, 'Red “Heads up” cover, each report with how long ago it was, one map button and a 911 reminder. Also sent as a push.');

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
  writeFileSync(`${OUTPUT_DIR}/planner-${style}.html`, browserPreview(renderDigestHtml({ ...shared, contribution })));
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
const cityOptions = { summary: citySummary, displayName: PROFILE.displayName, unsubscribeUrl: unsub, branding: BRANDING, recipient: PROFILE.email };
writeFileSync(`${OUTPUT_DIR}/city.html`, browserPreview(renderDigestHtml(cityOptions)));
writeFileSync(`${OUTPUT_DIR}/city.txt`, renderDigestText(cityOptions));
describe('city.html', 'monday', 'Whole city', 'Monday reader with no area saved', digestSubject(citySummary), 'Calgary edition front page with the city figures, where reports came in by community, and an action notice asking for their neighbourhood.', angleOf(citySummary));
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
  ev('jazz', 'Late-night jazz at the Ironwood', at(1, 21), { venue: 'Ironwood Stage & Grill', neighbourhood: 'Inglewood' }),
  ev('phil', 'Calgary Phil plays Beethoven 7', at(2, 19), { venue: 'Jack Singer Concert Hall', neighbourhood: 'Downtown' }),
  ev('market', 'Bridgeland night market', at(1, 17), { venue: 'Murdoch Park', neighbourhood: 'Bridgeland', categories: ['food'], pricing: 'free' }),
  ev('kids', 'Saturday storytime and crafts', at(2, 10), { venue: 'Central Library', neighbourhood: 'Downtown', categories: ['family'], pricing: 'free' }),
  ev('flames', 'Flames vs. Oilers', at(3, 19), { venue: 'Scotiabank Saddledome', neighbourhood: 'Beltline', categories: ['sports'] }),
  ev('talk', 'Author talk: the Bow River, upstream', at(5, 19), { venue: 'Memorial Park Library', neighbourhood: 'Beltline' }),
  ev('play', 'Theatre Calgary: opening night', at(6, 19), { venue: 'Max Bell Theatre', neighbourhood: 'Downtown', categories: ['arts'] }),
];
const eventsBase = { recipient: PROFILE.email, displayName: PROFILE.displayName, unsubscribeUrl: eventsUnsubscribeUrl('https://calgarywatch.ca', PROFILE.uid, 'a'.repeat(32)), branding: BRANDING, at: THURSDAY };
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
  'thursday-first': ['First Thursday', 'Every reader’s first Thursday', 'Night cover, a received notice (“Tap I’m going and it comes back to you.”), the pick of the week, then the rest by day. Offers Monday.'],
  thursday: ['Picks + reminders', 'Reader who tapped “I’m going”', 'Weekend planner with sunsets, pick of the week ticket, their “You’re going” stubs, then tickets by day, markets and free.'],
  'thursday-fallback': ['Nothing matched', 'Interests with no listings this week', '“Something different” headline: says so plainly, then what else is on. Never an empty email.'],
  'thursday-going-only': ['Reminder only', 'Nothing new, but going to something', '“Your weekend, as planned.” Their going stubs with a countdown, no new picks.'],
  'thursday-no-area': ['No home area', 'Picks without a neighbourhood', 'No distances, and an action notice to add their area.'],
};
for (const [name, options] of THURSDAY_CASES) {
  writeFileSync(`${OUTPUT_DIR}/${name}.html`, browserPreview(renderEventsHtml(options)));
  const [label, who, notes] = THURSDAY_META[name];
  describe(`${name}.html`, 'thursday', label, who, eventsEmailContent(options).subject, notes);
  writeFileSync(`${OUTPUT_DIR}/${name}.txt`, renderEventsText(options));
}

// ── Combined "your week": readers on both lists, one per case ──────────────
const mondayPicks = (interests: Parameters<typeof buildEventPicks>[0]['interests'], going: string[] = []) =>
  buildEventPicks({ entities: EVENTS, occurrences: [], interests, homeArea: 'Beltline', goingIds: new Set(going), now: new Date(NOW), days: 7, limit: 5 });
const quietSummary = buildDigestSummary({ incidents: [], profile: PROFILE, home: HOME, now: NOW });
const combinedBase = {
  summary, displayName: PROFILE.displayName, branding: BRANDING, area: 'Beltline', recipient: PROFILE.email, readerSince: PROFILE.weeklyDigestOptInAt, usual: [2, 6, 3],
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
  'combined-first': ['First combined', 'Reader on both lists, first time', 'Explains once that two emails became one, then Near home, the fold, and Out and about.'],
  combined: ['Your week', 'Reader on both lists', 'The whole paper: looking back and looking ahead, near home, the fold, the pick of the week, going stubs and dated tickets.'],
  'combined-quiet-fallback': ['Quiet + nothing matched', 'Quiet week, interests with no listings', 'A quiet week near home, then what else is on.'],
  'combined-going-only': ['Reminder only', 'Both lists, no new picks but going to something', 'Safety chapter plus the reminder.'],
};
for (const [name, options] of COMBINED_CASES) {
  writeFileSync(`${OUTPUT_DIR}/${name}.html`, browserPreview(renderCombinedHtml(options)));
  const [label, who, notes] = COMBINED_META[name];
  describe(`${name}.html`, 'combined', label, who, combinedEmailContent(options).subject, notes, angleOf(options.summary));
  writeFileSync(`${OUTPUT_DIR}/${name}.txt`, renderCombinedText(options));
}

// ── The one-time "new year, new look" hello (newLook.ts) ───────────────────
// The real senders set `newLook` from the send's week key (2027-W01); these
// previews force it on so the card can be proofed in each register.
{
  const newLookMonday = { ...shared, newLook: true };
  writeFileSync(`${OUTPUT_DIR}/digest-new-look.html`, browserPreview(renderDigestHtml(newLookMonday)));
  writeFileSync(`${OUTPUT_DIR}/digest-new-look.txt`, renderDigestText(newLookMonday));
  describe('digest-new-look.html', 'monday', 'New look hello', 'Returning Monday reader, week 2027-W01 only', digestSubject(summary), 'The Monday brief with the one-time “Happy new year. New year, new look.” card under the masthead, inviting replies.', angleOf(summary));
  const newLookThursday = { ...THURSDAY_CASES[1][1], newLook: true };
  writeFileSync(`${OUTPUT_DIR}/thursday-new-look.html`, browserPreview(renderEventsHtml(newLookThursday)));
  writeFileSync(`${OUTPUT_DIR}/thursday-new-look.txt`, renderEventsText(newLookThursday));
  describe('thursday-new-look.html', 'thursday', 'New look hello', 'Returning Thursday reader who did not get it on Monday, week 2027-W01 only', eventsEmailContent(newLookThursday).subject, 'Thursday picks with the one-time new-look card (warm yellow) under the masthead.');
  const newLookCombined = { ...COMBINED_CASES[1][1], newLook: true };
  writeFileSync(`${OUTPUT_DIR}/combined-new-look.html`, browserPreview(renderCombinedHtml(newLookCombined)));
  writeFileSync(`${OUTPUT_DIR}/combined-new-look.txt`, renderCombinedText(newLookCombined));
  describe('combined-new-look.html', 'combined', 'New look hello', 'Reader on both lists, week 2027-W01 only', combinedEmailContent(newLookCombined).subject, 'Your week with the one-time new-look card under the masthead.', angleOf(newLookCombined.summary));
}

// ── Weather (paper/weather.ts): the week ahead, the weekend planner ────────
// SAMPLE forecast fixture for the week of Mon Jan 11 2027, so the preview
// send dates and the forecast line up. Real runs fetch once per run.
{
  const MON = Date.UTC(2027, 0, 11, 15);
  const THU = Date.UTC(2027, 0, 14, 14);
  const forecast = parseCityPageJson(JSON.parse(readFileSync('tests/fixtures/weather/eccc-citypage-sample-week-2027-01-11.json', 'utf8')), { now: MON });
  const weather = { forecast, warnings: [], normals: { high: -3, low: -15 } };
  const shift = MON - NOW;
  const wxSummary = buildDigestSummary({ incidents: SAMPLE.map((i) => ({ ...i, timestamp: i.timestamp + shift })), profile: PROFILE, home: HOME, now: MON });
  const shiftEvents = (by: number) => EVENTS.map((e) => ({ ...e, start: new Date(Date.parse(e.start!) + by).toISOString(), end: e.end ? new Date(Date.parse(e.end) + by).toISOString() : e.end }));
  const wxPicks = (now: number, days: number, interests: Parameters<typeof buildEventPicks>[0]['interests'], going: string[] = []) =>
    buildEventPicks({ entities: shiftEvents(THU - THURSDAY), occurrences: [], interests, homeArea: 'Beltline', goingIds: new Set(going), now: new Date(now), days, limit: 8 });
  const mondayWx = { ...shared, summary: wxSummary, weather };
  writeFileSync(`${OUTPUT_DIR}/digest-weather.html`, browserPreview(renderDigestHtml(mondayWx)));
  writeFileSync(`${OUTPUT_DIR}/digest-weather.txt`, renderDigestText(mondayWx));
  describe('digest-weather.html', 'monday', 'With weather', 'Monday reader, forecast fetched (sample week)', digestSubject(wxSummary), '“The week ahead” for Calgary right after the week at a glance: seven days, the read line and callouts from the forecast. Shown only when the run’s fetch worked.', angleOf(wxSummary));
  const thursdayWx = { ...eventsBase, at: THU, picks: wxPicks(THU, 10, ['music', 'sports', 'family'], ['flames']), interests: ['music', 'sports', 'family'] as Parameters<typeof buildEventPicks>[0]['interests'], area: 'Beltline', weather };
  writeFileSync(`${OUTPUT_DIR}/thursday-weather.html`, browserPreview(renderEventsHtml(thursdayWx)));
  writeFileSync(`${OUTPUT_DIR}/thursday-weather.txt`, renderEventsText(thursdayWx));
  describe('thursday-weather.html', 'thursday', 'With weather', 'Thursday reader, forecast fetched (sample week)', eventsEmailContent(thursdayWx).subject, 'Each weekend planner day carries its high, low and sky word, with the forecast source under the planner.');
  const combinedWx = { ...combinedBase, summary: wxSummary, picks: wxPicks(MON, 7, ['music', 'family', 'food']), interests: ['music', 'family', 'food'] as Parameters<typeof buildEventPicks>[0]['interests'], weather };
  writeFileSync(`${OUTPUT_DIR}/combined-weather.html`, browserPreview(renderCombinedHtml(combinedWx)));
  writeFileSync(`${OUTPUT_DIR}/combined-weather.txt`, renderCombinedText(combinedWx));
  describe('combined-weather.html', 'combined', 'With weather', 'Reader on both lists, forecast fetched (sample week)', combinedEmailContent(combinedWx).subject, '“The week ahead” (blend) after the glance, before Near home.', angleOf(wxSummary));
}

writeFileSync(`${OUTPUT_DIR}/manifest.json`, JSON.stringify({ generatedFor: summary.weekKey, emails: manifest }, null, 2));
console.log(`Wrote ${manifest.length} described previews, digest, welcome, all three planner-format previews ${THURSDAY_CASES.length} Thursday and ${COMBINED_CASES.length} combined cases to ${OUTPUT_DIR}/`);
console.log(`Subject: ${summary.total} report(s) — ring "${summary.ringLabel}", vs ${summary.previousTotal} last week`);
