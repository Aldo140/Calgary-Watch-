/**
 * Keeps the site's never-ending decorative motion (the live sky, the tow plane,
 * radar sweeps, pulsing dots, marquees…) from costing a phone anything it can't see.
 *
 * Many of those loops animate SVG internals, which the browser repaints on the
 * main thread every frame. On a mid-range phone that work competed with the app
 * booting and kept running while the visitor read further down the page.
 *
 * - While the first page boots, every infinite CSS animation waits (paused on its
 *   first frame) until the page has loaded and the main thread is idle, at most a
 *   few seconds. One-shot entrance animations are never touched.
 * - After that, a loop only runs while its element is on screen (with a margin,
 *   so it is already moving when scrolled to) and the tab is visible.
 *
 * Nothing changes visually for someone looking at the motion; it simply stops
 * spending frames where no one is looking. Reduced-motion users have no loops at all.
 */

const MARGIN = '200px 0px';
const RESCAN_MS = 2000;
const MAX_HOLD_MS = 3500;

type Tracked = { anims: Set<Animation>; visible: boolean };

let installed = false;

/** Call once the first route has rendered, so its loops are held from their first frame. */
export function installAmbientMotion(): void {
  if (installed || typeof window === 'undefined' || typeof document.getAnimations !== 'function' || !('IntersectionObserver' in window)) return;
  installed = true;

  const targets = new Map<Element, Tracked>();
  let holding = true;

  const shouldRun = (t: Tracked) => !holding && t.visible && document.visibilityState === 'visible';

  const apply = (t: Tracked) => {
    const run = shouldRun(t);
    t.anims.forEach(a => {
      if (a.playState === 'finished' || a.playState === 'idle') { t.anims.delete(a); return; }
      if (run && a.playState === 'paused') a.play();
      else if (!run && a.playState === 'running') a.pause();
    });
  };

  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      const t = targets.get(e.target);
      if (!t) continue;
      t.visible = e.isIntersecting;
      apply(t);
    }
  }, { rootMargin: MARGIN });

  const scan = () => {
    // Drop elements that have left the page.
    targets.forEach((t, el) => { if (!el.isConnected) { io.unobserve(el); targets.delete(el); } });
    for (const a of document.getAnimations()) {
      const effect = a.effect as KeyframeEffect | null;
      const el = effect?.target;
      if (!el || effect.getTiming().iterations !== Infinity) continue;
      let t = targets.get(el);
      if (!t) {
        // Unknown visibility until the observer reports, so hold it on its first frame.
        t = { anims: new Set(), visible: false };
        targets.set(el, t);
        io.observe(el);
      }
      if (!t.anims.has(a)) {
        t.anims.add(a);
        apply(t);
      }
    }
  };

  const release = () => {
    if (!holding) return;
    holding = false;
    targets.forEach(apply);
  };

  scan();
  window.setInterval(() => { if (document.visibilityState === 'visible') scan(); }, RESCAN_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scan();
    targets.forEach(apply);
  });
  // Pick up a new route's loops quickly rather than on the next tick.
  window.addEventListener('popstate', () => window.setTimeout(scan, 50));
  const push = history.pushState;
  history.pushState = function (...args: Parameters<History['pushState']>) {
    const r = push.apply(this, args);
    window.setTimeout(scan, 50);
    return r;
  };

  // Hold until the page has loaded and the main thread has a quiet moment.
  const idle = (fn: () => void) => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 1500 });
    else setTimeout(fn, 300);
  };
  const afterLoad = () => idle(() => { scan(); release(); });
  if (document.readyState === 'complete') afterLoad();
  else window.addEventListener('load', afterLoad, { once: true });
  window.setTimeout(() => { scan(); release(); }, MAX_HOLD_MS);
}
