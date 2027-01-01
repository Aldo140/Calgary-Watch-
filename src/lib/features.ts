import { FEATURES, type Feature, type FeatureShow } from '../content/features';
import type { DiscoveryEntity } from '../types/discovery';
import { logProductEvent } from './productEvents';
import { trackPixel } from './metaPixel';

export const FEATURE_PATH = '/feature';
export const featurePath = (f: Pick<Feature, 'slug'>) => `${FEATURE_PATH}/${f.slug}`;
export const featureBySlug = (slug: string | undefined) => FEATURES.find(f => f.slug === slug);

/** Whether the paid cards should run now. The page itself stays up as the business's holiday listing. */
export function featurePromoActive(f: Feature, now = new Date()): boolean {
  const t = now.getTime();
  return t >= Date.parse(f.promo.from) && t < Date.parse(f.promo.until);
}

export const activeFeature = (now = new Date()) => FEATURES.find(f => featurePromoActive(f, now));

/** The feature for this listing's organizer (its own profile, or one of its shows). Only while the promo runs. */
export function featureForEntity(e: Pick<DiscoveryEntity, 'id' | 'sourceId'>, now = new Date()): Feature | undefined {
  return FEATURES.find(f => featurePromoActive(f, now) && (f.entityId === e.id || (!!e.sourceId && f.relatedSourceIds.includes(e.sourceId))));
}

/** Shows that haven't finished yet. */
export const upcomingShows = (f: Feature, now = new Date()): FeatureShow[] => f.shows.filter(s => Date.parse(s.until) > now.getTime());

export type FeaturePlacement = 'page' | 'events' | 'profile' | 'event-page';

function sessionId(): string | undefined {
  try { return sessionStorage.getItem('cw_session_id')?.slice(0, 32) || undefined; } catch { return undefined; }
}
export function trackFeatureLink(f: Feature, link: string, at: FeaturePlacement = 'page'): void {
  logProductEvent('feature_link_click', { feature: f.slug, link: link.slice(0, 32), at, sid: sessionId() });
  // Only the feature page itself loads the pixel; trackPixel is a no-op everywhere else.
  if (at === 'page') trackPixel('Contact', { content_name: f.slug, content_category: link.slice(0, 32) });
}
export function trackFeatureCard(f: Feature, at: Exclude<FeaturePlacement, 'page'>, nudge?: string): void {
  logProductEvent('feature_card_click', { feature: f.slug, at, sid: sessionId(), ...(nudge ? { nudge } : {}) });
}
export function trackFeatureSeen(f: Feature, at: Exclude<FeaturePlacement, 'page'>): void {
  const key = `cw-feature-seen:${f.slug}:${at}`;
  try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* still count it */ }
  logProductEvent('feature_card_seen', { feature: f.slug, at, sid: sessionId() });
}
