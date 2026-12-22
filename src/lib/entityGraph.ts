/**
 * The entities CalgaryWatch pages are about, with stable ids.
 *
 * Search engines and AI answer engines build a knowledge graph out of JSON-LD.
 * Giving the site, its publisher and the things its pages discuss the same
 * @id everywhere (index.html's site graph, every page's WebPage block) lets
 * them join the pieces into one entity instead of many loose strings, and the
 * sameAs links tie each one to the public record (Wikidata, Wikipedia, the
 * official site) so "CalgaryWatch", "Calgary" and "Calgary Police Service"
 * resolve to the right things.
 *
 * Only facts that are true and visible on the site go here. No ratings, no
 * invented dates, nothing a page doesn't show.
 */

export const SITE_ORIGIN = 'https://calgarywatch.ca';
export const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`;
export const WEBSITE_ID = `${SITE_ORIGIN}/#website`;

export const ORGANIZATION_REF = { '@id': ORGANIZATION_ID } as const;
export const WEBSITE_REF = { '@type': 'WebSite', '@id': WEBSITE_ID, name: 'CalgaryWatch', url: `${SITE_ORIGIN}/` } as const;

/** The city every page covers. Wikidata Q36312 is the City of Calgary, Alberta. */
export const CALGARY = {
  '@type': 'City',
  '@id': 'https://www.wikidata.org/wiki/Q36312',
  name: 'Calgary',
  sameAs: ['https://www.wikidata.org/wiki/Q36312', 'https://en.wikipedia.org/wiki/Calgary'],
  containedInPlace: { '@type': 'AdministrativeArea', name: 'Alberta', addressCountry: 'CA' },
} as const;

export const CALGARY_POLICE = {
  '@type': 'GovernmentOrganization',
  name: 'Calgary Police Service',
  url: 'https://www.calgary.ca/cps.html',
  sameAs: ['https://en.wikipedia.org/wiki/Calgary_Police_Service'],
} as const;

export const CITY_OF_CALGARY = {
  '@type': 'GovernmentOrganization',
  name: 'The City of Calgary',
  url: 'https://www.calgary.ca/',
} as const;

/** The 311 dataset behind /check-your-community and the map's City layer. */
export const CALGARY_311_DATASET = {
  '@type': 'Dataset',
  name: '311 Service Requests',
  url: 'https://data.calgary.ca/Services-and-Amenities/311-Service-Requests/arf6-qysm',
  creator: CITY_OF_CALGARY,
  spatialCoverage: { '@id': CALGARY['@id'] },
} as const;

/** Concepts with a public reference page, so "neighbourhood watch" isn't just a string. */
const CONCEPT_REFS: Record<string, string> = {
  'crime map': 'https://en.wikipedia.org/wiki/Crime_mapping',
  'neighbourhood watch': 'https://en.wikipedia.org/wiki/Neighborhood_watch',
  'community watch': 'https://en.wikipedia.org/wiki/Neighborhood_watch',
  'crime watch': 'https://en.wikipedia.org/wiki/Neighborhood_watch',
  '311': 'https://en.wikipedia.org/wiki/3-1-1',
  'calgary police service': 'https://en.wikipedia.org/wiki/Calgary_Police_Service',
};

/** Turn a page's `about` label into a Thing, linked to its reference page when one fits. */
export function topic(name: string): object {
  if (/^calgary police service$/i.test(name)) return CALGARY_POLICE;
  const key = Object.keys(CONCEPT_REFS).find(k => name.toLowerCase().includes(k));
  return { '@type': 'Thing', name, ...(key ? { sameAs: CONCEPT_REFS[key] } : {}) };
}

/** Who a safety page's facts and contacts come from. */
export const SAFETY_MENTIONS = [CALGARY_POLICE, CITY_OF_CALGARY] as const;
