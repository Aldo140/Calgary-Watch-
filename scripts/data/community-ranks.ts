/**
 * Writes src/generated/community-ranks.json: the City of Calgary's 311 counts
 * by community, as the site counts them (src/lib/calgary311.ts). The deploy
 * runs this before every build so /check-your-community/:slug pages and their
 * link-preview cards carry current numbers.
 *
 *   npx tsx scripts/data/community-ranks.ts
 *
 * If the City's API is down or answers with too little, the committed file is
 * left alone and the build uses the last good snapshot.
 */

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fetchCalgary311 } from '../../src/lib/calgary311';
import { encodeSnapshot } from '../../src/lib/communitySnapshot';

const OUT = fileURLToPath(new URL('../../src/generated/community-ranks.json', import.meta.url));
const MIN_COMMUNITIES = 150;

const { stats, yearly } = await fetchCalgary311();
if (stats.size < MIN_COMMUNITIES) {
  console.warn(`[community-ranks] Only ${stats.size} communities came back; keeping the last snapshot.`);
  process.exit(0);
}
const file = encodeSnapshot(stats, yearly, new Date().toISOString());
// One community per line keeps diffs readable.
const lines = Object.entries(file.communities).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
writeFileSync(OUT, `{\n "updatedAt": ${JSON.stringify(file.updatedAt)},\n "year": ${file.year},\n "communities": {\n${lines.join(',\n')}\n }\n}\n`);
console.log(`[community-ranks] Wrote ${lines.length} communities (${file.year}) to ${OUT}`);
