import { calgaryDateTimeFormat } from '../../src/lib/calgaryTz';
// Results report for a paid CalgaryWatch Feature (the $99 holiday push), in
// Markdown, ready to share with the business:
//
//   npx tsx scripts/ops/feature-report.ts comedy-cave [--since 2026-12-07]
//
// Counts only what the site records: page_views of the feature page, the
// business's /local profile, its holiday listings and the Gift Guide, plus the
// feature_* product_events (card shown/tapped, outbound taps to tickets and
// the business's site). It cannot see ticket sales or attendance and never
// claims either. Cost: one read per matching document (a few hundred at most).

import { appendFile, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { opsDb } from './lib/firebase';
import { featureBySlug, featurePath } from '../../src/lib/features';
import inventory from '../../src/content/editorial-inventory.json';
import { GIFT_GUIDE_PATH, GIFT_PICKS } from '../../src/content/giftGuide';

const require = createRequire(import.meta.url);
const { normalizeRecord } = require('../../functions/discovery-domain.cjs');

const slug = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'comedy-cave';
const sinceArg = (() => { const i = process.argv.indexOf('--since'); return i > -1 ? process.argv[i + 1] : undefined; })();
const found = featureBySlug(slug);
if (!found) throw new Error(`No feature called "${slug}"`);
const feature = found;
const since = Date.parse(sinceArg ?? feature.promo.from);

const day = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', month: 'short', day: 'numeric' });
const count = <T,>(rows: T[], key: (r: T) => string) => {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const table = (head: [string, string], rows: [string, number][]) =>
  rows.length ? [`| ${head[0]} | ${head[1]} |`, '| --- | ---: |', ...rows.map(([k, v]) => `| ${k || '(none)'} | ${v} |`)].join('\n') : '_None yet._';
const uniq = (xs: (string | undefined)[]) => new Set(xs.filter(Boolean)).size;

interface View { timestamp: number; path: string; referrer?: string; utm_source?: string; utm_campaign?: string; traffic_source?: string; sessionId?: string }
interface Ev { name: string; ts: number; at?: string; link?: string; sid?: string; code?: string; nudge?: string }

/** The pages that carry this business: feature, /local profile, its listings, and the Gift Guide if it has a pick. */
async function pages(): Promise<{ path: string; label: string }[]> {
  const out = [{ path: featurePath(feature), label: 'Holiday feature page' }];
  const profile = (inventory.entities as Array<{ id: string; kind: string; slug: string }>).find(e => e.id === feature.entityId);
  if (profile) out.push({ path: `/local/${profile.slug}`, label: 'CalgaryWatch profile' });
  const reviewed = JSON.parse(await readFile(new URL('../discovery/reviewed-sources.json', import.meta.url), 'utf8')) as Array<{ source: { id: string }; records: Array<{ id: string; input: { title: string } }> }>;
  for (const batch of reviewed.filter(b => feature.relatedSourceIds.includes(b.source.id))) {
    for (const r of batch.records) {
      const { entity } = normalizeRecord(r.input, batch.source, r.id);
      out.push({ path: `/events/${entity.slug}`, label: `Listing: ${r.input.title}` });
    }
  }
  if (GIFT_PICKS.some(p => p.id === feature.slug && p.ready)) out.push({ path: GIFT_GUIDE_PATH, label: 'Gift Guide (whole page, all gifts)' });
  return out;
}

async function main() {
  const db = opsDb();
  const tracked = await pages();
  const label = new Map(tracked.map(p => [p.path, p.label]));
  const chunks: string[][] = [];
  for (let i = 0; i < tracked.length; i += 30) chunks.push(tracked.slice(i, i + 30).map(p => p.path));
  const [viewSnaps, evSnap] = await Promise.all([
    Promise.all(chunks.map(c => db.collection('page_views').where('path', 'in', c).get())),
    db.collection('product_events').where('feature', '==', slug).get(),
  ]);
  const views = viewSnaps.flatMap(s => s.docs.map(d => d.data() as View)).filter(v => v.timestamp >= since);
  const own = views.filter(v => v.path !== GIFT_GUIDE_PATH);
  const featureViews = views.filter(v => v.path === featurePath(feature));
  const events = evSnap.docs.map(d => d.data() as Ev).filter(e => e.ts >= since);
  const of = (name: string) => events.filter(e => e.name === name);
  const linkClicks = of('feature_link_click');
  const cardClicks = of('feature_card_click');
  const cardSeen = of('feature_card_seen');
  const perkClaims = of('feature_perk_claim');
  const perkOpens = of('feature_perk_open');
  const liveTaps = linkClicks.filter(e => e.link === 'live-pill').length + cardClicks.filter(e => e.nudge).length;

  const lines = [
    `# ${feature.name}: CalgaryWatch holiday push report`,
    '',
    `Feature: https://calgarywatch.ca${featurePath(feature)}  `,
    `Period: ${day.format(new Date(since))} to ${day.format(new Date())} (Calgary time)`,
    '',
    '## At a glance',
    '',
    `- **${own.length}** views of ${feature.name} pages on CalgaryWatch (feature, profile and show listings) from **${uniq(own.map(v => v.sessionId))}** browser sessions`,
    `- **${featureViews.length}** of those on the holiday feature page itself`,
    `- **${cardSeen.length}** times the Featured card was shown around the site, and **${cardClicks.length}** taps on it`,
    `- **${linkClicks.length}** taps out to tickets, the website, phone or socials, from **${uniq(linkClicks.map(e => e.sid))}** sessions`,
    ...(liveTaps ? [`- **${liveTaps}** of the taps came from the live "on now / next class" countdown`] : []),
    ...(perkClaims.length || perkOpens.length ? [`- **${perkClaims.length}** reader perk passes claimed (each has its own CW- code to match at the counter), opened again **${perkOpens.length}** times`] : []),
    '',
    '## Views by page',
    '',
    table(['Page', 'Views'], count(views, v => label.get(v.path) ?? v.path)),
    '',
    '## Taps out, by link',
    '',
    table(['Link', 'Taps'], count(linkClicks, e => [e.link, e.at].filter(Boolean).join(' · '))),
    '',
    ...(perkClaims.length ? ['## Perk passes claimed', '', table(['Day', 'Passes'], count(perkClaims, e => day.format(new Date(e.ts)))), '', `Codes: ${perkClaims.map(e => e.code).filter(Boolean).join(', ')}`, ''] : []),
    '## Featured card',
    '',
    table(['Placement (shown)', 'Times'], count(cardSeen, e => e.at ?? '')),
    '',
    table(['Placement (tapped)', 'Taps'], count(cardClicks, e => e.at ?? '')),
    '',
    '## Where readers came from',
    '',
    table(['Source', 'Views'], count(own, v => v.traffic_source ?? 'direct')),
    '',
    table(['Campaign tag', 'Views'], count(own.filter(v => v.utm_campaign || v.utm_source), v => [v.utm_source, v.utm_campaign].filter(Boolean).join(' / '))),
    '',
    '## Views by day',
    '',
    table(['Day', 'Views'], count(own, v => day.format(new Date(v.timestamp))).sort((a, b) => Date.parse(`${a[0]} 2026`) - Date.parse(`${b[0]} 2026`))),
    '',
    '---',
    'What this measures: page views, card impressions and link taps recorded by CalgaryWatch itself. A session is one browser tab. It does not measure ticket sales or attendance; people who tapped through may have bought elsewhere or not at all. Gift Guide views count the whole guide, not just this gift. Visitors who block storage or scripts are not counted.',
  ];
  const md = lines.join('\n');
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
}

main().catch(error => { console.error(error); process.exit(1); });
