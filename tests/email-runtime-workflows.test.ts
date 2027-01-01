/**
 * Runtime + workflow QA for the v4 emails (weekly-digest.yml, events-digest.yml,
 * incident-alerts.yml, discovery-actions.yml, ads-webinar-emails.yml):
 *
 *   - every script / npm script a workflow runs exists, and the sending steps
 *     carry the CASL identity vars and a safe dry-run default
 *   - the weather kill switch is reachable from the workflows (todo: it is not)
 *   - every file the senders read at runtime (covers, marks, weather glyphs,
 *     the hosted font) is committed, and resolves from any cwd
 *   - every bare import in the sender code is a declared, locked dependency
 *   - the weather fetch never blocks a send, and keeps what it did fetch
 *   - dry run needs no credentials past the Firestore step and never calls out
 *
 * Tests marked `todo` record a finding: they run and fail without failing the
 * suite. Remove the `todo` once the fix lands.
 *
 * Run with: node --import tsx --test tests/email-runtime-workflows.test.ts
 */

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, it } from 'node:test';

import { COVERS, MARKS } from '../scripts/digest/paper/assets.js';
import { GLYPH_KEYS, glyphPath } from '../scripts/digest/paper/weatherRender.js';
import * as wx from '../scripts/digest/paper/weather.js';
import { loadRunWeather } from '../scripts/digest/runWeather.js';
import { loadSenderConfig, sendDigestEmail } from '../scripts/digest/send.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const wf = (name: string) => readFileSync(join(root, '.github/workflows', name), 'utf8');
const WORKFLOWS = ['weekly-digest.yml', 'events-digest.yml', 'incident-alerts.yml', 'discovery-actions.yml', 'ads-webinar-emails.yml'];
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));

/** The `env:` block of the step whose `run:` line contains `runs`. Plain text scan: the files are hand-written YAML. */
function stepEnv(text: string, runs: string): Record<string, string> {
  const steps = text.split(/\n\s*- (?=name:|run:|uses:)/);
  const step = steps.find((s) => s.includes(runs));
  assert.ok(step, `a step running ${runs}`);
  const env: Record<string, string> = {};
  const m = /\n(\s*)env:\n((?:\1\s+.*\n?|\s*#.*\n?)*)/.exec(step);
  if (!m) return env;
  for (const line of m[2].split('\n')) {
    const kv = /^\s+([A-Z_][A-Z0-9_]*):\s*(.*)$/.exec(line);
    if (kv) env[kv[1]] = kv[2].trim();
  }
  return env;
}

const SENDERS = [
  { file: 'weekly-digest.yml', runs: 'scripts/digest/weekly.ts' },
  { file: 'events-digest.yml', runs: 'scripts/digest/events.ts' },
  { file: 'incident-alerts.yml', runs: 'scripts/alerts/send.ts' },
];

describe('workflows run what exists', () => {
  for (const name of WORKFLOWS) {
    it(`${name}: every tsx script and npm script is present`, () => {
      const text = wf(name);
      for (const m of text.matchAll(/npx tsx (\S+\.tsx?)/g)) assert.ok(existsSync(join(root, m[1])), `${name}: ${m[1]} missing`);
      for (const m of text.matchAll(/npm run (?:-s )?([\w:-]+)/g)) assert.ok(pkg.scripts[m[1]], `${name}: npm script ${m[1]} missing`);
      assert.match(text, /run: npm ci/, 'npm ci, so the lockfile is what runs');
    });
  }

  for (const s of SENDERS) {
    it(`${s.file}: CASL identity from repo vars, dry run defaults safe`, () => {
      const env = stepEnv(wf(s.file), s.runs);
      assert.equal(env.DIGEST_SENDER_NAME, '${{ vars.DIGEST_SENDER_NAME }}');
      assert.equal(env.DIGEST_MAILING_ADDRESS, '${{ vars.DIGEST_MAILING_ADDRESS }}');
      assert.match(env.DIGEST_DRY_RUN, /workflow_dispatch' && inputs\.dry_run && '1' \|\| '0'/);
      assert.match(wf(s.file), /dry_run:[\s\S]*?default: true/, 'manual runs default to dry');
    });
  }

  // QA.md and runWeather.ts document DIGEST_WEATHER=off as the kill switch,
  // but no workflow passes it, so it cannot be flipped from repo settings on
  // Monday morning: it takes a code/workflow commit.
  for (const s of SENDERS) {
    it(`${s.file}: the weather kill switch is wired to a repo variable`, () => {
      const env = stepEnv(wf(s.file), s.runs);
      assert.equal(env.DIGEST_WEATHER, '${{ vars.DIGEST_WEATHER }}');
    });
  }
});

describe('runtime files are committed and cwd-independent', () => {
  const tracked = new Set(execFileSync('git', ['ls-files', 'brand/email-covers', 'brand/email-marks', 'public/fonts/email'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean));
  const needed = [
    ...Object.values(COVERS).map((c) => c.path),
    ...Object.values(MARKS).map((m) => m.path),
    ...(['ink', 'night', 'colour'] as const).flatMap((st) => GLYPH_KEYS.map((k) => glyphPath(st, k))),
    'public/fonts/email/bricolage-condensed-800.ttf',
  ];

  it(`all ${needed.length} covers, marks, glyphs and the hosted font are in git (CI checkout has them)`, () => {
    const missing = needed.filter((p) => !tracked.has(p));
    assert.deepEqual(missing, []);
  });

  it('no committed file under brand/email-marks or brand/email-covers is modified or deleted in the work tree', () => {
    const dirty = execFileSync('git', ['status', '--porcelain', '--', 'brand/email-covers', 'brand/email-marks', 'public/fonts/email'], { cwd: root, encoding: 'utf8' }).trim();
    assert.equal(dirty, '');
  });

  it('the senders load every inline part when started from another directory', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cw-cwd-'));
    const file = join(dir, 'probe.mts');
    writeFileSync(file, [
      `import { COVERS, MARKS, coverCid, markCid, paperImages } from ${JSON.stringify(join(root, 'scripts/digest/paper/assets.ts'))};`,
      `import { weatherImages, glyph, GLYPH_KEYS } from ${JSON.stringify(join(root, 'scripts/digest/paper/weatherRender.ts'))};`,
      'const html = [...Object.keys(COVERS).map((k) => `<img src="cid:${coverCid(k as never)}">`), ...Object.keys(MARKS).map((k) => `<img src="cid:${markCid(k as never)}">`),',
      '  ...GLYPH_KEYS.map((k) => glyph(k, 24) + glyph(k, 24, "colour"))].join("");',
      'const parts = paperImages(html, weatherImages(html));',
      'console.log(parts.length, parts.every((p) => p.base64.length > 100));',
    ].join('\n'));
    try {
      const loader = pathToFileURL(join(root, 'node_modules/tsx/dist/loader.mjs')).href;
      const res = spawnSync(process.execPath, ['--import', loader, file], { cwd: dir, encoding: 'utf8' });
      assert.equal(res.status, 0, res.stderr);
      const expected = Object.keys(COVERS).length + Object.keys(MARKS).length + GLYPH_KEYS.length * 3;
      assert.equal(res.stdout.trim(), `${expected} true`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('dependencies the senders import are declared and locked', () => {
  const dirs = ['scripts/digest', 'scripts/digest/paper', 'scripts/alerts'];
  const bare = new Set<string>();
  for (const d of dirs) {
    for (const f of readdirSync(join(root, d)).filter((x) => /\.tsx?$/.test(x))) {
      const src = readFileSync(join(root, d, f), 'utf8');
      for (const m of src.matchAll(/(?:^|\n)\s*import[^'"\n]*?from\s+['"]([^'".][^'"]*)['"]|import\(\s*['"]([^'".][^'"]*)['"]\s*\)/g)) {
        const spec = m[1] ?? m[2];
        if (spec.startsWith('node:')) continue;
        bare.add(spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
      }
    }
  }
  it(`${[...bare].sort().join(', ')}`, () => {
    const declared = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const name of bare) {
      assert.ok(declared[name], `${name} not in package.json`);
      assert.ok(lock.packages?.[`node_modules/${name}`], `${name} not in package-lock.json`);
    }
    assert.ok(declared.tsx, 'tsx (npx tsx in the workflows) is a declared dependency, so npx never downloads it');
  });
});

// ---------------------------------------------------------------------------
// Weather egress
// ---------------------------------------------------------------------------

const fixture = (name: string) => JSON.parse(readFileSync(join(root, 'tests/fixtures/weather', name), 'utf8'));
const WEEK = fixture('eccc-citypage-sample-week-2027-01-11.json');
const ALERTS = fixture('eccc-alerts-sample-warning.json');
const MON = Date.UTC(2027, 0, 11, 15);
const okJson = (body: unknown) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
/** A request that never answers but honours its abort signal, like a dead host behind a proxy. */
const hang: wx.Fetcher = (_url, init) => new Promise((_resolve, reject) => {
  init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
});

describe('weather never blocks a send', () => {
  it('a dead city page and dead alerts feed give up at the run budget', async () => {
    const t0 = Date.now();
    const out = await loadRunWeather(MON, 'test', { env: {}, budgetMs: 400, fetch: hang });
    assert.equal(out, null);
    assert.ok(Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
  });

  it('a fetch that rejects synchronously-ish (DNS failure, no egress) is "no weather"', async () => {
    const out = await loadRunWeather(MON, 'test', { env: {}, fetch: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }); } });
    assert.equal(out, null);
  });

  it('the happy path is fast: two requests, no retries', async () => {
    let n = 0;
    const t0 = Date.now();
    const out = await loadRunWeather(MON, 'test', { env: {}, fetch: async (url) => { n++; return okJson(url.includes('weather-alerts') ? ALERTS : WEEK); } });
    assert.ok(out?.forecast);
    assert.equal(n, 2);
    assert.ok(Date.now() - t0 < 500);
  });

  // The worst case for a failing city page is longer than the 20 s budget
  // (GeoMet 5 s + 2 s backoff + 5 s, then three Datamart listings at 5 s each,
  // then the file), so the budget is what ends it. When it does, the race
  // returns NO_WEATHER and throws away the ECCC warnings that had already
  // arrived in the first second: an extreme-cold warning is lost exactly when
  // ECCC's other endpoint is struggling.
  it('keeps warnings that arrived when only the city page is slow', async () => {
    const fetch: wx.Fetcher = (url, init) => (url.includes('weather-alerts') ? Promise.resolve(okJson(ALERTS)) : hang(url, init));
    const out = await loadRunWeather(MON, 'test', { env: {}, budgetMs: 300, fetch });
    assert.ok(out?.warnings?.length, 'warnings kept');
  });

  // The weekly cron has started 5-21 h late on every run in the last 10 weeks
  // (gh run list), including 2026-12-29T00:05Z. At 00:00-00:06 UTC the
  // current Datamart hour has no Calgary file yet (ECCC writes it at about
  // :01-:06), and the fallback never looks at the previous day's 23h/22h.
  it('the Datamart fallback still has older hours to try just after 00:00 UTC', async () => {
    const urls: string[] = [];
    const fetch: wx.Fetcher = async (url) => {
      urls.push(url);
      if (url.includes('citypageweather-realtime')) return { ok: false, status: 503, headers: { get: () => null }, json: async () => ({}) };
      return { ok: true, status: 200, headers: { get: () => 'text/html' }, json: async () => ({}), text: async () => '<html></html>' };
    };
    await wx.fetchCityPage(Date.UTC(2027, 0, 5, 0, 3), { fetch, backoffMs: 0 });
    const listings = urls.filter((u) => u.includes('dd.weather.gc.ca'));
    assert.ok(listings.length >= 2, `only tried ${listings.join(', ')}`);
  });
});

describe('a late Monday cron (QA round 2)', () => {
  // GitHub has started the 09:00 MT Monday cron as late as Tue 04:46 MT.
  it('a Tuesday run still prints this week ahead instead of dropping the section', () => {
    const tue = Date.UTC(2027, 0, 12, 10, 46); // Tue Jan 12, 04:46 Calgary
    // The sample week (issued Mon 05:00) stands in for the page a Tuesday run fetches.
    const forecast = wx.parseCityPageJson(WEEK, { now: MON });
    const days = wx.weekAheadDays(forecast, tue);
    assert.ok(days.length >= wx.MIN_WEEK_DAYS, `${days.length} day(s)`);
    assert.ok(days.every((d) => d.date >= '2027-01-11' && d.date <= '2027-01-17'), days.map((d) => d.date).join(','));
  });
});

describe('dry run, credential-free', () => {
  it('DIGEST_DRY_RUN=1 needs no RESEND_API_KEY; unset repo vars arrive as "" and keep the defaults safe', () => {
    const c = loadSenderConfig({ DIGEST_DRY_RUN: '1', RESEND_API_KEY: '', DIGEST_TEST_EMAIL: '', DIGEST_ALLOWLIST: '' } as NodeJS.ProcessEnv);
    assert.equal(c.dryRun, true);
    assert.equal(c.testRecipient, undefined);
    assert.deepEqual(c.allowlist, []);
    assert.throws(() => loadSenderConfig({ DIGEST_DRY_RUN: '0', RESEND_API_KEY: '' } as NodeJS.ProcessEnv), /RESEND_API_KEY/);
  });

  // GitHub passes an unset `vars.X` as "". `??` does not catch "", so an unset
  // DIGEST_LIMIT is a cap of 0 and an unset DIGEST_FROM is an empty From.
  // The repo has both set today (run 52413060323 log), so this is latent.
  it('an unset DIGEST_LIMIT / DIGEST_FROM repo var falls back to the defaults', () => {
    const c = loadSenderConfig({ DIGEST_DRY_RUN: '1', DIGEST_LIMIT: '', DIGEST_FROM: '' } as NodeJS.ProcessEnv);
    assert.equal(c.limit, 50);
    assert.match(c.from, /@calgarywatch\.ca/);
  });

  it('a dry-run send makes no network call', async () => {
    const real = globalThis.fetch;
    let called = 0;
    globalThis.fetch = (async () => { called++; throw new Error('network'); }) as typeof fetch;
    try {
      const c = loadSenderConfig({ DIGEST_DRY_RUN: '1' } as NodeJS.ProcessEnv);
      const r = await sendDigestEmail({ to: 'a@example.com', subject: 's', html: '<p>x</p>', text: 'x' }, c);
      assert.deepEqual(r, { ok: true, skipped: true });
      assert.equal(called, 0);
    } finally {
      globalThis.fetch = real;
    }
  });

  for (const s of SENDERS) {
    it(`${s.runs} with DIGEST_DRY_RUN=1 and no credentials: module graph loads, branding passes, stops at Firebase`, () => {
      const env = {
        PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', DIGEST_DRY_RUN: '1',
        DIGEST_SENDER_NAME: 'Calgary Watch', DIGEST_MAILING_ADDRESS: '4825 Mount Royal Gate SW, Calgary, AB T3E 6K6',
        DIGEST_SUPPORT_EMAIL: 'hello@example.com', FIREBASE_SERVICE_ACCOUNT: '', RESEND_API_KEY: '',
      };
      const res = spawnSync(process.execPath, ['--import', 'tsx', join(root, s.runs)], { cwd: root, encoding: 'utf8', env, timeout: 60_000 });
      assert.notEqual(res.status, 0);
      assert.match(res.stderr + res.stdout, /FIREBASE_SERVICE_ACCOUNT|service account|credential/i);
      assert.doesNotMatch(res.stderr, /Cannot find module|ERR_MODULE_NOT_FOUND|SyntaxError|is not exported/);
    });
  }
});
