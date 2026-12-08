/**
 * Route preload hints for the prerendered pages.
 *
 * Each page is a lazy chunk, so a phone used to learn which files a page needs only
 * after the entry bundle (React + Firebase) had downloaded and run: one full
 * network round of waiting, then ~60 small chunks requested at once. This writes
 * <link rel="modulepreload"> for the page's own chunk and its static imports (plus
 * a preload for its CSS) into that page's HTML, so they download alongside the
 * entry bundle instead of after it. They are fetchpriority="low" so they never hold up
 * the first paint (the CSS, fonts and entry bundle go first).
 *
 * Routes and page modules are read from src/App.tsx (<Route path=… element={<X />}>
 * and `const X = lazy(() => import('…'))`), so a new page needs nothing here.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type ManifestChunk = { file: string; src?: string; isEntry?: boolean; imports?: string[]; css?: string[] };
type Manifest = Record<string, ManifestChunk>;

/** Loaded right after the entry on every page (SeoManager now waits for idle, so none). */
const ALWAYS: string[] = [];

export function loadRoutePreloads(repoRoot: string, dist: string, base = '/'): ((route: string) => string) | null {
  let manifest: Manifest;
  try {
    manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8'));
  } catch {
    console.warn('[prerender] No dist/.vite/manifest.json; pages get no route preloads.');
    return null;
  }
  const app = readFileSync(join(repoRoot, 'src/App.tsx'), 'utf8');
  const modules = new Map<string, string>();
  for (const m of app.matchAll(/const\s+(\w+)\s*=\s*lazy\(\(\)\s*=>\s*import\('([^']+)'\)/g)) {
    modules.set(m[1], m[2].replace(/^@\//, '').replace(/^\.\//, 'src/'));
  }
  const routes: Array<{ re: RegExp; src: string }> = [];
  for (const m of app.matchAll(/<Route\s+path="([^"]+)"\s+element=\{<(\w+)\s*\/>\}/g)) {
    const src = modules.get(m[2]);
    if (!src || m[1] === '*') continue;
    const pattern = m[1].split('/').map(seg => (seg.startsWith(':') ? '[^/]+' : seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/');
    routes.push({ re: new RegExp(`^${pattern}/?$`), src });
  }

  const keyFor = (src: string) => [`${src}.tsx`, `${src}.ts`, src].find(k => manifest[k]);
  const entry = Object.values(manifest).find(c => c.isEntry);
  // The entry already preloads its own static imports; don't repeat them.
  const skip = new Set<string>();
  const skipCss = new Set<string>(entry?.css ?? []);
  const walk = (key: string, out: Set<string>) => {
    if (out.has(key) || !manifest[key]) return;
    out.add(key);
    for (const dep of manifest[key].imports ?? []) walk(dep, out);
  };
  if (entry) {
    const entryKey = Object.keys(manifest).find(k => manifest[k] === entry)!;
    walk(entryKey, skip);
  }

  const cache = new Map<string, string>();
  return (route: string) => {
    const hit = routes.find(r => r.re.test(route));
    const roots = [...ALWAYS, ...(hit ? [hit.src] : [])];
    const id = roots.join('|');
    if (cache.has(id)) return cache.get(id)!;
    const keys = new Set<string>();
    for (const root of roots) {
      const key = keyFor(root);
      if (key) walk(key, keys);
    }
    const js: string[] = [];
    const css = new Set<string>();
    for (const key of keys) {
      const chunk = manifest[key];
      if (!skip.has(key)) js.push(chunk.file);
      for (const c of chunk.css ?? []) if (!skipCss.has(c)) css.add(c);
    }
    const tags = [
      ...js.map(f => `<link rel="modulepreload" crossorigin fetchpriority="low" href="${base}${f}">`),
      ...[...css].map(f => `<link rel="preload" as="style" crossorigin fetchpriority="low" href="${base}${f}">`),
    ].join('\n    ');
    cache.set(id, tags);
    return tags;
  };
}

/** Puts the tags at the end of <head>, after the entry bundle's own tags. */
export function withRoutePreloads(html: string, tags: string): string {
  if (!tags || !html.includes('</head>')) return html;
  return html.replace('</head>', `    ${tags}\n  </head>`);
}
