/**
 * Calgary Watch — highway conditions snapshot (live_data/highways)
 *
 *   npx tsx scripts/ingest/highways.ts
 *
 * Reads 511 Alberta's winter road conditions, traffic events and road weather
 * stations (3 calls; the API allows 10 a minute), matches them to the routes
 * in src/lib/highways.ts and publishes one public document the /highways page
 * and the /search answer read. The browser never calls 511.
 *
 * Failure policy, as for ENMAX: a failed read never publishes "no problems".
 * The previous snapshot stays, and the page says how old it is.
 */

import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { HIGHWAYS_COLLECTION, HIGHWAYS_DOC_ID } from '../../src/lib/highways.js';
import { buildHighwaysSnapshot } from './highways-build.js';

const BASE = 'https://511.alberta.ca/api';
const UA = 'CalgaryWatch/1.0 (community road conditions page)';

async function get511(path: string, key: string): Promise<Record<string, unknown>[]> {
  const url = new URL(`${BASE}/${path}`);
  url.searchParams.set('format', 'json');
  url.searchParams.set('lang', 'en');
  url.searchParams.set('key', key);
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`511 ${path} returned HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error(`511 ${path} returned ${typeof data}, not a list`);
  return data as Record<string, unknown>[];
}

async function run(): Promise<void> {
  const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!sa) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set.');
  if (!getApps().length) initializeApp({ credential: cert(JSON.parse(sa)) });
  const db = getFirestore();
  const ref = db.collection(HIGHWAYS_COLLECTION).doc(HIGHWAYS_DOC_ID);
  const key = process.env.ALBERTA_511_API_KEY?.trim();

  if (!key) {
    // Tell the page why it has nothing, without wiping an older good snapshot's data.
    await ref.set({ status: 'no_key', checkedAt: Date.now() }, { merge: true });
    console.log('[highways] Skipped: ALBERTA_511_API_KEY is not configured.');
    return;
  }

  let winterRoads, events, weather;
  try {
    winterRoads = await get511('v3/get/winterroads', key);
    events = await get511('v2/get/event', key);
    // Temperatures are a nice-to-have: a failed station read never blocks the roads.
    weather = await get511('v2/get/weatherstations', key).catch(error => {
      console.warn('[highways] Weather stations failed, publishing without them:', error instanceof Error ? error.message : error);
      return [];
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await ref.set({ status: 'error', checkedAt: Date.now(), error: message.slice(0, 200) }, { merge: true });
    console.error('[highways] 511 read failed, keeping the previous snapshot:', message);
    process.exitCode = 1;
    return;
  }

  const corridors = buildHighwaysSnapshot({ winterRoads, events, weather });
  const now = Date.now();
  await ref.set({ status: 'ok', updatedAt: now, checkedAt: now, source: '511 Alberta', error: null, corridors });

  // Counts only: road names and conditions are public, but keep logs short.
  console.log(`[highways] Read ${winterRoads.length} road reports, ${events.length} events, ${weather.length} stations.`);
  for (const [id, c] of Object.entries(corridors)) {
    console.log(`[highways] ${id}: level ${c.level}, ${c.segments.length} segments, ${c.events.length} events, ${c.weather.length} stations`);
  }
  if (!Object.values(corridors).some(c => c.segments.length)) {
    const names = [...new Set(winterRoads.map(r => String(r.RoadwayName ?? '')).filter(Boolean))].slice(0, 20);
    console.warn('[highways] No winter road report matched any route. Sample 511 RoadwayName values:', names.join(' | '));
  }
}

run().catch(error => {
  console.error('[highways] Fatal:', error);
  process.exit(1);
});
