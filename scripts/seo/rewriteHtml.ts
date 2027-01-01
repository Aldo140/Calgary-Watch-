/**
 * Pure HTML tag-rewriting used by the prerender step.
 *
 * Kept separate from the file I/O in prerender.ts so the interesting logic is
 * unit-testable without touching the filesystem or running a build.
 */

import {
  robotsFor,
  ROBOTS_NOINDEX,
  buildPageJsonLd,
  getSeoConfig,
  pageUrlFor,
} from '../../src/lib/seo.js';
import { discoveryRepository } from '../../src/data/discovery';
import { DISCOVERY_SECTIONS, entityPath, matchesPeriod } from '../../src/lib/discovery';
import { publishedInventory } from '../../src/lib/discoveryPublication';
import {
  GUIDE_COMPARISON,
  GUIDE_FAQS,
  GUIDE_PATH,
  GUIDE_SOURCES,
  GUIDE_UPDATED,
} from '../../src/content/neighbourhoodWatchGuide.js';
import {
  AIRDRIE_GUIDE_FAQS,
  AIRDRIE_GUIDE_PATH,
  AIRDRIE_GUIDE_SOURCES,
  AIRDRIE_GUIDE_UPDATED,
  AIRDRIE_MAP_COMPARISON,
} from '../../src/content/airdrieCrimeMapGuide.js';
import { COMMUNITY_FAQS } from '../../src/content/communityWatch.js';
import {
  COVERAGE_BROWSER_SOURCES,
  COVERAGE_FAQS,
  COVERAGE_SERVER_SOURCES,
  coverageSourceLink,
  type CoverageSource,
} from '../../src/content/coverage.js';
import { weekAgenda } from '../../src/lib/discoveryCalendar.js';
import { snapshotRankings, SNAPSHOT_UPDATED } from '../../src/lib/communitySnapshot.js';
import { CHECK_PATH, communityFacts, communityPath, compareSuggestions, CRIME_DATA_NOTE } from '../../src/lib/communityPages.js';
import { ladder, toSlug } from '../../src/lib/communityRank.js';
import type { DiscoveryEntity } from '../../src/types/discovery';
import { calgaryDateTimeFormat } from '../../src/lib/calgaryTz.js';
import { WEBINAR } from '../../src/lib/adsWebinar.js';
import { BEST_CATEGORIES } from '../../src/content/bestOf.js';
import { allShelves, askFor, pickDeskPath, shelfFor } from '../../src/lib/cwPicks.js';
import { deskFaq, deskIndexable, seoNounInline } from '../../src/lib/pickSeo.js';
import { SERVICE_GROUPS, type ServiceGroup } from '../../src/data/localServices.js';
import { SPOTLIGHT_PATH, spotlightBySlug } from '../../src/lib/spotlights.js';
import { FEATURE_PATH, featureBySlug } from '../../src/lib/features.js';
import { COLUMN_PATH, columnBySlug } from '../../src/lib/columns.js';
import { CORRIDORS, HIGHWAYS_PATH, corridorPath } from '../../src/lib/highways.js';
import { BEST_PATH, bestCategory, bestPath, publishersOf, rankPlaces, sourceOf, sourcesFor } from '../../src/lib/bestOf.js';
import { SAFETY_CONTACTS, SAFETY_FAQS, SAFETY_PATH, SAFETY_TOPICS } from '../../src/content/safetyTopics.js';
import { NEWS_FEEDS } from '../../src/content/newsFeeds.js';
import { safetyPath, safetyTopic } from '../../src/lib/safety.js';
import { communitiesFor, headlinesFor, type CrimeNewsFile } from '../../src/lib/safetyNews.js';
import crimeNews from '../../src/generated/crime-news.json';
import { listingBreadcrumbs, relatedGroups } from '../../src/lib/listingSeo.js';
import { organizerProfile } from '../../src/lib/organizations.js';
import { calendarDateForDisplay, lastEventDate } from '../../src/lib/eventSchedule.js';

/**
 * Where a route's static HTML is written, relative to dist/.
 *
 * Flat `<route>.html` rather than `<route>/index.html` on purpose: a directory
 * makes Firebase Hosting 301-redirect /map to /map/, which contradicts the
 * canonical URL and the sitemap. With `cleanUrls: true` Firebase serves
 * map.html at /map with no redirect, and GitHub Pages resolves extensionless
 * URLs to the matching .html file natively.
 */
export function outputPathForRoute(route: string): string {
  if (route === '/') return 'index.html';
  return `${route.replace(/^\//, '').replace(/\/$/, '')}.html`;
}

/** Escape a string for safe use inside a double-quoted HTML attribute. */
export function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Escape text placed inside <title>. */
export function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Prevent a JSON-LD payload from terminating its own <script> block.
 * `</script>` inside JSON would end the element early and break the page.
 */
export function escapeJsonLd(json: string): string {
  return json.replace(/</g, '\\u003c');
}

/**
 * Replace the content of an existing meta tag, or append one before </head>.
 *
 * `[^>]*` spans newlines, so this handles the multi-line meta tags already in
 * index.html (where name and content sit on separate lines).
 */
export function upsertMeta(
  html: string,
  attr: 'name' | 'property',
  key: string,
  content: string,
): string {
  const tag = `<meta ${attr}="${key}" content="${escapeAttr(content)}" />`;
  const existing = new RegExp(`<meta[^>]*${attr}=["']${key}["'][^>]*>`, 'i');

  if (existing.test(html)) return html.replace(existing, tag);
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

/** Replace <link rel="canonical">, or append one. */
export function upsertCanonical(html: string, href: string): string {
  const tag = `<link rel="canonical" href="${escapeAttr(href)}" />`;
  const existing = /<link[^>]*rel=["']canonical["'][^>]*>/i;

  if (existing.test(html)) return html.replace(existing, tag);
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

/** Keep language alternates on the same route as its canonical. */
export function upsertAlternate(
  html: string,
  hreflang: 'en-CA' | 'x-default',
  href: string,
): string {
  const tag = `<link rel="alternate" hreflang="${hreflang}" href="${escapeAttr(href)}" />`;
  const existing = new RegExp(
    `<link[^>]*rel=["']alternate["'][^>]*hreflang=["']${hreflang}["'][^>]*>`,
    'i',
  );
  if (existing.test(html)) return html.replace(existing, tag);
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

/** Replace the <title> element's text. */
export function upsertTitle(html: string, title: string): string {
  const tag = `<title>${escapeText(title)}</title>`;
  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    return html.replace(/<title>[\s\S]*?<\/title>/i, tag);
  }
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

function staticLink(href: string, label: string): string {
  return `<a href="${escapeAttr(href)}">${escapeText(label)}</a>`;
}

function faqList(faqs: readonly { question: string; answer: string }[]): string {
  return faqs.map((faq) => `<details><summary>${escapeText(faq.question)}</summary><p>${escapeText(faq.answer)}</p></details>`).join('');
}

function sourceTable(items: readonly CoverageSource[]): string {
  const rows = items.map((source) => {
    const href = coverageSourceLink(source);
    return `<tr><td>${href ? staticLink(href, source.name) : escapeText(source.name)}</td><td>${escapeText(source.covers)}</td><td>${escapeText(source.often)}</td></tr>`;
  }).join('');
  return `<table><thead><tr><th>Source</th><th>What it covers</th><th>How often</th></tr></thead><tbody>${rows}</tbody></table>`;
}

const calgaryDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
const calgaryDateTime = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayLabel = (date: string) => calgaryDay.format(new Date(`${date}T12:00:00Z`));

/** The homepage week planner, as plain lists: the same days and listings the page shows. */
function weekPlannerHtml(now: Date): string {
  const days = weekAgenda(discoveryRepository.list(), discoveryRepository.occurrences(), 7, now).filter((day) => day.items.length);
  if (!days.length) return '';
  const lists = days.map((day) => {
    const items = day.items.slice(0, 15).map((item) => `<li>${staticLink(item.to, item.title)}${item.place ? ` · ${escapeText(item.place)}` : ''}</li>`).join('');
    return `<h3>${escapeText(dayLabel(day.date))}</h3><ul>${items}</ul>`;
  }).join('');
  return `<section><h2>This week in Calgary</h2>${lists}</section>`;
}

/** A hub's listings, linked, with the line each card shows. */
function hubListingsHtml(kind: DiscoveryEntity['kind'], label: string, now: Date): string {
  const occurrences = discoveryRepository.occurrences();
  const nextMarketDate = (id: string) => occurrences.filter((o) => o.marketId === id && !o.cancelled && Date.parse(o.end) > now.getTime()).map((o) => o.start).sort()[0];
  const entities = discoveryRepository.list()
    .filter((e) => e.kind === kind && !(e.kind === 'event' && Date.parse(e.end) < now.getTime()))
    .sort((a, b) => (a.kind === 'event' && b.kind === 'event' ? Date.parse(a.start) - Date.parse(b.start) : a.title.localeCompare(b.title)));
  if (!entities.length) return '';
  const items = entities.map((e) => {
    const when = e.kind === 'event' ? e.start : e.kind === 'market' ? nextMarketDate(e.id) : undefined;
    const meta = [when ? calgaryDateTime.format(new Date(when)) : '', 'venue' in e && e.venue ? e.venue : e.neighbourhood ?? ''].filter(Boolean).join(' · ');
    return `<li>${staticLink(entityPath(e), e.title)}${meta ? ` — ${escapeText(meta)}` : ''}<br />${escapeText(e.summary)}</li>`;
  }).join('');
  return `<section><h2>${escapeText(label)} in Calgary</h2><ul>${items}</ul></section>`;
}

/** /events/this-weekend and /markets/this-weekend: what is on Friday to Sunday, soonest first. */
function weekendListingsHtml(kind: 'event' | 'market', now: Date): string {
  const occurrences = discoveryRepository.occurrences();
  const weekendOf = (id: string) => occurrences.filter((o) => o.marketId === id && !o.cancelled && matchesPeriod(o.start, o.end, 'this-weekend', now)).map((o) => o.start).sort()[0];
  const rows = discoveryRepository.list()
    .filter((e) => e.kind === kind && publishedInventory(e, now))
    .map((e) => ({ e, when: e.kind === 'event' ? (!e.cancelled && matchesPeriod(e.start, e.end, 'this-weekend', now) ? e.start : undefined) : weekendOf(e.id) }))
    .filter((x): x is { e: DiscoveryEntity; when: string } => !!x.when)
    .sort((a, b) => Date.parse(a.when) - Date.parse(b.when))
    .slice(0, 60);
  if (!rows.length) return '';
  const items = rows.map(({ e, when }) => {
    const meta = [calgaryDateTime.format(new Date(Math.max(Date.parse(when), now.getTime()))), 'venue' in e && e.venue ? e.venue : e.neighbourhood ?? ''].filter(Boolean).join(' · ');
    return `<li>${staticLink(entityPath(e), e.title)} — ${escapeText(meta)}<br />${escapeText(e.summary)}</li>`;
  }).join('');
  return `<section><h2>${kind === 'event' ? 'On this weekend' : 'Open this weekend'}</h2><ul>${items}</ul></section>`;
}

/** Extra sections for routes whose page shows more than a heading and a paragraph. */
function routeSections(pathname: string, now: Date): string {
  const hub = DISCOVERY_SECTIONS.find((section) => section.path === pathname);
  if (hub) return hubListingsHtml(hub.kind, hub.label, now);
  if (pathname === '/events/this-weekend') return weekendListingsHtml('event', now);
  if (pathname === '/markets/this-weekend') return weekendListingsHtml('market', now);
  switch (pathname) {
    case '/':
      return weekPlannerHtml(now);
    case '/community':
      return `<section><h2>Questions people ask</h2>${faqList(COMMUNITY_FAQS)}</section>`;
    case CHECK_PATH: {
      const all = [...snapshotRankings()].sort((a, b) => a.name.localeCompare(b.name));
      return `<section><h2>Every Calgary community</h2><ul>${all.map((r) => `<li>${staticLink(communityPath(r.slug), r.name)}</li>`).join('')}</ul></section>`;
    }
    case '/coverage':
      return `<section><h2>Official feeds collected by our server</h2>${sourceTable(COVERAGE_SERVER_SOURCES)}</section>
        <section><h2>Layers loaded when you open the map</h2>${sourceTable(COVERAGE_BROWSER_SOURCES)}</section>
        <section><h2>Questions about coverage</h2>${faqList(COVERAGE_FAQS.map((f) => ({ question: f.q, answer: f.a })))}</section>`;
    case '/map': {
      const seen = new Set<string>();
      const layers = [...COVERAGE_SERVER_SOURCES, ...COVERAGE_BROWSER_SOURCES].filter((source) => !seen.has(source.name) && seen.add(source.name));
      return `<section><h2>What’s on the Calgary crime map</h2><ul>${layers.map((source) => `<li><strong>${escapeText(source.name)}</strong>: ${escapeText(source.covers)}</li>`).join('')}</ul>
        <p>Neighbour reports are posted by signed-in Calgarians and show up right away. Neighbours can mark a report as seen, still happening or resolved, and it comes off the map after 5 days.</p>
        <p>Call 911 for an emergency or a crime in progress. For Calgary police matters that are not in progress, call 403-266-1234.</p></section>`;
    }
    case '/about':
      return `<section><h2>What Calgary Watch does</h2><ul><li>Community-powered incident reporting</li><li>Real-time map updates and context</li><li>Verified data from official sources</li><li>Privacy-first, anonymous reporting option</li></ul>
        <p>Calgary Police, the City of Calgary, Environment Canada, ENMAX and Alberta Emergency Alerts each publish a real piece of what is happening in the city. Calgary Watch puts them in one view next to what neighbours report, with the source and time on every pin.</p></section>`;
    default:
      return '';
  }
}

/**
 * Meaningful first-response HTML for crawlers and browsers before React boots.
 * The copy mirrors content that is visible in the corresponding React page;
 * it is not crawler-only content or a separate keyword variant.
 */
export function buildStaticRouteBody(pathname: string, now = new Date()): string {
  if (pathname === BEST_PATH || pathname.startsWith(`${BEST_PATH}/`)) return bestStaticBody(pathname);
  if (pathname === '/ads-webinar') {
    return `<main data-prerendered-route="/ads-webinar"><article>
      <header><p>Free live webinar · Arctos Launchpad × CalgaryWatch</p>
      <h1>Watch ads get built. Live, in a real account.</h1>
      <p>${escapeText(WEBINAR.whenLabel)}. ${escapeText(WEBINAR.where)}. Free. One hour with Aldo Ortiz of Arctos Launchpad, setting up Google Search and Facebook and Instagram ads for a real Calgary business, step by step.</p></header>
      <section><h2>What we'll build together</h2><ol>
        <li>Pick one goal and a budget you can live with.</li>
        <li>Build a Google Search campaign: keywords, negative keywords and the ad.</li>
        <li>Set up a Facebook and Instagram ad.</li>
        <li>Connect tracking so calls, forms and bookings are counted.</li>
        <li>Your questions, live.</li></ol>
      <p>The session isn't recorded; anyone who can't make it live can ask for a short one on one rundown instead. No ad account or ad spend needed to attend.</p></section>
      <p>${staticLink('/ads-webinar#register', 'Save your free seat')}</p>
    </article></main>`;
  }
  if (pathname === '/picks' || pathname.startsWith('/picks/')) return picksStaticBody(pathname);
  if (pathname === SAFETY_PATH || pathname.startsWith(`${SAFETY_PATH}/`)) return safetyStaticBody(pathname);
  if (pathname.startsWith(`${CHECK_PATH}/`)) return communityStaticBody(pathname);
  if (pathname.startsWith(`${SPOTLIGHT_PATH}/`)) return spotlightStaticBody(pathname);
  if (pathname.startsWith(`${FEATURE_PATH}/`)) return featureStaticBody(pathname);
  if (pathname.startsWith(`${COLUMN_PATH}/`)) return columnStaticBody(pathname);
  if (pathname === AIRDRIE_GUIDE_PATH) {
    const comparisons = AIRDRIE_MAP_COMPARISON.map((row) => `
      <tr>
        <td>${escapeText(row.need)}</td>
        <td>${escapeText(row.source)}</td>
        <td>${staticLink(row.action, row.actionLabel)}</td>
      </tr>`).join('');
    const faqs = AIRDRIE_GUIDE_FAQS.map((faq) => `
      <details>
        <summary>${escapeText(faq.question)}</summary>
        <p>${escapeText(faq.answer)}</p>
      </details>`).join('');
    const sources = AIRDRIE_GUIDE_SOURCES.map((source) =>
      `<li>${staticLink(source.url, source.name)}</li>`,
    ).join('');

    return `<main data-prerendered-route="${escapeAttr(pathname)}">
      <article>
        <header>
          <p>Airdrie community safety guide · Reviewed ${escapeText(AIRDRIE_GUIDE_UPDATED)}</p>
          <h1>Airdrie crime maps: know which map you’re reading.</h1>
          <p>Check recent community reports around Airdrie, compare them with the City’s official RCMP-reported crime map, and use the right reporting channel when something needs action.</p>
          <p>${staticLink('/map', 'View Airdrie-area reports')} · ${staticLink(AIRDRIE_GUIDE_SOURCES[0].url, 'Official Airdrie crime map')}</p>
        </header>
        <section>
          <h2>Two maps answer different questions.</h2>
          <p>Calgary Watch helps with recent local awareness. Its markers can come from community submissions or attributed public sources, so each one should be read with its time and source.</p>
          <p>The City of Airdrie’s crime map is the official starting point for crime reported to Airdrie RCMP. Neither map is a public dispatch feed, and neither should be used to follow officers or confirm that a specific response is underway.</p>
        </section>
        <section>
          <h2>Start with the source that matches the need.</h2>
          <table><thead><tr><th>What you need</th><th>Best starting point</th><th>Action</th></tr></thead><tbody>${comparisons}</tbody></table>
        </section>
        <section>
          <h2>Read an incident before drawing a conclusion.</h2>
          <p>Start with the timestamp and then check whether the item was submitted by a community member or attributed to a public source. Marker counts are not crime rates: they depend on the selected time window, available sources, and what people choose to report.</p>
        </section>
        <section>
          <h2>Report through the right channel first.</h2>
          <p>Call 911 for immediate danger or a crime in progress. For an Airdrie police matter that is not in progress, call RCMP non-emergency at 403-945-7267. Calgary Watch posts are not police reports.</p>
        </section>
        <section><h2>Frequently asked questions</h2>${faqs}</section>
        <section><h2>Official Airdrie references</h2><ul>${sources}</ul></section>
      </article>
    </main>`;
  }

  if (pathname === GUIDE_PATH) {
    const comparisons = GUIDE_COMPARISON.map((row) => `
      <tr>
        <td>${escapeText(row.need)}</td>
        <td>${escapeText(row.source)}</td>
        <td>${staticLink(row.action, row.actionLabel)}</td>
      </tr>`).join('');
    const faqs = GUIDE_FAQS.map((faq) => `
      <details>
        <summary>${escapeText(faq.question)}</summary>
        <p>${escapeText(faq.answer)}</p>
      </details>`).join('');
    const sources = GUIDE_SOURCES.map((source) =>
      `<li>${staticLink(source.url, source.name)}</li>`,
    ).join('');

    return `<main data-prerendered-route="${escapeAttr(pathname)}">
      <article>
        <header>
          <p>Independent community safety guide · Reviewed ${escapeText(GUIDE_UPDATED)}</p>
          <h1>Calgary crime map and neighbourhood watch, without the guesswork.</h1>
          <p>Check recent Calgary reports near you, understand where the information came from, and choose the right official channel when something needs action.</p>
          <p>${staticLink('/map', 'Check incidents near me')} · ${staticLink('/map?report=true', 'Sign in to report')}</p>
        </header>
        <section>
          <h2>“Current police activity near me” is not one kind of data.</h2>
          <p>People use that search to mean different things: a siren nearby, a road closed after a collision, a community report, or official crime statistics. No single public map contains every live police call or officer location.</p>
          <p>Calgary Watch shows recent community observations and selected public-source incidents. Every marker should be read with its timestamp and source. It is useful for awareness, but it is not a dispatch feed and cannot confirm that police attended an event.</p>
        </section>
        <section>
          <h2>Choose the source that matches the question.</h2>
          <table><thead><tr><th>What you need</th><th>Best starting point</th><th>Action</th></tr></thead><tbody>${comparisons}</tbody></table>
        </section>
        <section>
          <h2>Block Watch Calgary and Calgary Watch are different.</h2>
          <p>Block Watch generally means neighbours organizing on their own block to reduce opportunities for crime, share prevention information, and report suspicious activity through the appropriate channels.</p>
          <p>Calgary Watch is an independent public map. It is not a Block Watch chapter and is not operated by Calgary Police Service.</p>
        </section>
        <section>
          <h2>Report through the right channel first.</h2>
          <p>Call 911 for an emergency or crime in progress. For Calgary police matters not in progress, call 403-266-1234. Posting to Calgary Watch does not create a police report.</p>
        </section>
        <section><h2>Frequently asked questions</h2>${faqs}</section>
        <section><h2>Official references</h2><ul>${sources}</ul></section>
      </article>
    </main>`;
  }

  const summaries: Record<string, { heading: string; copy: string; links: [string, string][] }> = {
    '/community': {
      heading: 'Calgary crime watch: crime and safety reports from your neighbours, on one map.',
      copy: 'CalgaryWatch Community Watch is a free live crime and safety map for Calgary. Neighbours post what they see, and we add Calgary Police news releases, City of Calgary 311 and traffic data, weather and emergency alerts and power outages. Every pin shows its source. It works alongside Block Watch, neighbourhood watch groups, Facebook groups and Nextdoor. In an emergency call 911.',
      links: [['/map', 'Open the Calgary crime map'], [GUIDE_PATH, 'Start a neighbourhood watch'], ['/coverage', 'Every source we use'], [AIRDRIE_GUIDE_PATH, 'Airdrie crime map guide']],
    },
    '/': {
      heading: 'What’s happening in Calgary.',
      copy: 'CalgaryWatch is Calgary’s crime watch: a live Calgary crime map and public safety map, plus events, markets and local places. Community Watch puts crime and safety reports from neighbours next to Calgary Police news releases, City data, weather and outages. The week planner lists real events and markets by day.',
      links: [['/community', 'Calgary crime watch'], ['/map', 'Live safety map'], ['/events', 'Events'], ['/markets', 'Markets'], ['/local', 'Local'], ['/picks', 'Who to call'], ['/best', 'Best of Calgary'], ['/neighbourhoods', 'Neighbourhoods']],
    },
    '/events': {
      heading: 'Events in Calgary this week.',
      copy: 'What’s on in Calgary, from the organizers’ own listings: theatre, concerts, talks, exhibitions, festivals and family events from Theatre Calgary, Wordfest, Alberta Ballet, the Scotiabank Saddledome, Heritage Park, the University of Calgary, Mount Royal University and more. Every listing links back to the organizer and is checked again every day, so cancelled and past events drop off.',
      links: [['/events/today', 'Today in Calgary'], ['/events/this-weekend', 'This weekend in Calgary'], ['/date-night', 'Date night ideas'], ['/markets', 'Markets']],
    },
    '/markets': {
      heading: 'Calgary farmers’ markets and makers’ markets.',
      copy: 'Calgary’s farmers’ and makers’ markets with their next real dates and hours: Calgary Farmers’ Market South and West, Crossroads Market, Hillhurst Sunnyside, Bridgeland-Riverside, Farmers & Makers at cSPACE, Dalhousie, the Calgary Winter Market, Market Collective and the Spruce Meadows International Christmas Market. Dates come from each market’s own site.',
      links: [['/markets/this-weekend', 'Markets this weekend'], ['/guides', 'Calgary guides'], ['/events', 'Events']],
    },
    '/events/this-weekend': {
      heading: 'Things to do in Calgary this weekend.',
      copy: 'Calgary events from Friday to Sunday, from the organizers’ own listings: light festivals and holiday shows, theatre, concerts, markets, festivals and family days out. Every listing links back to the organizer and is checked again every day, so cancelled and past events drop off.',
      links: [['/events/today', 'Today in Calgary'], ['/markets/this-weekend', 'Markets this weekend'], ['/date-night', 'Date night ideas'], ['/events', 'All events this week']],
    },
    '/markets/this-weekend': {
      heading: 'Calgary markets open this weekend.',
      copy: 'Which Calgary Christmas markets, farmers’ markets and makers’ markets are open this Friday to Sunday, with their real hours and locations. Dates come from each market’s own site and are checked again every day.',
      links: [['/markets', 'All Calgary markets'], ['/events/this-weekend', 'Things to do this weekend'], ['/guides', 'Calgary guides']],
    },
    '/guides': {
      heading: 'Calgary guides.',
      copy: 'Local guides to Calgary: a day along the Bow River from Harvie Passage to the Peace Bridge, Calgary’s farmers’ markets and artisan food halls, and the historic laneways and craft coffee of Inglewood and Ramsay. Each guide links to the places and official sources it’s built from.',
      links: [['/neighbourhoods', 'Neighbourhood guides'], ['/markets', 'Markets'], ['/date-night', 'Date night ideas']],
    },
    '/local': {
      heading: 'Local Calgary places and the people behind what’s on.',
      copy: 'Calgary venues, markets, cafés, community associations and event organizers, each with its address and official links. Organizer profiles list their upcoming events and markets on CalgaryWatch. Listings are free, and a place that confirms it runs a profile is marked Verified.',
      links: [['/events', 'Events'], ['/markets', 'Markets'], ['/neighbourhoods', 'Neighbourhoods'], ['/picks', 'Who to call: plumbers, electricians, furnace repair'], ['/best', 'Best of Calgary lists'], ['/partners', 'How listings work']],
    },
    '/neighbourhoods': {
      heading: 'Calgary neighbourhood guides.',
      copy: 'Guides to Calgary neighbourhoods and what’s on in them: Inglewood, Kensington, the Beltline, Bridgeland-Riverside, Marda Loop, Bowness and Ramsay, quadrant by quadrant. Each one draws on its community association or business improvement area.',
      links: [['/events', 'Events'], ['/guides', 'Calgary guides'], ['/community', 'Calgary crime watch']],
    },
    '/date-night': {
      heading: 'Date night in Calgary.',
      copy: 'Date night ideas in Calgary, from the organizers’ own listings: the 18+ Friday evenings at the Spruce Meadows International Christmas Market and Alberta Ballet’s Nutcracker with the Calgary Philharmonic. Plus arts and nights out on this week and free ideas like the Bow River walk, Inglewood and Kensington. Picks are CalgaryWatch’s own and never paid for.',
      links: [['/events', 'Events this week'], ['/events/this-weekend', 'This weekend in Calgary'], ['/neighbourhoods', 'Neighbourhoods'], ['/partners', 'How we pick']],
    },
    '/getaways': {
      heading: 'Getaways from Calgary.',
      copy: 'Winter trips within a day’s drive of Calgary, checked with each place: Canmore Nordic Centre and Yora Nordic Spa Kananaskis, the Banff Upper Hot Springs and SnowDays, Ice Magic at Lake Louise, the Royal Tyrrell Museum in Drumheller, the Nikka Yuko Winter Light Festival in Lethbridge, the Radium hot pools, and ski days at Kicking Horse, Fernie and Kimberley. With rough drive times, park passes and BC winter tire rules. The trips are CalgaryWatch’s own and never paid for.',
      links: [['/events/this-weekend', 'This weekend in Calgary'], ['/date-night', 'Date night ideas'], ['/guides', 'Calgary guides'], ['/partners', 'How we work with businesses']],
    },
    [HIGHWAYS_PATH]: {
      heading: 'Highways out of Calgary.',
      copy: 'Live road conditions, closures and road temperatures from 511 Alberta, checked about every 15 minutes, for the drives Calgarians make most: Calgary to Edmonton on the QEII (Highway 2), Banff and Lake Louise on the Trans-Canada (Highway 1), Lethbridge, Medicine Hat, Drumheller, Cochrane, Kananaskis (Highway 40) and the Icefields Parkway to Jasper.',
      links: [...CORRIDORS.map(c => [corridorPath(c), `${c.title} road conditions`] as [string, string]), ['/getaways', 'Getaways from Calgary']],
    },
    ...Object.fromEntries(CORRIDORS.map(c => [corridorPath(c), {
      heading: `${c.title}: highway conditions.`,
      copy: `Live 511 Alberta road conditions for ${c.title}, ${c.km} km on ${c.route}: each stretch as road crews report it (bare, wet, snow or ice covered, travel not recommended), closures and collisions, and road weather station temperatures.${c.tip ? ` ${c.tip}` : ''}${c.bc ? ` ${c.bc.note}` : ''}`,
      links: [[HIGHWAYS_PATH, 'All highways out of Calgary'], ...CORRIDORS.filter(x => x.id !== c.id).slice(0, 4).map(x => [corridorPath(x), `${x.title} road conditions`] as [string, string]), ['/getaways', 'Getaways from Calgary']],
    }])),
    '/gift-guide': {
      heading: 'Last-Minute Gift Guide: gifts from Calgary shops.',
      copy: 'One gift from each independent Calgary business, picked and priced by the business: Goodbake brownie party packs, Bridgeland Distillery whisky gift packs at Crowfoot Wine & Spirits, Righteous Gelato tours and Gelato Academy, and more. Free to be in; Editor’s Picks are labelled as paid.',
      links: [['/date-night', 'Date night ideas'], ['/getaways', 'Getaways from Calgary'], ['/partners', 'How we work with businesses']],
    },
    '/map': {
      heading: 'Calgary crime map with recent reports near you',
      copy: 'Explore recent community observations and attributed public-source reports across Calgary and nearby communities. Crime, traffic, weather, infrastructure and emergency markers each include a report time and source. Calgary Watch supports local awareness; it is not a police scanner, dispatch feed or officer tracker.',
      links: [[GUIDE_PATH, 'Understand Calgary crime maps and current activity'], [AIRDRIE_GUIDE_PATH, 'Compare Airdrie crime-map sources'], ['/about', 'How Calgary Watch verifies report sources']],
    },
    '/check-your-community': {
      heading: 'Where does your community rank?',
      copy: 'Type your Calgary community and guess where it lands for City of Calgary 311 reports this year, then see the answer, how it changed over the last full year, its rate per 1,000 residents, and how it compares side by side with any other community. The main rank counts every report, so busy areas like downtown and around the airport rank higher; the per-resident rate, from the City’s 2019 civic census, evens that out and leaves out communities that have grown since. These are 311 requests, not police crime statistics, and CalgaryWatch is not affiliated with the City or Calgary Police.',
      links: [['/map', 'See it on the live map'], ['/coverage', 'Where the data comes from']],
    },
    '/about': {
      heading: 'How Calgary Watch works',
      copy: 'Calgary Watch combines community reports with selected, attributed public-source information to support local awareness. It is independent from Calgary Police Service and is not a substitute for 911.',
      links: [['/map', 'View the live map'], [GUIDE_PATH, 'Neighbourhood watch and reporting guide']],
    },
    '/coverage': {
      heading: 'Where every pin on the Calgary safety map comes from',
      copy: 'Every source behind the CalgaryWatch map: neighbour reports, Calgary Police news releases, City of Calgary 311, traffic and water main breaks, Environment Canada and Alberta Emergency Alerts, ENMAX outages and river levels, with how often each updates. Built for Calgary.',
      links: [['/map', 'View the Calgary-area incident map'], [AIRDRIE_GUIDE_PATH, 'Read the Airdrie crime map guide'], [GUIDE_PATH, 'Read the neighbourhood watch guide']],
    },
    '/give': {
      heading: 'Where to help in Calgary this winter.',
      copy: 'What Calgary charities ask for this winter, from their own pages: the Calgary Food Bank (baby formula, diapers sizes 4 to 6, hygiene items, unopened pet food; warehouse Door 7, 5000 11 Street SE), The Mustard Seed (winter boots, jackets, gloves, blankets, new underwear; 102 11 Ave SE and 5495 61 Ave SE, every day), Inn from the Cold (new snow pants, baby clothes, diapers and family essentials; drop-offs arranged by email) the Calgary Drop-In Centre (money buys essentials in bulk), Alpha House (winter coats, boots, new socks, hand warmers, gift cards), the Veterans Association Food Bank (food and thrift donations; 820 28 Street NE, Mon to Sat) and Calgary Humane Society (pet food, litter, harnesses; 4455 110 Avenue SE). With donate and volunteer links for each.',
      links: [['/network', 'The CalgaryWatch Network'], ['/events', 'Events'], ['/neighbourhoods', 'Neighbourhoods']],
    },
    '/network': {
      heading: 'The CalgaryWatch Network: Calgary businesses, introduced.',
      copy: 'A free network for Calgary businesses. Tell CalgaryWatch what you need and what you are good at, and we introduce you to the local business, community group or customer who fits. We ask both sides privately first and share nothing until both say yes. Members also get a perk swap, neighbourhood features on @calgarydaily, a monthly brief of what Calgarians search for, and a place on the map for community causes they host. Intros are never sold.',
      links: [['/partners', 'How we work with businesses'], ['/local', 'Local places'], ['/submit', 'Add an event']],
    },
    '/partners': {
      heading: 'How CalgaryWatch works with businesses.',
      copy: 'CalgaryWatch lists Calgary events, markets and local places for free, checked against each business’s own page, and @calgarydaily, our sister Instagram account, posts from the same listings. Our picks are never sold. Featured partner placements, when they open, will always be labelled. We email a listed business only at an address it publishes itself, and a reply of “stop” is permanent.',
      links: [['/local', 'Local places'], ['/events', 'Events'], ['/markets', 'Markets'], ['/about', 'About CalgaryWatch']],
    },
    '/vendor': {
      heading: 'One vendor account for every Calgary market.',
      copy: 'Apply to sell at any Calgary market on CalgaryWatch and you get a free vendor account. Your business details are saved, so every application after the first is filled in for you; your applications and their status live in one place; and the vendor desk shows upcoming Calgary market days that fit the dates you are free, by weekends, days of the week or a date range, farmers’ or makers’ markets, indoors or out. Free for vendors. Your contact details only go to the markets you apply to.',
      links: [['/markets', 'Calgary markets'], ['/for-markets', 'Run a market?'], ['/network', 'The CalgaryWatch Network']],
    },
    '/privacy': {
      heading: 'Calgary Watch privacy policy',
      copy: 'Read what Calgary Watch collects, why each piece of information is needed, how long it is retained, and how to make a privacy request. Public incident reports do not expose a reporter email address.',
      links: [['/map', 'Return to the Calgary crime map'], ['/about', 'Learn how Calgary Watch works']],
    },
  };
  const summary = summaries[pathname];
  if (!summary) return '';
  const links = summary.links.map(([href, label]) => staticLink(href, label)).join(' · ');
  return `<main data-prerendered-route="${escapeAttr(pathname)}"><article><h1>${escapeText(summary.heading)}</h1><p>${escapeText(summary.copy)}</p><p>${links}</p>${routeSections(pathname, now)}</article></main>`;
}

/** /check-your-community/:slug, mirroring the community's page: rank, facts, the ranking around it, compare, sources. */
export function communityStaticBody(pathname: string): string {
  const rankings = snapshotRankings();
  const r = rankings.find((x) => communityPath(x.slug) === pathname);
  if (!r) return '';
  const facts = communityFacts(r).map(([label, value]) => fact(label, escapeText(value))).join('');
  const around = ladder(rankings, r.key, 3).map((x) => `<li>#${x.rank} ${x.key === r.key ? `<strong>${escapeText(x.name)}</strong>` : staticLink(communityPath(x.slug), x.name)}: ${x.total.toLocaleString('en-CA')} reports</li>`).join('');
  const compare = compareSuggestions(rankings, r).map((x) => staticLink(`${communityPath(r.slug)}?vs=${x.slug}`, `${r.name} vs ${x.name}`)).join(' · ');
  const hood = discoveryRepository.list().find((e) => e.kind === 'neighbourhood' && toSlug(e.title) === r.slug);
  const updated = SNAPSHOT_UPDATED ? ` Counts as of ${newsDay.format(new Date(SNAPSHOT_UPDATED))}; the live page refreshes them from the City daily.` : '';
  return `<main data-prerendered-route="${escapeAttr(pathname)}"><article>
    <header><p>Check your community · Calgary · ${r.year}</p><h1>${escapeText(r.name)}</h1>
    <p>${escapeText(r.name)} is #${r.rank} of ${r.count} Calgary communities for reports to the City so far in ${r.year}: ${r.total.toLocaleString('en-CA')} 311 requests, from potholes and graffiti to noise and safety concerns.</p></header>
    <dl>${facts}</dl>
    <section><h2>Around ${escapeText(r.name)} in the ranking</h2><ol>${around}</ol></section>
    <section><h2>Compare ${escapeText(r.name)}</h2><p>${compare}</p></section>
    <section><h2>Looking for crime statistics?</h2><p>${escapeText(CRIME_DATA_NOTE)}</p><p>Call 911 for an emergency or a crime in progress. For Calgary police matters that are not in progress, call 403-266-1234.</p></section>
    <p>${[hood ? staticLink(entityPath(hood), `${r.name} neighbourhood guide`) : '', staticLink(`/map?area=${r.slug}`, `${r.name} on the live map`), staticLink(CHECK_PATH, 'Every Calgary community')].filter(Boolean).join(' · ')}</p>
    <p>Source: City of Calgary Open Data, 311 service requests by community; population from the City’s 2019 civic census. These are requests residents made, not police crime statistics. CalgaryWatch isn’t affiliated with the City of Calgary or Calgary Police.${escapeText(updated)}</p>
  </article></main>`;
}

/** /spotlight/:slug, mirroring SpotlightPage: headline, dek, how to go, official links and sources. */
function spotlightStaticBody(pathname: string): string {
  const s = spotlightBySlug(pathname.split('/')[2]);
  if (!s) return '';
  const links = s.links.map(l => `<li>${staticLink(l.url, l.label)}${l.note ? ` (${escapeText(l.note)})` : ''}</li>`).join('');
  const sources = s.sources.map(src => `<li>${staticLink(src.url, `${src.publisher}: ${src.label}`)}</li>`).join('');
  return `<main data-prerendered-route="${escapeAttr(pathname)}"><article><h1>${escapeText(s.title)}</h1><p>${escapeText(s.dek)}</p><p>${escapeText(s.disclosure)}</p>
    <section><h2>How to go</h2><p>${escapeText(`${s.venue.name}, ${s.venue.address}. ${s.venue.hours}.${s.links[0]?.note ? ` ${s.links[0].note}.` : ''}`)}</p></section>
    <section><h2>What’s next</h2><p>${escapeText(s.future)}</p></section>
    <section><h2>Official links</h2><ul>${links}</ul></section><section><h2>Sources</h2><ul>${sources}</ul></section>
    <p>${staticLink('/events', 'Events in Calgary this week')} · ${staticLink('/date-night', 'Date night ideas')}</p></article></main>`;
}

/** /advice/:slug, mirroring ColumnPage: byline, the author's text, the try-tonight test, bio and official links. */
function columnStaticBody(pathname: string): string {
  const c = columnBySlug(pathname.split('/')[2]);
  if (!c) return '';
  const body = c.body.map(b => b.kind === 'h' ? `<h2>${escapeText(b.text)}</h2>` : b.kind === 'photo' ? `<figure><img src="${escapeAttr(b.src)}" alt="${escapeAttr(b.alt)}" loading="lazy"><figcaption>${escapeText(`${b.caption} ${b.credit}`)}</figcaption></figure>` : `<p>${escapeText(b.text)}</p>`).join('');
  const sources = c.sources.map(s => `<li>${staticLink(s.url, `${s.publisher}: ${s.label}`)}</li>`).join('');
  return `<main data-prerendered-route="${escapeAttr(pathname)}"><article><p>Ask a pro · Home safety</p><h1>${escapeText(c.title)}</h1><p>${escapeText(c.dek)}</p>
    <p>By ${escapeText(`${c.author.name}, ${c.author.role}, `)}${staticLink(c.author.url, c.author.business)}</p>${body}
    <p><strong>Try this tonight:</strong> ${escapeText(c.tryThis)}</p><p>${escapeText(c.bio)} ${staticLink(c.author.url, c.author.url.replace(/^https?:\/\//, ''))}</p>
    <section><h2>Official pages mentioned</h2><ul>${sources}</ul></section>
    <p>${staticLink(`/local/${c.profileId.replace(/^biz-/, '')}`, `${c.author.business} on CalgaryWatch`)}${c.safetyTopic ? ` · ${staticLink(`/safety/${c.safetyTopic}`, 'Calgary break-ins: what to do')}` : ''}</p></article></main>`;
}

/** /feature/:slug, mirroring FeaturePage: lineup, New Year's Eve, offers, visit, disclosure and sources. */
function featureStaticBody(pathname: string): string {
  const f = featureBySlug(pathname.split('/')[2]);
  if (!f) return '';
  const sources = f.sources.map(s => `<li>${staticLink(s.url, `${s.publisher}: ${s.label}`)}</li>`).join('');
  const tail = `<section><h2>Find it</h2><p>${escapeText(`${f.visit.address}, ${f.visit.area}. ${f.visit.hours} Phone ${f.visit.phone}.`)}</p></section>
    <p>${escapeText(f.disclosure)}</p><section><h2>Sources</h2><ul>${sources}</ul></section>
    <p>${staticLink('/events', 'Events in Calgary this week')} · ${staticLink('/date-night', 'Date night ideas')}</p></article></main>`;
  const head = `<main data-prerendered-route="${escapeAttr(pathname)}"><article><p>${escapeText(f.label)}</p><h1>${escapeText(f.title)}</h1><p>${escapeText(f.dek)}</p>`;
  if (f.pub) {
    const p = f.pub;
    const deals = p.deals.map(d => `<li>${escapeText(`${d.day}: ${d.deal}`)}</li>`).join('');
    const menu = p.menu.map(m => `<li>${escapeText(`${m.title}: ${m.detail}`)}</li>`).join('');
    return `${head}
    <section><h2>Daily deals</h2><ol>${deals}</ol></section>
    <section><h2>${escapeText(`${p.night.title} ${p.night.titleAccent}`)}</h2><p>${escapeText(p.night.detail)}</p></section>
    <section><h2>New on the menu</h2><ul>${menu}</ul><p>${escapeText(p.menuNote)} ${staticLink(p.order.url, p.order.label)}</p></section>
    ${tail}`;
  }
  const shows = f.shows.map(s => `<li><h3>${escapeText(`${s.act}, ${s.when}`)}</h3><p>${escapeText(s.line)}</p><p>${escapeText([s.time, s.price].filter(Boolean).join(' · '))} · ${staticLink(s.url, 'Tickets')}</p></li>`).join('');
  const nye = f.nye ? `<section><h2>${escapeText(f.nye.title)}</h2><p>${escapeText(f.nye.headlinerLine)}</p><ul>${f.nye.options.map(o => `<li>${escapeText(`${o.name}, ${o.time}, ${o.price}: ${o.detail}`)} ${staticLink(o.url, 'Tickets')}</li>`).join('')}</ul></section>` : '';
  const offers = f.offers.map(o => `<li>${escapeText(`${o.title} (${o.price}): ${o.detail}`)} ${staticLink(o.url, o.cta)}</li>`).join('');
  return `${head}
    <section><h2>December lineup</h2><ol>${shows}</ol></section>
    ${nye}
    <section><h2>Gift ideas</h2><ul>${offers}</ul></section>
    ${tail}`;
}

/** /picks and /picks/:service, mirroring PicksPage and PickDeskPage: who to call, what to ask, when to book. */
export function picksStaticBody(pathname: string): string {
  const entities = discoveryRepository.list();
  const id = pathname.split('/')[2];
  if (!id) {
    const groups = (Object.keys(SERVICE_GROUPS) as ServiceGroup[]).map(g => {
      const items = allShelves(entities).filter(x => x.service.group === g).map(x => `<li>${staticLink(pickDeskPath(x.service.id), `${x.service.label} in Calgary`)}${x.contenders.length ? ` (${x.contenders.length} local ${x.contenders.length === 1 ? 'company' : 'companies'})` : ''}</li>`).join('');
      return `<section><h2>${escapeText(SERVICE_GROUPS[g].label)}</h2><ul>${items}</ul></section>`;
    }).join('');
    return `<main data-prerendered-route="/picks"><article><p>CalgaryWatch Picks</p><h1>Who do you call? We checked.</h1><p>For every everyday service in Calgary, a short list of local companies, and one CalgaryWatch Pick that passed seven checks we do ourselves. Neighbours who hire through us keep it honest. It can’t be bought.</p>${groups}<p>${staticLink(BEST_PATH, 'Best of Calgary lists')} · ${staticLink('/local', 'Browse Local')}</p></article></main>`;
  }
  const shelf = shelfFor(id, entities);
  if (!shelf) return '';
  const s = shelf.service;
  const rows = shelf.contenders.map(c => `<li><h3>${escapeText(c.name)}</h3>${c.area ? `<p>${escapeText(c.area)}</p>` : ''}${c.fact ? `<p>${escapeText(c.fact.text)} (${staticLink(c.fact.source, c.fact.label)})</p>` : ''}<p>${c.phone ? `Phone: ${escapeText(c.phone)}` : ''}${c.phone && c.website ? ' · ' : ''}${c.website ? staticLink(c.website, `${c.name} website`) : ''}</p></li>`).join('');
  const faq = deskFaq(shelf).map(x => `<h3>${escapeText(x.q)}</h3><p>${escapeText(x.a)}</p>`).join('');
  const h1 = deskIndexable(shelf) ? `Best ${seoNounInline(s)} in Calgary.` : `${s.label} in Calgary.`;
  return `<main data-prerendered-route="${escapeAttr(pathname)}"><article><p>${staticLink('/picks', 'Who to call')} / ${escapeText(s.label)}</p><h1>${escapeText(h1)}</h1><p>${shelf.contenders.length ? `${shelf.contenders.length} local ${shelf.contenders.length === 1 ? 'company' : 'companies'}, each checked against its own site. One tap to call. Nobody pays to be here.` : 'The list is being built.'}</p><h2>Who to call</h2><ol>${rows}</ol><h2>Ask these three</h2><ol>${askFor(s).map(q => `<li>${escapeText(q)}</li>`).join('')}</ol><h2>When Calgary books it</h2><p>${escapeText(s.tip)}</p><h2>Questions Calgarians ask</h2>${faq}<p>${staticLink('/picks', 'Every service')}${s.best ? ` · ${staticLink(`${BEST_PATH}/${s.best}`, 'Sources for this list')}` : ''}</p></article></main>`;
}

/** /best and /best/:slug, mirroring BestOfPage: the ordered list with its sources. */
function bestStaticBody(pathname: string): string {
  const c = bestCategory(pathname.split('/')[2]);
  if (!c) {
    if (pathname !== BEST_PATH) return '';
    const lists = BEST_CATEGORIES.map(x => `<li>${staticLink(bestPath(x), x.kind === 'food' ? `Best ${x.noun} in Calgary` : `${x.label} in Calgary`)}</li>`).join('');
    return `<main data-prerendered-route="${escapeAttr(pathname)}"><article><h1>The best of Calgary. Cited, never bought.</h1><p>Where to get pho and pizza, and who to call for windows and junk. Every place is here because someone independent named it or because it publishes what it does. Every fact links to its source.</p><ul>${lists}</ul><p>${staticLink('/local', 'Browse Local')} · ${staticLink('/partners', 'How we work with businesses')}</p></article></main>`;
  }
  const rows = rankPlaces(c.places).map(p => {
    const named = p.namedBy.map(id => sourceOf(id)).filter(Boolean).map(s => staticLink(s!.url, `${s!.publisher} ${s!.published.slice(0, 4)}`)).join(', ');
    const facts = p.facts.map(f => `<li>${escapeText(f.text)} (${f.self ? staticLink(f.source, 'their site') : staticLink(sourceOf(f.source)?.url ?? '', sourceOf(f.source)?.publisher ?? '')})</li>`).join('');
    const where = [p.address, p.area].filter(Boolean).join(' · ');
    return `<li><h2>${escapeText(p.name)}</h2>${where ? `<p>${escapeText(where)}</p>` : ''}${publishersOf(p).length ? `<p>Named by ${named}</p>` : ''}${facts ? `<ul>${facts}</ul>` : ''}${p.website ? `<p>${staticLink(p.website, `${p.name} website`)}</p>` : ''}</li>`;
  }).join('');
  const sources = sourcesFor(c).map(s => `<li>${staticLink(s.url, `${s.publisher}: ${s.title}`)}</li>`).join('');
  const title = c.kind === 'food' ? `Best ${c.noun} in Calgary.` : `${c.label} in Calgary, compared.`;
  return `<main data-prerendered-route="${escapeAttr(pathname)}"><article><p>Best of Calgary · Updated ${escapeText(c.updated)}</p><h1>${escapeText(title)}</h1><p>${escapeText(c.lead)}</p><ol>${rows}</ol><h2>${c.kind === 'food' ? 'Before you go' : 'Before you book'}</h2><ul>${c.tips.map(t => `<li>${escapeText(t)}</li>`).join('')}</ul>${sources ? `<h2>Sources</h2><ul>${sources}</ul>` : ''}<p>${staticLink(BEST_PATH, 'All Best of Calgary lists')} · ${staticLink('/local', 'Browse Local')}</p></article></main>`;
}

const NEWS = crimeNews as CrimeNewsFile;
const newsDay = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', month: 'short', day: 'numeric', year: 'numeric' });

/** /safety and /safety/:slug, mirroring SafetyPage: headlines that link out, what to do, who to call. */
export function safetyStaticBody(pathname: string, news: CrimeNewsFile = NEWS): string {
  const t = safetyTopic(pathname.split('/')[2]);
  if (!t && pathname !== SAFETY_PATH) return '';
  const items = headlinesFor(news.items, t?.slug, t ? 40 : 30);
  const list = items.length
    ? `<ol>${items.map(h => `<li>${staticLink(h.url, h.title)} · ${escapeText(h.source)} · <time datetime="${escapeAttr(h.publishedAt)}">${escapeText(newsDay.format(new Date(h.publishedAt)))}</time>${h.community ? ` · ${escapeText(h.community)}` : ''}</li>`).join('')}</ol>`
    : '<p>Headlines from Calgary newsrooms and Calgary Police appear here as they’re published.</p>';
  const faqs = [...(t?.faqs ?? []), ...SAFETY_FAQS].map(f => `<h3>${escapeText(f.question)}</h3><p>${escapeText(f.answer)}</p>`).join('');
  const sources = `<h2>Where headlines come from</h2><ul>${NEWS_FEEDS.map(f => `<li>${staticLink(f.site, f.name)}</li>`).join('')}</ul><p>CalgaryWatch is an independent community-awareness site, not a police service. Charges are allegations until proven in court.</p>`;
  const call = `<p>${staticLink('tel:911', 'Call 911')} for danger or a crime happening now. Calgary Police non-emergency: ${staticLink(`tel:${SAFETY_CONTACTS.nonEmergency.tel}`, SAFETY_CONTACTS.nonEmergency.label)}. Crime Stoppers: ${staticLink(`tel:${SAFETY_CONTACTS.crimeStoppers.tel}`, SAFETY_CONTACTS.crimeStoppers.label)}.</p>`;
  const topics = `<ul>${SAFETY_TOPICS.filter(x => x !== t).map(x => `<li>${staticLink(safetyPath(x), `${x.label} in Calgary`)}</li>`).join('')}</ul>`;
  if (!t) {
    return `<main data-prerendered-route="${escapeAttr(pathname)}"><article><h1>Calgary crime and safety news.</h1><p>Recent headlines from Calgary newsrooms and Calgary Police, sorted by what happened, with who to call and what neighbours can do.</p>${call}<h2>By topic</h2>${topics}<h2>Latest headlines</h2>${list}<h2>Questions people ask</h2>${faqs}${sources}</article></main>`;
  }
  const places = communitiesFor(headlinesFor(news.items, t.slug, 200));
  const near = places.length ? `<p>Communities named in these headlines: ${places.map(p => staticLink(`/search?q=${encodeURIComponent(p.community)}`, p.community)).join(', ')}.</p>` : '';
  return `<main data-prerendered-route="${escapeAttr(pathname)}"><article><p>Calgary safety · ${escapeText(t.label)}</p><h1>${escapeText(t.label)} in Calgary.</h1><p>${escapeText(t.lead)}</p>${call}<h2>Recent headlines</h2>${list}<h2>What to do</h2><ol>${t.steps.map(s => `<li>${escapeText(s)}</li>`).join('')}</ol>${t.online ? `<p>Online with Calgary Police, when there’s no suspect: ${escapeText(t.online.toLowerCase())}. ${staticLink(SAFETY_CONTACTS.reportOnline.url, 'Report online')}</p>` : ''}<h2>Near you</h2>${near}<p>${staticLink('/map', 'Recent reports on the map')} · ${staticLink('/check-your-community', 'Know your community')}</p><h2>Questions people ask</h2>${faqs}${sources}<h2>Other safety topics</h2>${topics}<p>${staticLink(SAFETY_PATH, 'All Calgary safety news')}</p></article></main>`;
}

const fullDate = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', dateStyle: 'full' });
const fullDateTime = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', dateStyle: 'full', timeStyle: 'short' });
const clockTime = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', hour: 'numeric', minute: '2-digit' });
const sameCalgaryDay = (a: string, b: string) => fullDate.format(new Date(a)) === fullDate.format(new Date(b));
const dated = (start: string, end: string) => `${fullDateTime.format(new Date(start))} to ${sameCalgaryDay(start, end) ? clockTime.format(new Date(end)) : fullDateTime.format(new Date(end))} (Calgary time)`;
const fact = (label: string, value: string) => `<dt>${escapeText(label)}</dt><dd>${value}</dd>`;

/** The facts a listing page shows, then the pages it links on to (src/lib/listingSeo.ts). */
function entityBodyHtml(entity: DiscoveryEntity, pathname: string, now = new Date()): string {
  const all = discoveryRepository.list();
  const occurrences = discoveryRepository.occurrences();
  const crumbs = `<nav aria-label="Breadcrumb"><ol>${listingBreadcrumbs(entity).map((c, i, list) => `<li>${i === list.length - 1 ? escapeText(c.name) : staticLink(c.path, c.name)}</li>`).join('')}</ol></nav>`;
  const facts: string[] = [];
  if (entity.kind === 'event') {
    const days = entity.schedulePrecision === 'date' ? [entity.start, lastEventDate(entity.end)].map(d => fullDate.format(calendarDateForDisplay(d))) : [];
    const when = days.length ? (days[0] === days[1] ? days[0] : `${days[0]} to ${days[1]}`) + ' (check official showtimes)' : dated(entity.start, entity.end);
    facts.push(fact('When', escapeText(when) + (entity.cancelled ? ' — Cancelled' : '')));
    const price = entity.cancelled ? '' : entity.ticketSaleStatus === 'not-on-sale' ? 'Tickets not yet on sale' : entity.pricing === 'free' ? 'Free' : entity.priceRange ? `$${entity.priceRange[0]}${entity.priceRange[1] !== entity.priceRange[0] ? `–$${entity.priceRange[1]}` : ''}` : entity.pricing === 'paid' ? 'Ticketed, see organizer' : '';
    if (price) facts.push(fact('Price', escapeText(price)));
    const org = organizerProfile(entity, all);
    if (entity.organizer && !/^organizer not listed/i.test(entity.organizer)) facts.push(fact('Organizer', org ? staticLink(entityPath(org), entity.organizer) : escapeText(entity.organizer)));
    if (entity.tickets && entity.ticketSaleStatus !== 'not-on-sale' && !entity.cancelled) facts.push(fact('Tickets', staticLink(entity.tickets, 'Tickets from the organizer')));
  }
  if ('address' in entity && entity.address) facts.push(fact('Where', escapeText([('venue' in entity && entity.venue) || '', entity.address, entity.neighbourhood ?? ''].filter((v, i, list) => v && list.indexOf(v) === i).join(' · '))));
  if (entity.kind === 'business') {
    if (entity.phone) facts.push(fact('Phone', escapeText(entity.phone)));
    if (entity.website) facts.push(fact('Website', staticLink(entity.website, entity.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))));
  }
  const upcoming = entity.kind === 'market' ? occurrences.filter(o => o.marketId === entity.id && Date.parse(o.end) > now.getTime()).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)) : [];
  const dates = entity.kind === 'market' ? `<section><h2>Upcoming dates</h2>${upcoming.length ? `<ul>${upcoming.slice(0, 12).map(o => `<li>${escapeText(dated(o.start, o.end))}${o.cancelled ? ' — Cancelled' : ''}</li>`).join('')}</ul>${upcoming.length > 12 ? `<p>And ${upcoming.length - 12} more listed dates.</p>` : ''}` : '<p>No upcoming dates are listed yet. Check the market’s own site below.</p>'}</section>` : '';
  const sections = entity.kind === 'guide' ? (entity.sections ?? []).map(s=>`<section><h2>${escapeText(s.title)}</h2><p>${escapeText(s.body)}</p></section>`).join('') : '';
  const stops = entity.kind === 'guide' && entity.stops?.length ? `<p>${escapeText(entity.introduction)}</p><ol>${entity.stops.map(s => `<li><h2>${escapeText(s.name)}</h2><p>${escapeText(s.area)}</p><p>${escapeText(s.note)}</p></li>`).join('')}</ol>` : '';
  const related = relatedGroups(entity, all, occurrences, now)
    .map(g => `<section><h2>${escapeText(g.heading)}</h2><ul>${g.links.map(l => `<li>${staticLink(l.path, l.title)}${l.note ? ` — ${escapeText(l.note)}` : ''}</li>`).join('')}</ul></section>`).join('');
  const sources = entity.sources.map(s => staticLink(s.url, s.name)).join(' · ');
  const description = entity.description && entity.description.trim() !== entity.summary.trim() ? `<p>${escapeText(entity.description)}</p>` : '';
  return `<main data-prerendered-route="${escapeAttr(pathname)}">${crumbs}<article><h1>${escapeText(entity.title)}</h1>${entity.ownerVerifiedAt ? '<p>Verified: confirmed by the organization</p>' : ''}<p>${escapeText(entity.summary)}</p>${description}${facts.length ? `<dl>${facts.join('')}</dl>` : ''}${dates}${sections}${stops}<p>Last checked: ${escapeText(entity.verifiedAt || entity.updatedAt)}</p><p>Source: ${sources}</p></article>${related}</main>`;
}

/** Place route content inside the React mount point for the first response. */
export function upsertStaticRouteBody(html: string, pathname: string): string {
  const entity = discoveryRepository.list().find(e => entityPath(e) === pathname);
  const claimMatch = pathname.match(/^\/claim\/([^/]+)$/);
  const claimId = claimMatch ? decodeURIComponent(claimMatch[1]) : undefined;
  const claimEntity = claimId
    ? discoveryRepository.list().find(e => e.id === claimId && ['event', 'market', 'business'].includes(e.kind))
    : undefined;
  const section = DISCOVERY_SECTIONS.find(s => pathname === s.path);
  const claimBody = claimEntity ? `<main data-prerendered-route="${escapeAttr(pathname)}"><article><h1>Run ${escapeText(claimEntity.title)}? Claim it.</h1><p>Claiming is free. We’ll verify that you represent the organization before giving you a direct way to request updates to its dates, photos and links. Once verified, the listing is marked as verified, and verified listings get more weight when we surface relevant listings and recommendations across CalgaryWatch.</p><p>${staticLink(entityPath(claimEntity), `View ${claimEntity.title}`)}</p></article></main>` : '';
  const body = claimBody || (entity ? entityBodyHtml(entity, pathname) : section && !buildStaticRouteBody(pathname) ? `<main><h1>${escapeText(section.label)} in Calgary</h1><ul>${discoveryRepository.list().filter(e=>e.kind===section.kind).map(e=>`<li>${staticLink(entityPath(e),e.title)}</li>`).join('')}</ul></main>` : buildStaticRouteBody(pathname));
  if (!body) return html;
  return html.replace(/<div id=["']root["']>[\s\S]*?<\/div>/i, `<div id="root">${body}</div>`);
}

/**
 * Replace the per-page JSON-LD block, or append one.
 *
 * Tagged with data-ld="page-schema" so it matches the id SeoManager uses at
 * runtime — the client then updates this same element rather than adding a
 * second, conflicting one on the first client-side navigation.
 */
export function upsertJsonLd(html: string, data: object): string {
  const tag = `<script type="application/ld+json" data-ld="page-schema">${escapeJsonLd(JSON.stringify(data))}</script>`;
  const existing = /<script[^>]*data-ld=["']page-schema["'][^>]*>[\s\S]*?<\/script>/i;

  if (existing.test(html)) return html.replace(existing, tag);
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

/**
 * Produce the static HTML for one route from the built index.html shell.
 *
 * Everything here mirrors what SeoManager sets at runtime, sourced from the
 * same src/lib/seo.ts config, so a crawler that never runs JavaScript sees
 * exactly what a browser would end up with.
 */
export function renderRouteHtml(shell: string, pathname: string, origin: string): string {
  const config = getSeoConfig(pathname);
  const pageUrl = pageUrlFor(pathname, origin);

  let html = shell;
  if (pathname !== '/') html = html.replace(/<link[^>]*rel="preload"[^>]*as="image"[^>]*>/g, '');
  html = upsertTitle(html, config.title);
  html = upsertMeta(html, 'name', 'description', config.description);
  html = upsertMeta(html, 'name', 'robots', robotsFor(config));

  html = upsertMeta(html, 'property', 'og:title', config.title);
  html = upsertMeta(html, 'property', 'og:description', config.description);
  html = upsertMeta(html, 'property', 'og:url', pageUrl);
  if (config.image) {
    html = upsertMeta(html, 'property', 'og:image', config.image);
    html = upsertMeta(html, 'name', 'twitter:image', config.image);
    if (config.imageWidth && config.imageHeight) {
      html = upsertMeta(html, 'property', 'og:image:width', String(config.imageWidth));
      html = upsertMeta(html, 'property', 'og:image:height', String(config.imageHeight));
    } else {
      // A listing's own photo has its own size; a wrong size makes Facebook crop it badly.
      html = html.replace(/\s*<meta[^>]*property=["']og:image:(?:width|height)["'][^>]*>/gi, '');
    }
    if (config.imageAlt) {
      html = upsertMeta(html, 'property', 'og:image:alt', config.imageAlt);
      html = upsertMeta(html, 'name', 'twitter:image:alt', config.imageAlt);
    }
    html = upsertMeta(html, 'property', 'og:image:type', config.image.endsWith('.jpg') ? 'image/jpeg' : config.image.endsWith('.png') ? 'image/png' : 'image/webp');
  }

  html = upsertMeta(html, 'name', 'twitter:title', config.title);
  html = upsertMeta(html, 'name', 'twitter:description', config.description);

  html = upsertCanonical(html, pageUrl);
  html = upsertAlternate(html, 'en-CA', pageUrl);
  html = upsertAlternate(html, 'x-default', pageUrl);
  html = upsertJsonLd(html, buildPageJsonLd(pathname, origin));
  html = upsertStaticRouteBody(html, pathname);

  return html;
}

/**
 * dist/404.html. Firebase Hosting serves it with a real 404 status for any URL that has no
 * prerendered file, so a mistyped link or an expired listing is not a soft 404 that copies
 * the homepage. The app still boots on it and renders NotFoundPage.
 */
export function renderNotFoundHtml(shell: string): string {
  let html = shell.replace(/<link[^>]*rel="preload"[^>]*as="image"[^>]*>/g, '');
  html = upsertTitle(html, 'Page not found | CalgaryWatch');
  html = upsertMeta(html, 'name', 'description', 'This page could not be found on CalgaryWatch.');
  html = upsertMeta(html, 'name', 'robots', ROBOTS_NOINDEX);
  for (const [attr, key] of [['property', 'og:title'], ['name', 'twitter:title']] as const) html = upsertMeta(html, attr, key, 'Page not found | CalgaryWatch');
  for (const [attr, key] of [['property', 'og:description'], ['name', 'twitter:description']] as const) html = upsertMeta(html, attr, key, 'This page could not be found on CalgaryWatch.');
  html = html
    .replace(/\s*<meta[^>]*property=["']og:url["'][^>]*>/gi, '')
    .replace(/\s*<link[^>]*rel=["']canonical["'][^>]*>/gi, '')
    .replace(/\s*<link[^>]*rel=["']alternate["'][^>]*hreflang=[^>]*>/gi, '')
    .replace(/\s*<script[^>]*data-ld=["']page-schema["'][^>]*>[\s\S]*?<\/script>/i, '');
  const links = [['/', 'Home'], ['/community', 'Community Watch'], ['/map', 'Live safety map'], ['/events', 'Events']]
    .map(([href, label]) => staticLink(href, label)).join(' · ');
  const body = `<main><h1>Page not found.</h1><p>The link may be old or mistyped. Here’s where most people head next.</p><p>${links}</p></main>`;
  return html.replace(/<div id=["']root["']>[\s\S]*?<\/div>/i, `<div id="root">${body}</div>`);
}

const RETIRED_STYLE = `body{margin:0;background:#faf8f3;color:#06162f;font:16px/1.55 Inter,system-ui,-apple-system,'Segoe UI',sans-serif}main{max-width:40rem;margin:0 auto;padding:3.5rem 1.25rem 4rem}.mark{display:inline-flex;align-items:center;gap:.5rem;font-weight:800;letter-spacing:-.01em;color:#06162f;text-decoration:none}.mark img{width:28px;height:28px}.tag{display:table;margin:2.5rem 0 .75rem;padding:.2rem .6rem;border-radius:999px;background:#06162f;color:#faf8f3;font-size:.75rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase}h1{font-size:clamp(1.75rem,6vw,2.5rem);line-height:1.1;letter-spacing:-.02em;margin:0 0 .75rem}p{margin:0 0 1rem}.facts{color:#3c4a60}.next{display:grid;gap:.6rem;margin-top:2rem}.next a{display:block;padding:.9rem 1rem;border-radius:14px;background:#fff;border:1px solid #e6e1d6;color:#06162f;font-weight:600;text-decoration:none}.next a:hover{border-color:#06162f}@media (prefers-color-scheme:dark){body{background:#06162f;color:#faf8f3}.mark{color:#faf8f3}.tag{background:#faf8f3;color:#06162f}.facts{color:#b9c3d3}.next a{background:#0c2142;border-color:#1d3459;color:#faf8f3}}`;

function retiredDoc(title: string, description: string, robots: string, head: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en-CA">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeText(title)}</title>
<meta name="description" content="${escapeAttr(description)}" />
${robots ? `<meta name="robots" content="${escapeAttr(robots)}" />` : ''}
<link rel="icon" href="/favicon.ico" sizes="48x48" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
<meta name="theme-color" content="#faf8f3" />
${head}<style>${RETIRED_STYLE}</style>
</head>
<body>
<main>
<a class="mark" href="/"><img src="/favicon-96.png" alt="" width="28" height="28" />CalgaryWatch</a>
${body}
</main>
</body>
</html>
`;
}

/**
 * A listing that moved to a new address (republished under a new ID). An instant meta
 * refresh is read by Google as a permanent redirect; the canonical points the same way,
 * and the script covers browsers that block refreshes.
 */
export function renderMovedHtml(target: string, title: string, origin: string): string {
  const href = `${origin}${target}`;
  return retiredDoc(`${title} | CalgaryWatch`, `${title} has moved to a new page on CalgaryWatch.`, '',
    `<link rel="canonical" href="${escapeAttr(href)}" />\n<meta http-equiv="refresh" content="0; url=${escapeAttr(target)}" />\n<script>location.replace(${JSON.stringify(target)}+location.search+location.hash)</script>\n`,
    `<p class="tag">Moved</p><h1>${escapeText(title)}</h1><p>This listing has a new page.</p><div class="next">${staticLink(target, `Open ${title}`)}</div>`);
}

const retiredDate = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/** A listing that ended or is no longer published: say so, and point to what's on now. Never indexed. */
export function renderRetiredHtml(entry: { kind: 'event' | 'market'; title: string; start?: string; end?: string; venue?: string; address?: string; organizer?: string; organizerPath?: string }, now = new Date()): string {
  const isEvent = entry.kind === 'event';
  const ended = isEvent && Date.parse(entry.end ?? entry.start ?? '') <= now.getTime();
  const when = isEvent && entry.start && Number.isFinite(Date.parse(entry.start)) ? retiredDate.format(new Date(entry.start)) : '';
  const where = [entry.venue, entry.address && entry.address !== entry.venue ? entry.address : ''].filter(Boolean).join(', ');
  const status = ended ? 'This event has ended' : isEvent ? 'No longer listed' : 'Not currently listed';
  const lead = ended
    ? 'This event is over. Here is what is on in Calgary now.'
    : isEvent
      ? 'We could not re-confirm this event with its organizer, so it is no longer listed. Check with the organizer before you go.'
      : 'We could not re-confirm this market’s dates recently, so it is not listed right now. Check with the organizer before you go.';
  const facts = [when, where, entry.organizer ? `Hosted by ${entry.organizer}` : ''].filter(Boolean).map(escapeText).join(' · ');
  const links = [
    entry.organizerPath ? staticLink(entry.organizerPath, `More from ${entry.organizer ?? 'this organizer'}`) : '',
    isEvent ? staticLink('/events', 'What’s on in Calgary') : staticLink('/markets', 'Markets on in Calgary'),
    isEvent ? staticLink('/events/this-weekend', 'Things to do this weekend') : staticLink('/markets/this-weekend', 'Markets this weekend'),
  ].filter(Boolean).join('');
  return retiredDoc(`${entry.title} (${status.toLowerCase()}) | CalgaryWatch`, `${status}: ${entry.title}. ${lead}`, 'noindex, follow', '',
    `<p class="tag">${escapeText(status)}</p><h1>${escapeText(entry.title)}</h1>${facts ? `<p class="facts">${facts}</p>` : ''}<p>${escapeText(lead)}</p><div class="next">${links}</div>`);
}
