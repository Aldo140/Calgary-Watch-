// Preload for tests/email-v4-e2e.test.ts. Loaded after tsx:
//   node --import tsx --import ./preload.mjs scripts/digest/weekly.ts
// - firebase-admin -> in-memory fake (hooks.mjs / fake-firebase.mjs)
// - the clock is frozen at E2E_NOW
// - fetch never reaches the network: Resend is captured, ECCC and the City
//   geocoder are served from fixtures, anything else is refused
// - on exit, the Firestore state, captured emails and pushes go to E2E_OUT
import { register } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';

register(new URL('./hooks.mjs', import.meta.url));

const env = process.env;
const seed = JSON.parse(readFileSync(env.E2E_STATE_IN, 'utf8'));
globalThis.__E2E = { db: seed.db ?? {}, emails: [], pushes: [], fetches: [], ops: [] };

const NOW = Number(env.E2E_NOW);
if (!Number.isFinite(NOW)) throw new Error('E2E_NOW missing');
const RealDate = Date;
class FakeDate extends RealDate {
  constructor(...args) { if (args.length === 0) super(NOW); else super(...args); }
  static now() { return NOW; }
}
globalThis.Date = FakeDate;

const wx = env.E2E_WX ? JSON.parse(readFileSync(env.E2E_WX, 'utf8')) : null; // { citypage, alerts } or null = outage
const geocode = env.E2E_GEOCODE ? JSON.parse(env.E2E_GEOCODE) : {};
const resendFail = new Set((env.E2E_RESEND_FAIL ?? '').split(',').filter(Boolean));
let n = 0;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  const host = new URL(url).host;
  globalThis.__E2E.fetches.push({ host, method: init.method ?? 'GET' });
  if (host === 'api.resend.com') {
    const body = JSON.parse(init.body);
    if (resendFail.has(body.to[0])) return json(422, { message: 'rejected by fake' });
    globalThis.__E2E.emails.push({ ...body, attachments: (body.attachments ?? []).map((a) => a.content_id) });
    return json(200, { id: `re_${++n}` });
  }
  if (host === 'api.weather.gc.ca' || host === 'dd.weather.gc.ca') {
    if (!wx) return json(404, { message: 'outage' });
    if (url.includes('citypageweather')) return json(200, wx.citypage);
    if (url.includes('weather-alerts')) return json(200, wx.alerts ?? { type: 'FeatureCollection', features: [] });
    return json(404, {});
  }
  if (host === 'data.calgary.ca') {
    const q = decodeURIComponent(new URL(url).search);
    const hit = Object.entries(geocode).find(([addr]) => q.includes(`address=${addr}`));
    return json(200, hit ? [{ latitude: String(hit[1].lat), longitude: String(hit[1].lng) }] : []);
  }
  throw new Error(`e2e harness: refused network call to ${host}`);
};

process.on('exit', () => {
  const { db, emails, pushes, fetches } = globalThis.__E2E;
  writeFileSync(env.E2E_OUT, JSON.stringify({ db, emails, pushes, fetches, exitCode: process.exitCode ?? 0 }));
});
