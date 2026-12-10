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
    `### Hosts in the automated partner-outreach pipeline (${hosts.size})`,
    '',
    [...hosts.entries()].sort().map(([h, s]) => `${h} ${s}`).join('\n') || '_none_',
    '',
  ].join('\n');
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md + '\n');
}

main().catch(e => { console.error(e); process.exit(1); });
