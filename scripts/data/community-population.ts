/**
 * Writes src/generated/community-population.json from the City of Calgary's
 * 2019 civic census (data.calgary.ca, dataset rkfr-buzb). 2019 was the last
 * civic census, so this only needs re-running if the City publishes a newer one.
 *
 *   npx tsx scripts/data/community-population.ts
 *
 * Communities the census marks as still developing are flagged `growing`:
 * their population has likely risen since 2019, so a per-resident rate there
 * overstates how busy the community is.
 */

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const URL_2019 = 'https://data.calgary.ca/resource/rkfr-buzb.json?$select=name,res_cnt,srg,class&$limit=1000';
const OUT = fileURLToPath(new URL('../../src/generated/community-population.json', import.meta.url));

interface Row { name?: string; res_cnt?: string; srg?: string; class?: string }

const res = await fetch(URL_2019);
if (!res.ok) throw new Error(`Census fetch failed: ${res.status}`);
const rows = (await res.json()) as Row[];

const communities: Record<string, { pop: number; growing?: true }> = {};
for (const row of rows) {
  const name = row.name?.toLowerCase().trim();
  const pop = Math.round(Number(row.res_cnt ?? 0));
  if (!name || !pop) continue;
  communities[name] = row.srg === 'DEVELOPING' ? { pop, growing: true } : { pop };
}

const sorted = Object.fromEntries(Object.entries(communities).sort(([a], [b]) => a.localeCompare(b)));
// One community per line keeps diffs readable.
const lines = Object.entries(sorted).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
writeFileSync(OUT, `{\n "year": 2019,\n "source": "City of Calgary civic census, 2019",\n "communities": {\n${lines.join(',\n')}\n }\n}\n`);
console.log(`Wrote ${Object.keys(sorted).length} communities to ${OUT}`);
