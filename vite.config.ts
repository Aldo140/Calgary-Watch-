import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Stamps each build with an id: a <meta name="cw-build"> in the HTML and
 * /version.json, so an open tab can tell a deploy happened (src/lib/appVersion.ts).
 * It stays out of the JS on purpose: a value in the entry chunk changes every
 * chunk's hash on every build, which is the churn that breaks open tabs.
 * Scheduled rebuilds reuse the commit but change the data chunks, so the id
 * carries the build time too.
 */
const BUILD_ID = `${(process.env.GITHUB_SHA || 'local').slice(0, 7)}-${Date.now().toString(36)}`;

function buildVersionFile(): Plugin {
  return {
    name: 'cw-build-version',
    apply: 'build',
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { name: 'cw-build', content: BUILD_ID }, injectTo: 'head' }];
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID, builtAt: new Date().toISOString() }) + '\n' });
    },
  };
}

export default defineConfig(() => {
  const envBase = process.env.VITE_BASE_PATH?.trim();

  // Always use root "/" unless explicitly overridden
  const base =
    envBase && envBase.length > 0
      ? envBase.endsWith('/')
        ? envBase
        : `${envBase}/`
      : '/';

  return {
    base,
    plugins: [react(), tailwindcss(), buildVersionFile()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    // MapLibre's Vite worker URL must be emitted by the worker pipeline rather
    // than folded into the dependency optimizer, or a fresh dev install can
    // briefly point at a worker file that does not exist.
    optimizeDeps: {
      exclude: ['maplibre-gl'],
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
    },
    build: {
      // dist/.vite/manifest.json: scripts/seo/prerender.ts reads it to preload each page's
      // chunks from its HTML. Dot-folders are never uploaded (firebase.json ignore).
      manifest: true,
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          // Keep the catalogue module separate from pure discovery helpers.
          manualChunks(id) {
            if (id.endsWith('/src/generated/discovery-index.json')) return 'discovery-inventory';
            // clsx is tiny and used everywhere (cn()); left unassigned, Rollup folded it into
            // vendor-recharts, so every page downloaded the charts library to get it.
            if (/\/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|clsx)\//.test(id)) return 'vendor-react';
            if (/\/node_modules\/(firebase|@firebase)\//.test(id)) return 'vendor-firebase';
            if (id.includes('/node_modules/leaflet/')) return 'vendor-leaflet';
            if (id.includes('/node_modules/recharts/')) return 'vendor-recharts';
            if (/\/node_modules\/(motion|framer-motion|motion-dom|motion-utils|vaul)\//.test(id)) return 'vendor-animation';
            if (id.includes('/node_modules/date-fns/')) return 'vendor-date';
          },
        },
      },
    },
  };
});
