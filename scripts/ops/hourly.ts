// Every hour: publish approved posts that are due, pick up briefs and redrafts
// the reviewer asked for, match replies from businesses, and send approved emails.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './lib/brand';
import { hasFirebase, opsDb } from './lib/firebase';
import type { DiscoveryIndex } from './lib/posts';
import { queueDrafts } from './jobs/drafts';
import { resolveDoubleBookings, autoApprove, correctPosts, crosspostFacebook, publishDue, redraftAndBriefs } from './jobs/posts';
import { sendApproved, syncReplies } from './jobs/outreach';
import { isClaudeUnavailable } from './lib/claude';
import { isOutlookBusy } from './lib/outlook';
import { exitForQuota, isQuotaExhausted } from '../lib/quota';
import { flushUsage } from './jobs/usage';
import { publishFromBackup, reconcileBackup, saveBackup } from './jobs/publishBackup';

const log = (m: string) => console.log(`[ops:hourly] ${m}`);
if (!hasFirebase()) {
  log('FIREBASE_SERVICE_ACCOUNT is required.');
  process.exit(1);
}
const db = opsDb();
const now = Date.now();
let failed = false;
let quota = false;
async function step(name: string, run: () => Promise<unknown>) {
  // Once the quota is gone every later step would fail the same way.
  if (quota) return;
  try { await run(); } catch (e) {
    if (isQuotaExhausted(e)) { quota = true; log(`${name}: Firestore quota exhausted; stopping this run.`); return; }
    if (isOutlookBusy(e)) { log(`${name}: Outlook busy (${e instanceof Error ? e.message : e}); the next run catches up.`); return; }
    if (isClaudeUnavailable(e)) { log(`${name}: skipped, Claude unavailable (the daily health check emails the fix).`); return; }
    failed = true; log(`${name} failed: ${e instanceof Error ? e.stack ?? e.message : e}`);
  }
}

// The listings: corrections below check posts against them; suggested replies only offer a claim for a real, unclaimed one.
const index = await readFile(join(ROOT, 'src', 'generated', 'discovery-index.json'), 'utf8').then(t => JSON.parse(t) as DiscoveryIndex).catch(() => undefined);
// Before anything publishes: posts the backup sent while the quota was out are marked published.
await step('publish backup check', () => reconcileBackup(db, now, log));
// A listing that was cancelled or moved fixes its posts on its own: queued ones are rebuilt, live ones get an update comment.
if (index) await step('corrections', () => correctPosts(db, index, now, log));
await step('queue drafts', () => queueDrafts(db, now, log));
await step('auto-approve', () => autoApprove(db, now, log));
await step('one post per slot', () => resolveDoubleBookings(db, now, log));
await step('publish', () => publishDue(db, now, log));
await step('facebook', () => crosspostFacebook(db, now, log));
await step('publish backup', () => saveBackup(db, now, log));
await step('redrafts and briefs', () => redraftAndBriefs(db, now, log));
await step('replies', () => syncReplies(db, now, log, index));
await step('send', () => sendApproved(db, now, log));
// Firestore's free quota is gone for the day: publish what is due from the copy in HQ.
if (quota) await publishFromBackup(now, log).catch(e => { failed = true; log(`publish backup failed: ${e instanceof Error ? e.message : e}`); });
await flushUsage(db, now, 'hourly', log).catch(e => log(`usage not recorded: ${e instanceof Error ? e.message : e}`));
if (failed) process.exitCode = 1;
else if (quota) exitForQuota('Operations hourly');
