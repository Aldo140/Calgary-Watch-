/**
 * Meta Pixel for ad landing pages only (today: /ads-webinar and /feature/* partner pages).
 *
 * The rest of CalgaryWatch stays pixel-free: residents browsing the safety map are never
 * tracked by Meta. A page opts in by calling loadMetaPixel(); visitors who send
 * Do Not Track or Global Privacy Control are skipped entirely.
 * Dataset "Arctos + CalgaryWatch websites", owned by the Arctos Launchpad business portfolio.
 */
export const META_PIXEL_ID = '2411042229644797';

type Fbq = ((...args: unknown[]) => void) & { queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown; callMethod?: (...a: unknown[]) => void };
declare global { interface Window { fbq?: Fbq; _fbq?: Fbq } }

export function pixelAllowed(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  if (nav.globalPrivacyControl === true) return false;
  const dnt = nav.doNotTrack ?? nav.msDoNotTrack ?? (window as unknown as { doNotTrack?: string }).doNotTrack;
  return !(dnt === '1' || dnt === 'yes');
}

/** Injects Meta's standard base code once, then records a PageView. Safe to call on every mount. */
export function loadMetaPixel(): void {
  if (!pixelAllowed()) return;
  if (window.fbq) { window.fbq('track', 'PageView'); return; }
  const fbq: Fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args); else fbq.queue!.push(args);
  } as Fbq;
  fbq.push = fbq; fbq.loaded = true; fbq.version = '2.0'; fbq.queue = [];
  window.fbq = fbq; window._fbq = fbq;
  const s = document.createElement('script');
  s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(s);
  fbq('init', META_PIXEL_ID);
  fbq('track', 'PageView');
}

/** Standard event (e.g. 'Lead'). No personal data is passed. Never throws. */
export function trackPixel(event: string, params?: Record<string, string | number>): void {
  try { if (pixelAllowed() && window.fbq) window.fbq('track', event, params); } catch { /* best-effort */ }
}
