// Read-only: every @calgarydaily post from the last N days (default 45) with
// its Instagram numbers, newest first, from ops_health/account_history (which
// ops-daily fills). Used to see which of our recent reels worked.
//
//   npx tsx scripts/ops/reel-report.ts [days]

import { appendFile } from 'node:fs/promises';
import { opsDb, COLLECTIONS } from './lib/firebase';
import type { AccountHistory } from '../../src/types/ops';

const DAY = 86_400_000;
const days = Number(process.argv[2] ?? 45) || 45;
const doc = (await opsDb().collection(COLLECTIONS.health).doc('account_history').get()).data() as AccountHistory | undefined;
if (!doc) { console.log('no account_history yet'); process.exit(0); }
const since = Date.now() - days * DAY;
const rows = doc.rows.filter(r => r.timestamp >= since).sort((a, b) => b.timestamp - a.timestamp);
const day = (ms: number) => new Date(ms - 6 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');
const lines = rows.map(r => [day(r.timestamp), r.format, r.repost ? 'repost' : 'original', r.views ?? '-', r.reach ?? '-', r.likes, r.comments, r.saves ?? '-', r.shares ?? '-', r.permalink, r.caption.replace(/\s+/g, ' ').slice(0, 90)].join(' | '));
const head = `updated ${day(doc.updatedAt)} MT · ${rows.length} posts in ${days} days\nwhen (MT) | format | origin | views | reach | likes | comments | saves | shares | link | caption`;
console.log(head + '\n' + lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, '```\n' + head + '\n' + lines.join('\n') + '\n```\n');
