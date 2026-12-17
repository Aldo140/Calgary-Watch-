import { normalizeWords } from './searchIntent';

/**
 * Whole sections that answer a search better than any one listing ("day trips" → Getaways).
 * Admin Search demand, Dec 2026: "daytrips" came back empty though /getaways covers it.
 */
const SECTION_ANSWERS: Array<{ to: string; label: string; note: string; keys: string[] }> = [
  { to: '/getaways', label: 'Getaways from Calgary', note: 'Day trips and weekends away: mountain towns, hot springs and ski hills', keys: ['daytrip', 'daytrips', 'day trip', 'day trips', 'getaway', 'getaways', 'road trip', 'road trips', 'weekend trip', 'weekend trips', 'weekend away', 'weekend getaway', 'out of town', 'trips from calgary', 'mountain trip', 'mountain getaway'] },
  { to: '/date-night', label: 'Date night in Calgary', note: 'Dinner, shows and things to do for two', keys: ['date night', 'date ideas', 'date', 'romantic', 'things to do for couples'] },
];
export function sectionsFor(q: string, namesCommunity = false) {
  const text = normalizeWords(q).filter(w => w !== 'calgary' && w !== 'yyc' && w !== 'from' && w !== 'near' && w !== 'ideas').join(' ');
  if (!text || namesCommunity) return [];
  return SECTION_ANSWERS.filter(s => s.keys.some(k => text === k || text === `${k}s` || (k.includes(' ') && text.includes(k)))).map(({ to, label, note }) => ({ to, label, note }));
}
