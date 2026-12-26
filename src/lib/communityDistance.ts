import centroids from '../generated/community-centroids.json';

/**
 * How far apart two Calgary communities are, centre to centre, from the City's
 * boundaries (scripts/data/community-centroids.ts). /search uses it to show
 * what's actually close to a community: the one next door, not "something
 * else in the SW" across the Glenmore Reservoir.
 */

const CENTRES = (centroids as unknown as { communities: Record<string, [number, number]> }).communities;
/** Names we use that the boundary file spells another way, or folds into a neighbour. */
const SAME_AS: Record<string, string> = { 'briar hill': 'hounsfield heights/briar hill', 'victoria park': 'beltline' };

export function communityCentre(name: string | undefined): [number, number] | undefined {
  if (!name) return undefined;
  const key = name.toLowerCase().trim();
  return CENTRES[key] ?? CENTRES[SAME_AS[key] ?? ''];
}

/** Kilometres between two [lat, lng] points (equirectangular: plenty at city scale). */
export function kmBetween(a: [number, number], b: [number, number]): number {
  const toRad = Math.PI / 180;
  const x = (b[1] - a[1]) * toRad * Math.cos(((a[0] + b[0]) / 2) * toRad);
  const y = (b[0] - a[0]) * toRad;
  return Math.sqrt(x * x + y * y) * 6371;
}
