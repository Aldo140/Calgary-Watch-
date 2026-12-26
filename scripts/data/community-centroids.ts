/**
 * Writes src/generated/community-centroids.json: the middle of every Calgary
 * community boundary (data.calgary.ca, dataset surr-xmvs), so /search can say
 * what's actually close to a community instead of "somewhere in the same
 * quadrant". Boundaries rarely change; re-run when the City adds communities.
 *
 *   npx tsx scripts/data/community-centroids.ts
 */

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SRC = 'https://data.calgary.ca/resource/surr-xmvs.json?$select=name,multipolygon&$limit=1000';
const OUT = fileURLToPath(new URL('../../src/generated/community-centroids.json', import.meta.url));

type Ring = number[][];
interface Row { name?: string; multipolygon?: { coordinates: Ring[][] } }

/** Area-weighted centroid of each polygon's outer ring, weighted again across the polygons. */
function centroid(polys: Ring[][]): [number, number] | null {
  let A = 0, X = 0, Y = 0;
  for (const poly of polys) {
    const ring = poly[0];
    if (!ring || ring.length < 3) continue;
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [x0, y0] = ring[i], [x1, y1] = ring[i + 1];
      const f = x0 * y1 - x1 * y0;
      a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
    }
    if (!a) continue;
    A += a / 2; X += cx / 6; Y += cy / 6;
  }
  return A ? [Y / A, X / A] : null;
}

const res = await fetch(SRC);
if (!res.ok) throw new Error(`Community boundaries fetch failed: ${res.status}`);
const rows = (await res.json()) as Row[];
const out: Record<string, [number, number]> = {};
for (const r of rows) {
  const name = r.name?.toLowerCase().trim();
  const c = r.multipolygon ? centroid(r.multipolygon.coordinates) : null;
  if (name && c) out[name] = [Math.round(c[0] * 1000) / 1000, Math.round(c[1] * 1000) / 1000];
}
const lines = Object.entries(out).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
writeFileSync(OUT, `{\n "source": "City of Calgary community boundaries (surr-xmvs), [lat, lng]",\n "communities": {\n${lines.join(',\n')}\n }\n}\n`);
console.log(`Wrote ${lines.length} community centroids to ${OUT}`);
