// Warm Arctos list: CalgaryWatch businesses that already engaged with us
// (approved listing claim, or a partner lead marked replied/interested/partner),
// with the real page views their /local profile got since a date.
//
//   npx tsx scripts/ops/warm-list.ts [--since 2026-12-01]
//
// Prints business names, profile paths, website hosts and view counts only.
// No emails or people's names: the repo is public, so the run summary is too.
// Cost: one read per approved claim, per partner lead, and per profile page
// view (a few thousand at most).

import { appendFile } from 'node:fs/promises';
import { opsDb, COLLECTIONS } from './lib/firebase';
import inventory from '../../src/content/editorial-inventory.json';

const sinceArg = (() => { const i = process.argv.indexOf('--since'); return i > -1 ? process.argv[i + 1] : undefined; })();
const since = Date.parse(sinceArg ?? '2026-12-01T00:00:00-07:00');
const host = (u?: string) => String(u ?? '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').split(/[/?#]/)[0];

type Entity = { id: string; kind: string; slug: string; title: string; website?: string; email?: string; categories?: string[] };
const entities = (inventory.entities as Entity[]).filter(e => e.kind === 'business');

async function main() {
  const db = opsDb();
  const [claims, leads] = await Promise.all([
    db.collection('listing_claims').where('status', '==', 'approved').get(),
    db.collection(COLLECTIONS.leads).select('website', 'contactEmail', 'status', 'businessName').get(),
  ]);
  const claimed = new Set(claims.docs.map(d => String(d.get('entityId'))));
  const leadStatus = new Map<string, string>();
  for (const d of leads.docs) {
    const s = String(d.get('status') ?? '');
    if (!['replied', 'interested', 'partner'].includes(s)) continue;
    const email = String(d.get('contactEmail') ?? '').toLowerCase();
    const h = host(String(d.get('website') ?? '')) || (email.includes('@') ? email.split('@')[1] : '');
    if (h) leadStatus.set(h, s);
  }
  const warm = entities.filter(e => claimed.has(e.id) || leadStatus.has(host(e.website)) || (e.email && leadStatus.has(e.email.split('@')[1]?.toLowerCase())));

  const paths = warm.map(e => `/local/${e.slug}`);
  const views = new Map<string, number>();
  for (let i = 0; i < paths.length; i += 30) {
    const snap = await db.collection('page_views').where('path', 'in', paths.slice(i, i + 30)).get();
    for (const d of snap.docs) {
      if (Number(d.get('timestamp')) < since) continue;
      const p = String(d.get('path'));
      views.set(p, (views.get(p) ?? 0) + 1);
    }
  }
  const rows = warm
    .map(e => ({ e, v: views.get(`/local/${e.slug}`) ?? 0, why: claimed.has(e.id) ? 'claimed' : `lead:${leadStatus.get(host(e.website)) ?? 'match'}` }))
    .sort((a, b) => b.v - a.v);
  const lines = [
    `# Warm CalgaryWatch businesses (profile views since ${new Date(since).toISOString().slice(0, 10)})`,
    '',
    `${rows.length} businesses: ${rows.filter(r => r.why === 'claimed').length} claimed, ${rows.filter(r => r.why !== 'claimed').length} engaged leads. Approved claims in total: ${claimed.size}.`,
    '',
    '| Business | Profile | Website | Why | Views |',
    '| --- | --- | --- | --- | ---: |',
    ...rows.map(({ e, v, why }) => `| ${e.title.replace(/\|/g, '/')} | /local/${e.slug} | ${host(e.website) || '-'} | ${why} | ${v} |`),
  ];
  const md = lines.join('\n');
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md + '\n');
}

main().catch(err => { console.error(err); process.exit(1); });
