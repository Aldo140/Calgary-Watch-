// Real traffic numbers for outreach copy, plus the hosts already in the
// automated partner-outreach pipeline (so hand-written batches can skip them):
//
//   npx tsx scripts/ops/site-stats.ts
//
// Uses count() aggregations for page views and members (cheap: ~1 read per
// 1,000 documents counted) and reads partner_leads once for its hosts.
// Writes Markdown to the run summary when GITHUB_STEP_SUMMARY is set.

import { appendFile } from 'node:fs/promises';
import { opsDb, COLLECTIONS } from './lib/firebase';
import { canonicalNeighborhood, looksLikeStreetAddress } from '../../src/lib/homeArea';

const DAY = 86_400_000;

async function main() {
  const db = opsDb();
  const now = Date.now();
  const views = (from: number, to: number) =>
    db.collection('page_views').where('timestamp', '>=', from).where('timestamp', '<', to).count().get().then(s => s.data().count);
  const [last7, prev7, last30, members] = await Promise.all([
    views(now - 7 * DAY, now),
    views(now - 14 * DAY, now - 7 * DAY),
    views(now - 30 * DAY, now),
    db.collection('users').count().get().then(s => s.data().count),
  ]);
  const change = prev7 ? Math.round(((last7 - prev7) / prev7) * 100) : null;

  const leads = await db.collection(COLLECTIONS.leads).select('contactEmail', 'website', 'status').get();
  const hosts = new Map<string, string>();
  for (const d of leads.docs) {
    const email = String(d.get('contactEmail') ?? '').toLowerCase();
    const site = String(d.get('website') ?? '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
    const host = email.includes('@') ? email.split('@')[1] : site;
    if (host) hosts.set(host, String(d.get('status') ?? ''));
  }


  // Audience profile for "tell me about your reach" replies: where visits come
  // from, what they read, what members told us they're into, and what people
  // search. Names and addresses never leave this script; only counts do.
  const recent = await db.collection('page_views').where('timestamp', '>=', now - 30 * DAY).select('path', 'traffic_source', 'sessionId').get();
  const bySource = new Map<string, number>(); const bySection = new Map<string, number>(); const sessions = new Set<string>();
  for (const d of recent.docs) {
    const src = String(d.get('traffic_source') || 'direct'); bySource.set(src, (bySource.get(src) ?? 0) + 1);
    const path = String(d.get('path') || '/'); const sec = '/' + (path.split('/')[1] || '');
    bySection.set(sec, (bySection.get(sec) ?? 0) + 1);
    const sid = d.get('sessionId'); if (sid) sessions.add(String(sid));
  }
  const users = await db.collection('users').select('neighborhood', 'inferredNeighborhood', 'eventInterests', 'eventsDigestOptIn', 'weeklyDigestOptIn').get();
  const interests = new Map<string, number>(); const areas = new Map<string, number>();
  let withArea = 0, withInterests = 0, thursday = 0, monday = 0;
  for (const d of users.docs) {
    const list = Array.isArray(d.get('eventInterests')) ? (d.get('eventInterests') as unknown[]).map(String) : [];
    if (list.length) withInterests += 1;
    for (const i of new Set(list)) interests.set(i, (interests.get(i) ?? 0) + 1);
    if (d.get('eventsDigestOptIn') === true) thursday += 1;
    if (d.get('weeklyDigestOptIn') === true) monday += 1;
    const raw = String(d.get('neighborhood') || d.get('inferredNeighborhood') || '').trim();
    if (raw && !looksLikeStreetAddress(raw)) { withArea += 1; const a = canonicalNeighborhood(raw) || raw; areas.set(a, (areas.get(a) ?? 0) + 1); }
  }
  const searches = await db.collection('search_demand').where('ts', '>=', now - 90 * DAY).select('q').get();
  const terms = new Map<string, number>();
  for (const d of searches.docs) { const q = String(d.get('q') || ''); terms.set(q, (terms.get(q) ?? 0) + 1); }
  const top = (m: Map<string, number>, n: number) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
  const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : 'n/a');
  const danceRe = /danc|line ?danc|two ?step|swing|salsa|country|ballroom|bachata|tango|stampede/;
  const audienceMd = [
    '### Audience (last 30 days unless noted)',
    '',
    `Page views: ${recent.size}; visits (tab sessions): ${sessions.size}.`,
    '',
    '| Traffic source | Views | Share |', '| --- | ---: | ---: |',
    ...top(bySource, 10).map(([k, v]) => `| ${k} | ${v} | ${pct(v, recent.size)} |`),
    '',
    '| Section | Views | Share |', '| --- | ---: | ---: |',
    ...top(bySection, 12).map(([k, v]) => `| ${k} | ${v} | ${pct(v, recent.size)} |`),
    '',
    `Members: ${users.size}; picked event interests: ${withInterests}; saved a home area: ${withArea}; Thursday event picks email: ${thursday}; Monday brief: ${monday}.`,
    '',
    '| Member interest | Members |', '| --- | ---: |',
    ...top(interests, 12).map(([k, v]) => `| ${k} | ${v} |`),
    '',
    '| Home area (top 15) | Members |', '| --- | ---: |',
    ...top(areas, 15).map(([k, v]) => `| ${k} | ${v} |`),
    '',
    `Site searches, last 90 days: ${searches.size}. Dance-related:`,
    '',
    ...(top(new Map([...terms].filter(([q]) => danceRe.test(q))), 20).map(([q, v]) => `- ${q} (${v})`)),
    '',
    'Top searches (90 days):', '',
    ...top(terms, 20).map(([q, v]) => `- ${q} (${v})`),
    '',
  ].join('\n');

  const md = [
    `## CalgaryWatch site stats (${new Date(now).toISOString().slice(0, 16)}Z)`,
    '',
    '| Measure | Value |',
    '| --- | ---: |',
    `| Page views, last 7 days | ${last7} |`,
    `| Page views, the 7 days before | ${prev7} |`,
    `| Week-over-week change | ${change === null ? 'n/a' : `${change > 0 ? '+' : ''}${change}%`} |`,
    `| Page views, last 30 days | ${last30} |`,
    `| Member accounts (all time) | ${members} |`,
    '',
    audienceMd,
    `### Hosts in the automated partner-outreach pipeline (${hosts.size})`,
    '',
    [...hosts.entries()].sort().map(([h, s]) => `${h} ${s}`).join('\n') || '_none_',
    '',
  ].join('\n');
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md + '\n');
}

main().catch(e => { console.error(e); process.exit(1); });
