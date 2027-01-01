import { INDEXED_DISCOVERY_KINDS, discoveryIndexingEnabled } from './discoveryPublication';
import { GUIDE_FAQS, GUIDE_PATH } from '@/src/content/neighbourhoodWatchGuide';
import { COMMUNITY_FAQS, COMMUNITY_PATH } from '@/src/content/communityWatch';
import { DISCOVERY_SECTIONS, type DiscoveryRepository } from './discovery';
import { discoveryRepository } from '../data/discovery';
import { buildEntityJsonLd, indexableEntities, lastChecked } from './discoverySeo';
import { listingBreadcrumbs, listingDescription, listingTitle } from './listingSeo';
import {
  AIRDRIE_GUIDE_FAQS,
  AIRDRIE_GUIDE_PATH,
} from '@/src/content/airdrieCrimeMapGuide';
import { BEST_CATEGORIES } from '@/src/content/bestOf';
import { BEST_PATH, bestCategory, bestIndexJsonLd, bestItemListJsonLd, bestPath } from './bestOf';
import { DEFAULT_SHARE_ALT, DEFAULT_SHARE_IMAGE, SHARE_CARD, shareCardFor } from './shareImage';
import { SAFETY_PATH, SAFETY_TOPICS, SAFETY_UPDATED } from '@/src/content/safetyTopics';
import { safetyJsonLd, safetyPath } from './safety';
import { CALGARY, CALGARY_311_DATASET, ORGANIZATION_REF, SAFETY_MENTIONS, WEBSITE_REF, topic } from './entityGraph';
import { snapshotRankings, SNAPSHOT_UPDATED } from './communitySnapshot';
import { communityDescription, communityPath, communityTitle, MIN_INDEXED_REPORTS } from './communityPages';
import { SPOTLIGHTS } from '@/src/content/spotlights';
import { FEATURES } from '@/src/content/features';
import { featurePath } from './features';
import { COLUMNS } from '@/src/content/columns';
import { columnPath } from './columns';
import { spotlightBySlug, spotlightJsonLd, spotlightPath, SPOTLIGHT_PATH } from './spotlights';
import { LOCAL_SERVICES } from '../data/localServices';
import { allShelves, shelfFor } from './cwPicks';
import { CORRIDORS, HIGHWAYS_PATH, corridorPath } from './highways';
import { deskDescription, deskIndexable, deskJsonLd, deskTitle, deskUpdated } from './pickSeo';

/**
 * Single source of truth for per-route SEO.
 *
 * Consumed by two places that must never disagree:
 *  - src/components/SeoManager.tsx — updates the live document on navigation
 *  - scripts/prerender.ts          — bakes the same tags into static HTML at
 *                                    build time, so crawlers that do not run
 *                                    JavaScript (Bing, and every social
 *                                    scraper) see the right metadata
 *
 * If these two ever drift, shared links start showing the wrong title. Keeping
 * the config and the JSON-LD builder here means they cannot.
 */

export type PageSchemaType = 'WebPage' | 'AboutPage' | 'CollectionPage';

export interface SeoConfig {
  title: string;
  description: string;
  index: boolean;
  /** A noindex page whose links still count, e.g. an event that has ended: its link equity
   * flows on to the organizer's evergreen profile instead of being thrown away. */
  follow?: boolean;
  pageType: PageSchemaType;
  dateModified?: string;
  image?: string;
  /** Link-preview image details; set together with `image` when its size is known. */
  imageAlt?: string;
  imageWidth?: number;
  imageHeight?: number;
}

export const PRODUCTION_ORIGIN = 'https://calgarywatch.ca';
export const DEFAULT_IMAGE = DEFAULT_SHARE_IMAGE;
const LAST_MOD = '2026-08-13';
const SEO_REFRESH_MOD = '2026-08-29';

export const ROUTE_SEO: Record<string, SeoConfig> = {
  '/community': {
    title: 'Calgary Crime Watch: Live Community Safety Map | CalgaryWatch',
    description: 'Calgary’s community watch map: crime and safety reports from neighbours, Calgary Police news releases, City of Calgary data and alerts, pinned where they happened. Free.',
    index: true,
    pageType: 'WebPage',
    image: DEFAULT_IMAGE,
  },
  '/': {
    title: 'Calgary Crime Watch, Live Safety Map & Events | CalgaryWatch',
    description:
      'What’s happening in Calgary: a live Calgary crime map from neighbours and official sources, plus events, markets and local places. Free, Calgary only.',
    index: true,
    pageType: 'WebPage',
    dateModified: LAST_MOD,
    image: DEFAULT_IMAGE,
  },
  '/map': {
    title: 'Calgary Crime Map: Recent Reports Near You | CalgaryWatch',
    description:
      'Check recent Calgary crime, traffic, weather, infrastructure and emergency reports near you. Every map marker includes its time and source.',
    index: true,
    pageType: 'WebPage',
    dateModified: SEO_REFRESH_MOD,
    image: DEFAULT_IMAGE,
  },
  '/about': {
    title: 'About CalgaryWatch | Community Crime & Safety Map',
    description:
      'Learn how Calgary Watch combines community reports and public data into one map for Calgary-area neighbours. See it. Share it. Calgary knows.',
    index: true,
    pageType: 'AboutPage',
    dateModified: LAST_MOD,
    image: DEFAULT_IMAGE,
  },
  '/coverage': {
    title: 'Calgary Safety Map Sources | CalgaryWatch',
    description:
      'Every source behind the Calgary Watch safety map: neighbour reports, Calgary Police news releases, City of Calgary 311 and traffic, weather and emergency alerts, and power outages, with how often each updates.',
    index: true,
    pageType: 'CollectionPage',
    dateModified: LAST_MOD,
    image: DEFAULT_IMAGE,
  },
  '/calgary-neighbourhood-watch': {
    title: 'Calgary Crime Map & Neighbourhood Watch Guide',
    description:
      'Check recent Calgary reports near you, understand crime-map sources, learn how Block Watch differs, and choose the right official reporting channel.',
    index: true,
    pageType: 'WebPage',
    dateModified: SEO_REFRESH_MOD,
    image: DEFAULT_IMAGE,
  },
  '/airdrie-crime-map': {
    title: 'Airdrie Crime Map: Recent Reports & Official RCMP Map',
    description:
      'Check recent Airdrie-area community reports and compare the City of Airdrie’s official map for crime reported to RCMP. Includes reporting contacts.',
    index: true,
    pageType: 'WebPage',
    dateModified: SEO_REFRESH_MOD,
    image: DEFAULT_IMAGE,
  },
  '/check-your-community': {
    title: 'Where Does Your Calgary Community Rank? | CalgaryWatch',
    description:
      'Type your Calgary community, guess where it ranks for 311 reports, then see the answer, the rate per 1,000 residents, the trend, and compare it side by side with any other community.',
    index: true,
    pageType: 'WebPage',
    dateModified: '2026-12-04',
    image: DEFAULT_IMAGE,
  },
  '/admin': {
    title: 'Admin Portal | CalgaryWatch',
    description: 'Administrative dashboard for Calgary Watch operations and moderation.',
    index: false,
    pageType: 'WebPage',
  },
  '/admin/users': {
    title: 'User Directory | CalgaryWatch Admin',
    description: 'Administrative user directory for Calgary Watch.',
    index: false,
    pageType: 'WebPage',
  },
  '/admin/incidents': {
    title: 'Report Directory | CalgaryWatch Admin',
    description: 'Administrative report directory for Calgary Watch.',
    index: false,
    pageType: 'WebPage',
  },
  '/privacy': {
    title: 'Privacy Policy | CalgaryWatch',
    description:
      'Learn what Calgary Watch collects, why it is needed, how long it is retained, and how to exercise your privacy choices.',
    index: true,
    pageType: 'WebPage',
    dateModified: SEO_REFRESH_MOD,
    image: DEFAULT_IMAGE,
  },
  '/date-night': {
    title: 'Date Night in Calgary: Shows, Festivals & Ideas for Two | CalgaryWatch',
    description:
      'Date night ideas in Calgary, checked with the organizers: theatre, concerts, festival nights and a Christmas market evening, plus what’s on this week and free ideas. Picks are never paid for.',
    index: true,
    pageType: 'WebPage',
    dateModified: '2026-09-28',
    image: DEFAULT_IMAGE,
  },
  '/getaways': {
    title: 'Getaways from Calgary: Winter Weekend Trips Within a Day’s Drive | CalgaryWatch',
    description:
      'Winter getaways from Calgary, checked with each place: Banff Upper Hot Springs, SnowDays and Ice Magic, Radium hot pools, Royal Tyrrell Museum, Nikka Yuko Winter Light Festival and ski days in Golden, Fernie and Kimberley, with drive times and road tips.',
    index: true,
    pageType: 'WebPage',
    dateModified: '2026-12-08',
    image: DEFAULT_IMAGE,
  },
  [HIGHWAYS_PATH]: {
    title: 'Highway Conditions Out of Calgary: QEII, Trans-Canada, Highway 2 Live | CalgaryWatch',
    description: 'Live road conditions, closures and road temperatures from 511 Alberta on the drives out of Calgary: Calgary to Edmonton (QEII), Banff and Lake Louise (Trans-Canada), Lethbridge, Medicine Hat, Drumheller, Kananaskis and the Icefields Parkway.',
    index: true,
    pageType: 'CollectionPage',
    dateModified: '2026-12-26',
    image: DEFAULT_IMAGE,
  },
  ...Object.fromEntries(CORRIDORS.map(c => [corridorPath(c), {
    title: `${c.title} Highway Conditions Today: Road Report and Closures | CalgaryWatch`,
    description: `Live ${c.title} road conditions from 511 Alberta: stretch-by-stretch winter driving reports, closures, collisions and road temperatures on ${c.route}. ${c.km} km, about ${Math.round(c.minutes / 60 * 10) / 10} hours in good conditions.`,
    index: true,
    pageType: 'WebPage' as const,
    dateModified: '2026-12-26',
    image: DEFAULT_IMAGE,
  }])),
  '/gift-guide': {
    title: 'Last-Minute Gift Guide: Gifts From Calgary Shops | CalgaryWatch',
    description:
      'Last-minute Christmas gifts from independent Calgary businesses, one per shop, picked and priced by the people who make or sell them: treats, local whisky, experiences and more. Editor’s Picks are labelled as paid.',
    index: true,
    pageType: 'WebPage',
    dateModified: '2026-12-09',
    image: DEFAULT_IMAGE,
  },
  '/give': {
    title: 'Where to Help in Calgary This Winter: Donations & Volunteering | CalgaryWatch',
    description:
      'What the Calgary Food Bank, The Mustard Seed, Inn from the Cold, the Drop-In Centre, Alpha House, the Veterans Association Food Bank and Calgary Humane Society are asking for this winter, where to drop items off, opening hours, and how to give or volunteer. From each charity’s own page.',
    index: true,
    pageType: 'WebPage',
    dateModified: '2026-12-22',
    image: DEFAULT_IMAGE,
  },
  '/network': {
    title: 'The CalgaryWatch Network: Free Intros for Calgary Businesses | CalgaryWatch',
    description:
      'A free network for Calgary businesses: opt-in introductions to other local businesses and community groups, a member perk swap, neighbourhood features on @calgarydaily and a monthly brief of what Calgarians search for.',
    index: true,
    pageType: 'WebPage',
    dateModified: '2026-12-22',
    image: DEFAULT_IMAGE,
  },
  '/vendor': {
    title: 'Sell at Calgary Markets: Free Vendor Account | CalgaryWatch',
    description:
      'A free vendor account for Calgary makers, growers and food vendors: save your details once, see your market applications in one place, and find upcoming Calgary market days that fit the dates you’re free.',
    index: true,
    pageType: 'WebPage',
    dateModified: '2027-01-01',
    image: DEFAULT_IMAGE,
  },
  '/partners': {
    title: 'How CalgaryWatch Works With Local Businesses | CalgaryWatch',
    description:
      'Free, source-checked listings for Calgary businesses, picks that are never sold, how Featured partner placements will be labelled, and why we may have emailed you.',
    index: true,
    pageType: 'WebPage',
    dateModified: SEO_REFRESH_MOD,
    image: DEFAULT_IMAGE,
  },
  '/ads-webinar': {
    title: 'Free Ads Webinar for Calgary Businesses, Dec 18 | Arctos Launchpad x CalgaryWatch',
    description: 'A free one-hour live session: watch Google and Facebook ads get set up for a real Calgary business, step by step, and leave with a launch checklist. Friday December 18, noon, online.',
    index: true,
    pageType: 'WebPage',
    dateModified: '2026-12-03',
    image: DEFAULT_IMAGE,
  },
  '/ads-webinar/live': {
    title: 'Join the ads webinar | Arctos Launchpad',
    description: 'The join link for the free ads webinar.',
    index: false,
    pageType: 'WebPage',
  },
  '/plans': {
    title: 'Your Calgary plans | CalgaryWatch',
    description: 'Pick what you’re into, say “I’m going” to Calgary events, collect badges and get Thursday event picks near home.',
    index: false,
    pageType: 'WebPage',
  },
  '/picks': {
    title: 'Who to Call in Calgary: Plumbers, Electricians, Furnace Repair & More | CalgaryWatch',
    description: 'Local Calgary plumbers, electricians, furnace repair, window cleaners and junk haulers, each checked against its own site, with what to ask and when to book. One vetted CalgaryWatch Pick per service. Never bought.',
    index: true,
    pageType: 'WebPage',
    image: DEFAULT_IMAGE,
  },
  '/review': {
    title: 'How did it go? | CalgaryWatch',
    description: 'Tell CalgaryWatch how a job went.',
    index: false,
    pageType: 'WebPage',
  },
  '/unsubscribe': {
    title: 'Email Preferences | CalgaryWatch',
    description: 'Update Calgary Watch email preferences securely.',
    index: false,
    pageType: 'WebPage',
  },
};

// Inventory shells stay noindex until they contain verified, useful content.
for (const section of DISCOVERY_SECTIONS) {
  ROUTE_SEO[section.path] = { title: `${section.label} in Calgary | CalgaryWatch`, description: `Explore Calgary ${section.label.toLowerCase()}. Our first verified collection is being prepared.`, index: false, pageType: 'CollectionPage', image: DEFAULT_IMAGE };
}
// The hubs with real, source-checked content are indexed (owner decision 2026-09-28; /local joined
// 2026-10-21 once it had 42 sourced profiles). Single listings follow discoveryIndexingEnabled.
const HUBS: Record<string, { title: string; description: string }> = {
  '/events': { title: 'Events in Calgary This Week | CalgaryWatch', description: 'What’s on in Calgary: theatre, concerts, talks, festivals and family events, each checked against the organizer’s own listing. Updated every day.' },
  '/markets': { title: 'Calgary Farmers’ Markets & Makers’ Markets | CalgaryWatch', description: 'Calgary farmers’ and makers’ markets with their next real dates and hours, from Crossroads and Calgary Farmers’ Market to seasonal Christmas markets.' },
  '/guides': { title: 'Calgary Guides: Walks, Markets & Neighbourhoods | CalgaryWatch', description: 'Self-guided days out in Calgary: the Bow River walk, a free day downtown, the city’s farmers’ markets, and Inglewood and Ramsay on foot.' },
  '/local': { title: 'Local Calgary Places, Venues & Organizers | CalgaryWatch', description: 'Calgary theatres, markets, cafés, community associations and the organizers behind local events, each with its address, official links and what’s coming up.' },
  '/neighbourhoods': { title: 'Calgary Neighbourhood Guides | CalgaryWatch', description: 'Guides to Calgary neighbourhoods like Inglewood, Kensington, the Beltline, Bridgeland and Marda Loop: what’s there and what’s on.' },
};
for (const [path, hub] of Object.entries(HUBS)) ROUTE_SEO[path] = { ...ROUTE_SEO[path], ...hub, index: true };
// Best of Calgary (experiment, 2026-10-21): every fact is cited, so the lists are indexed.
ROUTE_SEO[BEST_PATH] = {
  title: 'Best of Calgary: Pho, Pizza & Trusted Local Services | CalgaryWatch',
  description: 'Calgary’s best pho and pizza, ranked only by how many independent guides and awards name them, plus local window cleaners and junk haulers compared. Every fact cited, nothing paid for.',
  index: true,
  pageType: 'CollectionPage',
  dateModified: '2026-10-21',
  image: DEFAULT_IMAGE,
};
for (const c of BEST_CATEGORIES) {
  ROUTE_SEO[bestPath(c)] = { title: c.seoTitle, description: c.seoDescription, index: true, pageType: 'CollectionPage', dateModified: c.updated, image: DEFAULT_IMAGE };
}
// Calgary safety news (experiment, 2026-10-21): one page per crime people search for.
ROUTE_SEO[SAFETY_PATH] = {
  title: 'Calgary Crime News Today: Police & Safety Headlines | CalgaryWatch',
  description: 'Recent Calgary crime and safety headlines from CTV, CBC, Global, CityNews, LiveWire, the Herald, the Sun and Calgary Police, sorted by topic, with who to call and what neighbours can do.',
  index: true,
  pageType: 'CollectionPage',
  dateModified: SAFETY_UPDATED,
  image: DEFAULT_IMAGE,
};
for (const t of SAFETY_TOPICS) {
  ROUTE_SEO[safetyPath(t)] = { title: t.seoTitle, description: t.seoDescription, index: true, pageType: 'CollectionPage', dateModified: SAFETY_UPDATED, image: DEFAULT_IMAGE };
}
// CalgaryWatch Spotlights: long-form, sourced features; evergreen, so indexed after the promo ends too.
for (const s of SPOTLIGHTS) {
  ROUTE_SEO[spotlightPath(s)] = {
    title: s.seo.title,
    description: s.seo.description,
    index: true,
    pageType: 'WebPage',
    dateModified: s.updated,
    image: DEFAULT_IMAGE,
  };
}
// Paid holiday Features: indexed (they are the business's holiday listing), disclosed as paid on the page.
for (const f of FEATURES) {
  ROUTE_SEO[featurePath(f)] = { title: f.seo.title, description: f.seo.description, index: true, pageType: 'WebPage', dateModified: f.updated, image: DEFAULT_IMAGE };
}
// "Ask a pro" columns: a Calgary tradesperson's own advice, evergreen and indexed.
for (const c of COLUMNS) {
  ROUTE_SEO[columnPath(c)] = { title: c.seo.title, description: c.seo.description, index: true, pageType: 'WebPage', dateModified: c.updated, image: DEFAULT_IMAGE };
}
// Pick desks (2026-11-12): a desk with 3+ checked companies is the page for "best <trade> Calgary",
// unless a Best of Calgary list already covers that service (one page per intent). Thinner desks stay noindex.
const SEO_YEAR = new Date().getFullYear();
for (const shelf of allShelves(discoveryRepository.list())) {
  const s = shelf.service;
  const index = deskIndexable(shelf);
  ROUTE_SEO[`/picks/${s.id}`] = index
    ? { title: deskTitle(shelf, SEO_YEAR), description: deskDescription(shelf), index: true, pageType: 'CollectionPage', image: DEFAULT_IMAGE, ...(deskUpdated(shelf) ? { dateModified: deskUpdated(shelf) } : {}) }
    : { title: `${s.label} in Calgary, checked | CalgaryWatch Picks`, description: `Local Calgary ${s.label.toLowerCase()}, A–Z, with what to ask on the phone and when to book. One CalgaryWatch Pick per service, vetted and never bought.`, index: false, pageType: 'CollectionPage', image: DEFAULT_IMAGE };
}
// "calgary events this weekend" / "things to do in calgary this weekend" are some of the biggest
// local searches; /events ranked ~19 for them (Search Console, Nov 2026) because the weekend page
// was noindex. The weekend boards are real, dated lists, so they are indexed (2026-11-21).
const WEEKEND_SEO: Record<string, { title: string; description: string }> = {
  '/events/this-weekend': { title: 'Things to Do in Calgary This Weekend: Events & Festivals | CalgaryWatch', description: 'Calgary events this weekend, Friday to Sunday: festivals, lights, shows, concerts, markets and family days out, each checked against the organizer’s own listing. Updated every day.' },
  '/markets/this-weekend': { title: 'Calgary Markets This Weekend: Christmas & Farmers’ Markets | CalgaryWatch', description: 'Which Calgary Christmas, farmers’ and makers’ markets are open this weekend, with real dates, hours and locations, checked against each market’s own site. Updated every day.' },
};
ROUTE_SEO['/search'] = { title: 'Search CalgaryWatch', description: 'Search a Calgary neighbourhood or street for recent reports, or find events, markets and local places.', index: false, pageType: 'CollectionPage' };
for (const route of ['/events/today', '/events/this-weekend', '/markets/this-weekend', '/local/food', '/local/shopping', '/local/services', '/local/arts']) {
  ROUTE_SEO[route] = { ...ROUTE_SEO['/' + route.split('/')[1]], index: false, title: `${route.endsWith('this-weekend') ? 'This weekend' : route.endsWith('today') ? 'Today' : route.split('/').at(-1)} in Calgary | CalgaryWatch` };
}
for (const [route, seo] of Object.entries(WEEKEND_SEO)) ROUTE_SEO[route] = { ...ROUTE_SEO[route], ...seo, index: true };

/** Breadcrumb entries per route for JSON-LD. */
export const ROUTE_BREADCRUMBS: Record<string, { name: string; item: string }[]> = {
  '/community': [{ name: 'Home', item: `${PRODUCTION_ORIGIN}/` }, { name: 'Calgary Crime Watch', item: `${PRODUCTION_ORIGIN}/community` }],
  '/': [{ name: 'Home', item: `${PRODUCTION_ORIGIN}/` }],
  '/map': [
    { name: 'Home', item: `${PRODUCTION_ORIGIN}/` },
    { name: 'Live Map', item: `${PRODUCTION_ORIGIN}/map` },
  ],
  '/about': [
    { name: 'Home', item: `${PRODUCTION_ORIGIN}/` },
    { name: 'About', item: `${PRODUCTION_ORIGIN}/about` },
  ],
  '/coverage': [
    { name: 'Home', item: `${PRODUCTION_ORIGIN}/` },
    { name: 'Coverage Guide', item: `${PRODUCTION_ORIGIN}/coverage` },
  ],
  '/calgary-neighbourhood-watch': [
    { name: 'Home', item: `${PRODUCTION_ORIGIN}/` },
    { name: 'Calgary Crime Map & Neighbourhood Watch Guide', item: `${PRODUCTION_ORIGIN}/calgary-neighbourhood-watch` },
  ],
  '/airdrie-crime-map': [
    { name: 'Home', item: `${PRODUCTION_ORIGIN}/` },
    { name: 'Airdrie Crime Map Guide', item: `${PRODUCTION_ORIGIN}/airdrie-crime-map` },
  ],
  '/check-your-community': [
    { name: 'Home', item: `${PRODUCTION_ORIGIN}/` },
    { name: 'Check Your Community', item: `${PRODUCTION_ORIGIN}/check-your-community` },
  ],
  '/privacy': [
    { name: 'Home', item: `${PRODUCTION_ORIGIN}/` },
    { name: 'Privacy Policy', item: `${PRODUCTION_ORIGIN}/privacy` },
  ],
  '/partners': [
    { name: 'Home', item: `${PRODUCTION_ORIGIN}/` },
    { name: 'For local businesses', item: `${PRODUCTION_ORIGIN}/partners` },
  ],
};

// One page per Calgary community (/check-your-community/:slug), from the 311
// snapshot taken at deploy. Quiet communities are rendered but not indexed.
for (const r of snapshotRankings()) {
  const path = communityPath(r.slug);
  ROUTE_SEO[path] = {
    title: communityTitle(r),
    description: communityDescription(r),
    index: r.total >= MIN_INDEXED_REPORTS,
    pageType: 'WebPage',
    ...(SNAPSHOT_UPDATED ? { dateModified: SNAPSHOT_UPDATED.slice(0, 10) } : {}),
    image: DEFAULT_IMAGE,
  };
  ROUTE_BREADCRUMBS[path] = [{ name: 'Home', item: `${PRODUCTION_ORIGIN}/` }, { name: 'Check Your Community', item: `${PRODUCTION_ORIGIN}/check-your-community` }, { name: r.name, item: `${PRODUCTION_ORIGIN}${path}` }];
}
ROUTE_BREADCRUMBS[SAFETY_PATH] = [{ name: 'Home', item: `${PRODUCTION_ORIGIN}/` }, { name: 'Calgary safety news', item: `${PRODUCTION_ORIGIN}${SAFETY_PATH}` }];
for (const t of SAFETY_TOPICS) {
  ROUTE_BREADCRUMBS[safetyPath(t)] = [...ROUTE_BREADCRUMBS[SAFETY_PATH], { name: t.label, item: `${PRODUCTION_ORIGIN}${safetyPath(t)}` }];
}

for (const s of SPOTLIGHTS) {
  ROUTE_BREADCRUMBS[spotlightPath(s)] = [{ name: 'Home', item: `${PRODUCTION_ORIGIN}/` }, { name: 'Events', item: `${PRODUCTION_ORIGIN}/events` }, { name: s.name, item: `${PRODUCTION_ORIGIN}${spotlightPath(s)}` }];
}

for (const f of FEATURES) {
  ROUTE_BREADCRUMBS[featurePath(f)] = [{ name: 'Home', item: `${PRODUCTION_ORIGIN}/` }, { name: 'Events', item: `${PRODUCTION_ORIGIN}/events` }, { name: f.name, item: `${PRODUCTION_ORIGIN}${featurePath(f)}` }];
}

for (const c of COLUMNS) {
  ROUTE_BREADCRUMBS[columnPath(c)] = [{ name: 'Home', item: `${PRODUCTION_ORIGIN}/` }, { name: 'Calgary safety news', item: `${PRODUCTION_ORIGIN}${SAFETY_PATH}` }, { name: c.title, item: `${PRODUCTION_ORIGIN}${columnPath(c)}` }];
}

ROUTE_BREADCRUMBS['/picks'] = [{ name: 'Home', item: `${PRODUCTION_ORIGIN}/` }, { name: 'Who to call', item: `${PRODUCTION_ORIGIN}/picks` }];
for (const s of LOCAL_SERVICES) ROUTE_BREADCRUMBS[`/picks/${s.id}`] = [...ROUTE_BREADCRUMBS['/picks'], { name: `${s.label} in Calgary`, item: `${PRODUCTION_ORIGIN}/picks/${s.id}` }];
ROUTE_BREADCRUMBS[BEST_PATH] = [{ name: 'Home', item: `${PRODUCTION_ORIGIN}/` }, { name: 'Best of Calgary', item: `${PRODUCTION_ORIGIN}${BEST_PATH}` }];
for (const c of BEST_CATEGORIES) {
  ROUTE_BREADCRUMBS[bestPath(c)] = [...ROUTE_BREADCRUMBS[BEST_PATH], { name: c.label, item: `${PRODUCTION_ORIGIN}${bestPath(c)}` }];
}

/** Routes that get a prerendered HTML file. Excludes noindex routes like /admin. */
export const PRERENDER_ROUTES = Object.entries(ROUTE_SEO)
  .filter(([, config]) => config.index)
  .map(([route]) => route);

/**
 * Public utility pages also need correct first-response robots/canonical tags.
 * They are rendered as static files but deliberately excluded from the sitemap.
 */
export const PRERENDER_OUTPUT_ROUTES = [...PRERENDER_ROUTES, '/unsubscribe', '/plans', ...snapshotRankings().filter(r => r.total < MIN_INDEXED_REPORTS).map(r => communityPath(r.slug)), ...Object.keys(ROUTE_SEO).filter(route => DISCOVERY_SECTIONS.some(s => route.startsWith(s.path)) || route === '/search')];

/**
 * The SEO config for a route, with its link-preview card: listings, hubs and
 * Best of Calgary lists get their own generated card (src/lib/shareImage.ts),
 * everything else the site picture, both with size and alt text.
 */
export function getSeoConfig(pathname: string, repository: DiscoveryRepository = discoveryRepository): SeoConfig {
  const config = routeSeoConfig(pathname, repository);
  const card = shareCardFor(pathname, repository);
  if (card) return { ...config, image: `${PRODUCTION_ORIGIN}${card.path}`, imageAlt: card.alt, imageWidth: SHARE_CARD.width, imageHeight: SHARE_CARD.height };
  if (config.image === DEFAULT_IMAGE) return { ...config, imageAlt: DEFAULT_SHARE_ALT, imageWidth: SHARE_CARD.width, imageHeight: SHARE_CARD.height };
  return config;
}

function routeSeoConfig(pathname: string, repository: DiscoveryRepository): SeoConfig {
  if(pathname.startsWith('/organization/'))return {title:'Manage your organization | CalgaryWatch',description:'Your verified organization profile and events workspace.',index:false,pageType:'WebPage'};
  const claimMatch = pathname.match(/^\/claim\/([^/]+)$/);
  let claimId: string | undefined;
  try { claimId = claimMatch ? decodeURIComponent(claimMatch[1]) : undefined; } catch { /* Malformed route remains noindex below. */ }
  const claimEntity = claimId
    ? repository.list().find(entity => entity.id === claimId && ['event', 'market', 'business'].includes(entity.kind))
    : undefined;
  if (claimEntity) return {
    title: `Claim ${claimEntity.title} | CalgaryWatch`,
    description: `Verify that you represent ${claimEntity.title} to request updates to its CalgaryWatch dates, photos and links.`,
    index: false,
    pageType: 'WebPage',
    image: claimEntity.image ? new URL(claimEntity.image.src, PRODUCTION_ORIGIN).href : DEFAULT_IMAGE,
  };
  const [section, slug] = pathname.split('/').filter(Boolean);
  const kind = DISCOVERY_SECTIONS.find(s => s.path === `/${section}`)?.kind;
  const entity = kind && slug ? repository.find(kind, slug) : undefined;
  if (entity) {
    const index = discoveryIndexingEnabled && INDEXED_DISCOVERY_KINDS.has(entity.kind) && indexableEntities([entity]).length > 0;
    // An ended event stays out of the index, but its links (organizer profile, venue, similar
    // events) still pass on what the page earned in search. ScreamFest's nightly pages drew 5,800+
    // impressions in Oct 2026; with nofollow all of that was dropped when the run ended.
    const follow = !index && entity.kind === 'event' && entity.status === 'published' && Date.parse(entity.end) <= Date.now();
    return { title: listingTitle(entity, repository.list()), description: listingDescription(entity, repository.occurrences(), repository.list()), ...(lastChecked(entity) ? { dateModified: lastChecked(entity) } : {}), index, ...(follow ? { follow } : {}), pageType: 'WebPage', image: entity.image ? new URL(entity.image.src, PRODUCTION_ORIGIN).href : DEFAULT_IMAGE };
  }
  return ROUTE_SEO[pathname] ?? { title: 'Listing unavailable | CalgaryWatch', description: 'This listing has not been published or could not be found.', index: false, pageType: 'WebPage' };
}

/** Absolute URL for a route, given the origin the page is being served from. */
export function pageUrlFor(pathname: string, origin: string): string {
  return `${origin}${pathname === '/' ? '/' : pathname}`;
}

export const ROBOTS_INDEX = 'index, follow, max-image-preview:large, max-snippet:-1';
export const ROBOTS_NOINDEX = 'noindex, nofollow';
export const ROBOTS_NOINDEX_FOLLOW = 'noindex, follow';
/** The robots value for a page's config. */
export const robotsFor = (config: Pick<SeoConfig, 'index' | 'follow'>) => (config.index ? ROBOTS_INDEX : config.follow ? ROBOTS_NOINDEX_FOLLOW : ROBOTS_NOINDEX);

/**
 * WebPage JSON-LD for a route. Shared so the prerendered markup and the
 * client-injected script are byte-identical.
 */
export function buildPageJsonLd(pathname: string, origin: string, repository: DiscoveryRepository = discoveryRepository): object {
  const config = getSeoConfig(pathname, repository);
  const pageUrl = pageUrlFor(pathname, origin);
  const [section, slug] = pathname.split('/').filter(Boolean);
  const hub = DISCOVERY_SECTIONS.find(s => s.path === `/${section}`);
  const kind = hub?.kind;
  const entity = kind && slug ? repository.find(kind, slug) : undefined;
  const best = section === BEST_PATH.slice(1) ? (slug ? bestCategory(slug) : undefined) : undefined;
  const bestList = best ? bestItemListJsonLd(best, origin) : pathname === BEST_PATH ? bestIndexJsonLd(origin) : undefined;
  const safety = safetyJsonLd(pathname);
  const desk = section === 'picks' && slug && config.index ? shelfFor(slug, repository.list()) : null;
  const spotlight = section === SPOTLIGHT_PATH.slice(1) ? spotlightBySlug(slug) : undefined;
  const isCommunityRoute = pathname === '/check-your-community' || pathname.startsWith('/check-your-community/');
  const crumbs = ROUTE_BREADCRUMBS[pathname]
    ?? (entity ? listingBreadcrumbs(entity).map(c => ({ name: c.name, item: `${PRODUCTION_ORIGIN}${c.path}` }))
      : hub && !slug ? [ROUTE_BREADCRUMBS['/'][0], { name: hub.label, item: `${PRODUCTION_ORIGIN}${hub.path}` }]
      : ROUTE_BREADCRUMBS['/']);

  return {
    '@context': 'https://schema.org',
    '@type': config.pageType,
    name: config.title,
    description: config.description,
    url: pageUrl,
    inLanguage: 'en-CA',
    ...(config.dateModified ? { dateModified: config.dateModified } : {}),
    ...(config.image ? { image: config.image } : {}),
    isPartOf: WEBSITE_REF,
    publisher: ORGANIZATION_REF,
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: c.name,
        item: c.item,
      })),
    },
    ...(entity && indexableEntities([entity]).length ? { mainEntity: buildEntityJsonLd(entity, origin, repository.occurrences(), repository.list()) } : {}),
    ...(bestList ? { mainEntity: bestList } : {}),
    ...(spotlight ? { mainEntity: spotlightJsonLd(spotlight, origin, config.image ?? DEFAULT_IMAGE, repository.list()) } : {}),
    ...(safety ? { ...safety, about: safety.about.map(topic), mentions: SAFETY_MENTIONS, spatialCoverage: CALGARY } : {}),
    ...(isCommunityRoute ? { about: [topic('Calgary 311 service requests by community'), CALGARY], isBasedOn: { ...CALGARY_311_DATASET, description: 'Requests residents make to The City of Calgary through 311, published on Calgary Open Data.' }, spatialCoverage: CALGARY } : {}),
    ...(desk ? deskJsonLd(desk, origin) : {}),
    ...(pathname === COMMUNITY_PATH
      ? {
          about: ['Calgary crime map', 'Calgary crime watch', 'Community watch', 'Calgary public safety map'].map(topic),
          mentions: SAFETY_MENTIONS,
          spatialCoverage: CALGARY,
          mainEntity: COMMUNITY_FAQS.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: faq.answer },
          })),
        }
      : pathname === GUIDE_PATH
      ? {
          about: [
            'Calgary neighbourhood watch',
            'Calgary crime map',
            'Block Watch Calgary',
            'Calgary police non-emergency reporting',
          ].map(topic),
          mentions: SAFETY_MENTIONS,
          spatialCoverage: CALGARY,
          mainEntity: GUIDE_FAQS.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        }
      : pathname === AIRDRIE_GUIDE_PATH
        ? {
            about: [
              'Airdrie crime map',
              'Airdrie community reports',
              'Airdrie RCMP reporting',
              'Airdrie police non-emergency contact',
            ].map(topic),
            mainEntity: AIRDRIE_GUIDE_FAQS.map((faq) => ({
              '@type': 'Question',
              name: faq.question,
              acceptedAnswer: {
                '@type': 'Answer',
                text: faq.answer,
              },
            })),
          }
      : {}),
  };
}
