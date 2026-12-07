import { CENSUS_YEAR, ladder, PER_K_MISSING_LABEL, type CommunityRank } from './communityRank';

/**
 * Words for each community's own page (/check-your-community/:slug): the
 * title and description search engines and link previews show, and the
 * facts the prerendered page carries before the app boots. The live page
 * shows the same facts, refreshed from the City's API.
 */

export const CHECK_PATH = '/check-your-community';
export const communityPath = (slug: string) => `${CHECK_PATH}/${slug}`;

/** Below this many reports a year a page has too little to say to be worth indexing. */
export const MIN_INDEXED_REPORTS = 50;

const n = (x: number) => x.toLocaleString('en-CA');

export function communityTitle(r: CommunityRank): string {
  return `${r.name}, Calgary: 311 Reports, Safety & Trend ${r.year} | CalgaryWatch`;
}

export function communityDescription(r: CommunityRank): string {
  const per = r.perK ? `, ${n(r.perK.rate)} per 1,000 residents` : '';
  return `${r.name} is #${r.rank} of ${r.count} Calgary communities for reports to the City in ${r.year}${per}. See what neighbours reported, the trend, and compare it with yours.`;
}

export function changeWords(r: CommunityRank): string | null {
  if (!r.change) return null;
  const { pct, from, to, fromYear, toYear } = r.change;
  return pct === 0 ? `Level from ${fromYear} to ${toYear} (${n(from)} reports both years).` : `${pct < 0 ? 'Down' : 'Up'} ${Math.abs(pct)}% from ${fromYear} to ${toYear}: ${n(from)} → ${n(to)} reports.`;
}

/** The facts, in the order the page shows them. */
export function communityFacts(r: CommunityRank): [string, string][] {
  const mix = Math.max(1, r.safety + r.property + r.other);
  const pc = (v: number) => `${Math.round((v / mix) * 100)}%`;
  return [
    ['Rank this year', `#${r.rank} of ${r.count} Calgary communities for reports to the City`],
    [`Reports in ${r.year} so far`, n(r.total)],
    ['Per 1,000 residents', r.perK ? `${n(r.perK.rate)} (#${r.perK.rank} of ${r.perK.count}; ${n(r.perK.pop)} residents at the ${CENSUS_YEAR} census)` : r.perKMissing ? PER_K_MISSING_LABEL[r.perKMissing] : 'No population figure'],
    ['Safety concerns', `${pc(r.safety)} (${n(r.safety)} reports)`],
    ['Property and vandalism', `${pc(r.property)} (${n(r.property)} reports)`],
    ['Streets, parks and everything else', `${pc(r.other)} (${n(r.other)} reports)`],
    ['Last full year', changeWords(r) ?? 'Too few reports to call a trend'],
  ];
}

/** Communities to suggest comparing with: the ones ranked either side. */
export function compareSuggestions(rankings: CommunityRank[], r: CommunityRank, count = 4): CommunityRank[] {
  return ladder(rankings, r.key, Math.ceil(count / 2)).filter((x) => x.key !== r.key).slice(0, count);
}

export const CRIME_DATA_NOTE = 'Calgary Police’s community crime statistics are no longer published on the City’s open data portal, so no site can show current police-reported crime by community. What residents report to the City through 311 is the closest public, community-by-community picture of what neighbours notice.';
