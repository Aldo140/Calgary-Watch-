/**
 * Privacy-safe product analytics.
 *
 * The existing `page_views` collection records that a page was seen, which
 * cannot answer whether the map is *useful* — did anyone open their watch, view
 * a report, contribute? This logs those funnel steps. The hard rule is that an
 * event may carry *that* something happened but never *where* someone lives or
 * *what* they wrote: no address, no report text, no exact coordinates. Distance
 * is coarsened to a band. The sanitizer enforces this by construction so a
 * careless call site cannot leak, and the matching Firestore rule refuses any
 * document that still carries a forbidden field.
 */

export type ProductEventName =
  | 'watch_opened'
  | 'notification_opened'
  | 'report_viewed'
  | 'report_started'
  /** A signed-out reporter reached the form's sign-in step and tapped a method (`method`: google or email). */
  | 'report_gate'
  | 'report_submitted'
  | 'feedback_added'
  | 'digest_enabled'
  /** The error screen was shown; `kind` is chunk, offline or crash, `area` the first path segment. */
  | 'page_error'
  /** A tab reloaded itself into a new build after a stale chunk, and the page then loaded. */
  | 'stale_chunk_recovered'
  /** CalgaryWatch Spotlight features (src/lib/spotlights.ts): `spot` slug, `at` placement, `link` id or `depth`. */
  | 'spotlight_link_click'
  | 'spotlight_card_click'
  | 'spotlight_card_seen'
  | 'spotlight_read'
  /** Paid holiday Features (src/lib/features.ts): `feature` slug, `at` placement, `link` id. */
  | 'feature_link_click'
  | 'column_link_click'
  | 'feature_card_click'
  | 'feature_card_seen'
  /** Call or Website on a service list (src/lib/cwPicks.ts): `list`, `place` key, `via`, `contact`, `followup` yes/no. Never the reader. */
  | 'pick_contact'
  /** A reader opened a Feature's perk pass (src/components/feature/PerkPass.tsx): `feature`, `code` (random pass code, not the reader). First open is a claim. */
  | 'feature_perk_claim'
  | 'feature_perk_open';

/** Keys that could identify a place or a person, dropped unconditionally. */
const FORBIDDEN_KEYS = new Set(['address', 'description', 'title', 'email', 'name', 'lat', 'lng']);

/** Longest string an event prop may carry — enough for an enum, not free text. */
const MAX_STRING = 32;

/** Coarse distance bands. A raw metre value is itself locating, so never kept. */
function distanceBucket(metres: number): string {
  if (metres < 500) return '0-500m';
  if (metres < 1000) return '500m-1km';
  if (metres < 2000) return '1-2km';
  return '2km+';
}

/**
 * Reduce arbitrary props to the safe subset: short enum-like strings and finite
 * numbers, with `distanceM` replaced by a coarse `distanceBucket`. Everything
 * else — forbidden keys, long strings, non-finite numbers, objects — is dropped.
 */
export function sanitizeEventProps(props: Record<string, unknown>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(props)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (key === 'distanceM') {
      if (typeof value === 'number' && Number.isFinite(value)) out.distanceBucket = distanceBucket(value);
      continue;
    }
    if (typeof value === 'string') {
      if (value.length > 0 && value.length <= MAX_STRING) out[key] = value;
      continue;
    }
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
  }
  return out;
}

/**
 * Record one funnel event. A no-op when Firebase is not configured, and never
 * throws into the UI — analytics must not be able to break a click.
 *
 * Firebase is imported lazily so this module stays free of `import.meta.env`
 * and can be unit-tested for its sanitization under plain Node. The write is
 * fire-and-forget.
 */
export function logProductEvent(name: ProductEventName, props: Record<string, unknown> = {}): void {
  const payload = { name, ...sanitizeEventProps(props), ts: Date.now() };
  void (async () => {
    try {
      const [{ auth, db }, { addDoc, collection }] = await Promise.all([
        import('@/src/firebase'),
        import('firebase/firestore'),
      ]);
      if (!db) return;
      await addDoc(collection(db, 'product_events'), { ...payload, uid: auth?.currentUser?.uid ?? null });
    } catch {
      /* analytics is best-effort; a failed write must never surface to the reader */
    }
  })();
}
