// What uses up the Firestore free quota (50,000 reads a day). Prints reads and
// writes per 15 minutes from Cloud Monitoring for the last two days, so spikes
// line up with the workflow runs that caused them, and how many documents each
// top-level collection holds (a full read of a collection costs that many).
// It also prints each day's peak live connections and snapshot listeners and
// how many security-rule evaluations were allowed, denied or errored: a jump in
// denials after a deploy means a client query no longer matches the rules.
//
// Monitoring doesn't count against the quota; the collection counts cost one
// read per 1,000 documents and are skipped when the quota is already out.

import { GoogleAuth } from 'google-auth-library';
import { opsDb } from './lib/firebase';
import { isQuotaExhausted } from '../lib/quota';

const STEP = 15 * 60;
const json = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!json) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set');
const credentials = JSON.parse(json) as { project_id: string };
const project = process.env.VITE_FIREBASE_PROJECT_ID || credentials.project_id;

async function series(metric: string, aligner = 'ALIGN_SUM', groupBy = 'metric.label.type', reducer = 'REDUCE_SUM'): Promise<Map<number, Record<string, number>>> {
  const auth = new GoogleAuth({ credentials, scopes: ['https://www.googleapis.com/auth/monitoring.read'] });
  const client = await auth.getClient();
  const end = new Date();
  const start = new Date(end.getTime() - 48 * 3_600_000);
  const params = new URLSearchParams({
    filter: `metric.type="${metric}"`,
    'interval.startTime': start.toISOString(),
    'interval.endTime': end.toISOString(),
    'aggregation.alignmentPeriod': `${STEP}s`,
    'aggregation.perSeriesAligner': aligner,
    'aggregation.crossSeriesReducer': reducer,
    'aggregation.groupByFields': groupBy,
  });
  const res = await client.request<{ timeSeries?: Array<{ metric: { labels?: Record<string, string> }; points: Array<{ interval: { endTime: string }; value: { int64Value?: string } }> }> }>({
    url: `https://monitoring.googleapis.com/v3/projects/${project}/timeSeries?${params}`,
  });
  const out = new Map<number, Record<string, number>>();
  for (const s of res.data.timeSeries ?? []) {
    const label = s.metric.labels?.[groupBy.split('.').pop()!] ?? 'all';
    for (const p of s.points) {
      // Reads and writes report a few seconds apart; snap to the step so they share a row.
      const t = Math.round(Date.parse(p.interval.endTime) / (STEP * 1000)) * STEP * 1000;
      const row = out.get(t) ?? {};
      row[label] = (row[label] ?? 0) + Number(p.value.int64Value ?? 0);
      out.set(t, row);
    }
  }
  return out;
}

async function timeline() {
  const [reads, writes] = await Promise.all([series('firestore.googleapis.com/document/read_count'), series('firestore.googleapis.com/document/write_count')]);
  const times = [...new Set([...reads.keys(), ...writes.keys()])].sort((a, b) => a - b);
  let day = '';
  let total = 0;
  let written = 0;
  console.log('Reads and writes per 15 minutes (UTC). The quota day starts at 07:00 UTC.');
  for (const t of times) {
    const d = new Date(t);
    const quotaDay = new Date(t - 7 * 3_600_000 - 1).toISOString().slice(0, 10);
    if (quotaDay !== day) {
      if (day) console.log(`  quota day ${day}: ${total} reads, ${written} writes`);
      day = quotaDay;
      total = 0;
      written = 0;
    }
    const r = reads.get(t) ?? {};
    const sum = Object.values(r).reduce((a, b) => a + b, 0);
    total += sum;
    const w = Object.values(writes.get(t) ?? {}).reduce((a, b) => a + b, 0);
    written += w;
    if (sum || w) console.log(`${d.toISOString().slice(5, 16)}  reads ${String(sum).padStart(6)} (${Object.entries(r).map(([k, v]) => `${k} ${v}`).join(', ')})  writes ${w}  running ${total}`);
  }
  if (day) console.log(`  quota day ${day}: ${total} reads, ${written} writes so far`);
}

/** Per quota day: peak open connections and listeners, and rule evaluations by result. */
async function realtime() {
  const quotaDay = (t: number) => new Date(t - 7 * 3_600_000 - 1).toISOString().slice(0, 10);
  const [connections, listeners, rules] = await Promise.all([
    series('firestore.googleapis.com/network/active_connections', 'ALIGN_MAX', 'resource.label.project_id'),
    series('firestore.googleapis.com/network/snapshot_listeners', 'ALIGN_MAX', 'resource.label.project_id'),
    series('firestore.googleapis.com/rules/evaluation_count', 'ALIGN_SUM', 'metric.label.result'),
  ]);
  const days = new Map<string, { connections: number; listeners: number; rules: Record<string, number> }>();
  const at = (t: number) => { const d = quotaDay(t); if (!days.has(d)) days.set(d, { connections: 0, listeners: 0, rules: {} }); return days.get(d)!; };
  const peak = (rows: Map<number, Record<string, number>>, key: 'connections' | 'listeners') => {
    for (const [t, r] of rows) { const row = at(t); row[key] = Math.max(row[key], ...Object.values(r)); }
  };
  peak(connections, 'connections');
  peak(listeners, 'listeners');
  for (const [t, r] of rules) for (const [k, v] of Object.entries(r)) { const row = at(t); row.rules[k] = (row.rules[k] ?? 0) + v; }
  console.log('\nLive connections, listeners and rule evaluations per quota day:');
  for (const [d, row] of [...days].sort()) {
    console.log(`  ${d}  peak connections ${row.connections}  peak listeners ${row.listeners}  rules ${Object.entries(row.rules).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`);
  }
}

async function collections() {
  const db = opsDb();
  const cols = await db.listCollections();
  const rows: Array<[string, number]> = [];
  for (const c of cols) rows.push([c.id, (await c.count().get()).data().count]);
  rows.sort((a, b) => b[1] - a[1]);
  console.log('\nDocuments per top-level collection:');
  for (const [id, n] of rows) console.log(`  ${String(n).padStart(7)}  ${id}`);
}

/**
 * Community Watch funnel per week (Mon, Calgary time), last 12 weeks: resident reports posted
 * (incidents a person wrote, not the ingest), and the report_* / watch_opened product events.
 * Counts only, never names or text: these logs are public. About 1,600 reads.
 */
async function watchFunnel() {
  const db = opsDb();
  const since = Date.now() - 12 * 7 * 86_400_000;
  const week = (ms: number) => {
    const d = new Date(ms - 6 * 3_600_000);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  };
  const rows = new Map<string, Record<string, number>>();
  const bump = (ms: number, key: string) => {
    if (!(ms >= since)) return;
    const w = week(ms);
    const row = rows.get(w) ?? {};
    row[key] = (row[key] ?? 0) + 1;
    rows.set(w, row);
  };
  const incidents = await db.collection('incidents').where('timestamp', '>=', since).select('authorUid', 'timestamp', 'source_type').get();
  for (const d of incidents.docs) {
    const x = d.data();
    if (x.authorUid && x.authorUid !== 'system' && !x.source_type) bump(Number(x.timestamp), 'resident_reports');
  }
  const names = ['watch_opened', 'report_viewed', 'report_gate', 'report_started', 'report_submitted'];
  const events = await db.collection('product_events').where('ts', '>=', since).select('name', 'ts').get();
  for (const d of events.docs) {
    const x = d.data();
    if (names.includes(x.name)) bump(Number(x.ts), x.name);
  }
  const views = db.collection('page_views');
  const organic: Array<[string, number]> = [];
  for (const path of ['/', '/community', '/map', '/calgary-neighbourhood-watch']) {
    organic.push([path, (await views.where('path', '==', path).where('traffic_source', '==', 'organic_search').count().get()).data().count]);
  }
  const cols = ['resident_reports', ...names];
  console.log('\nCommunity Watch funnel per week (Monday, Calgary):');
  console.log(`  week        ${cols.map(c => c.padStart(17)).join('')}`);
  for (const [w, row] of [...rows].sort()) console.log(`  ${w}  ${cols.map(c => String(row[c] ?? 0).padStart(17)).join('')}`);
  console.log('\nOrganic-search page views, all time:');
  for (const [path, n] of organic) console.log(`  ${String(n).padStart(7)}  ${path}`);
}


// Page views per Calgary day for the last 14 days, by traffic source, with
// sessions and the busiest paths each week. Explains a week-over-week swing:
// was it one source, one path, or a few sessions with very many views?
async function traffic(): Promise<void> {
  const since = Date.now() - 14 * 86_400_000;
  const snap = await opsDb().collection('page_views').where('timestamp', '>=', since).select('timestamp', 'path', 'traffic_source', 'sessionId').get();
  const day = (t: number) => new Date(t - 6 * 3_600_000).toISOString().slice(0, 10);
  const byDay = new Map<string, Record<string, number>>();
  const sessionsByDay = new Map<string, Set<string>>();
  const perSession = new Map<string, number>();
  const pathsByWeek = [new Map<string, number>(), new Map<string, number>()];
  const weekCut = Date.now() - 7 * 86_400_000;
  for (const d of snap.docs) {
    const x = d.data() as { timestamp: number; path?: string; traffic_source?: string; sessionId?: string };
    const k = day(Number(x.timestamp));
    const row = byDay.get(k) ?? {}; const src = x.traffic_source || 'unknown';
    row[src] = (row[src] ?? 0) + 1; row.total = (row.total ?? 0) + 1; byDay.set(k, row);
    if (x.sessionId) { (sessionsByDay.get(k) ?? sessionsByDay.set(k, new Set()).get(k)!).add(x.sessionId); perSession.set(x.sessionId, (perSession.get(x.sessionId) ?? 0) + 1); }
    const w = Number(x.timestamp) >= weekCut ? 1 : 0;
    const path = (x.path ?? '').replace(/\/(claim|local|events|markets)\/.*/, '/$1/*');
    pathsByWeek[w].set(path, (pathsByWeek[w].get(path) ?? 0) + 1);
  }
  const srcs = ['direct', 'organic_search', 'referral', 'social', 'email', 'campaign', 'ai_referral', 'unknown'];
  console.log('\nPage views per Calgary day (last 14 days):');
  console.log(`  day         ${['total', 'sessions', ...srcs].map(c => c.padStart(15)).join('')}`);
  for (const [k, row] of [...byDay].sort()) console.log(`  ${k}  ${[row.total ?? 0, sessionsByDay.get(k)?.size ?? 0, ...srcs.map(s => row[s] ?? 0)].map(n => String(n).padStart(15)).join('')}`);
  const heavy = [...perSession.values()].filter(n => n >= 30);
  console.log(`\nSessions with 30+ views in 14 days: ${heavy.length} (${heavy.reduce((a, b) => a + b, 0)} views). Top: ${[...perSession.values()].sort((a, b) => b - a).slice(0, 10).join(', ')}`);
  for (const [i, label] of [[0, 'previous 7 days'], [1, 'last 7 days']] as const) {
    console.log(`\nTop paths, ${label}:`);
    for (const [p, n] of [...pathsByWeek[i]].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(`  ${String(n).padStart(6)}  ${p}`);
  }
}

try { await traffic(); } catch (e) { console.log(isQuotaExhausted(e) ? 'Traffic skipped: quota exhausted.' : `Traffic failed: ${String(e).slice(0, 300)}`); }
try { await timeline(); } catch (e) { console.log(`Monitoring unavailable: ${String((e as Error).message ?? e).slice(0, 300)}`); }
try { await realtime(); } catch (e) { console.log(`Realtime metrics unavailable: ${String((e as Error).message ?? e).slice(0, 300)}`); }
try { await watchFunnel(); } catch (e) { console.log(isQuotaExhausted(e) ? 'Watch funnel skipped: quota exhausted.' : `Watch funnel failed: ${String(e).slice(0, 300)}`); }
try { await collections(); } catch (e) { console.log(isQuotaExhausted(e) ? 'Collection counts skipped: quota exhausted.' : `Collection counts failed: ${String(e).slice(0, 300)}`); }
