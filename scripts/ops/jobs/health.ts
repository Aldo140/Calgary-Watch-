// Daily health check and the morning summary email to the founder.

import { feedProblems, type FeedHealth } from '../../ingest/freshness';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { OpsHealth, OpsPerformance, OpsPost, PartnerLead } from '../../../src/types/ops';
import { BRANDS, brandKit } from '../lib/brand';
import { claudeStatus } from '../lib/claude';
import { COLLECTIONS } from '../lib/firebase';
import { moneyBrief } from './money';
import { igAccount, igToken, tokenExpiry } from '../lib/instagram';
import { currentToken, keepAlive } from './igTokens';
import { scoutConfigured } from './scout';
import { outlookConfigured } from '../lib/outlook';
import { happenings, type DiscoveryIndex } from '../lib/posts';
import { calgaryDate, calgaryMinutes } from '../lib/time';
import { calgaryDateTimeFormat } from '../../../src/lib/calgaryTz.js';

type Log = (m: string) => void;
type Item = OpsHealth['items'][number];
const DAY = 86_400_000;

const FEED_NAMES: Record<string, string> = {
  calgary_311: '311 requests', calgary_police_news: 'police news', environment_canada: 'weather alerts',
  alberta_emergency: 'Alberta emergency alerts', global_news: 'local news', enmax_outages: 'power outages',
  alberta_511: 'road events', aggregate_traffic_flow: 'traffic flow',
  discovery_ingest: 'events and listings import', discovery_publication: 'site catalogue publish',
};
const LIVE_FEEDS = new Set(['calgary_311', 'calgary_police_news', 'environment_canada', 'alberta_emergency', 'global_news', 'enmax_outages', 'alberta_511', 'aggregate_traffic_flow']);

/** One plain sentence per group instead of "calgary_311 has no recent successful publication; ...". */
export function feedSummary(problems: string[], feeds: ReadonlyMap<string, FeedHealth>, now: number): string {
  const ids = problems.map(p => p.split(' ')[0]);
  const errored = new Set(problems.filter(p => p.endsWith('reported an error')).map(p => p.split(' ')[0]));
  const age = (id: string) => {
    const at = feeds.get(id)?.lastSuccessAt;
    return at ? `${Math.round((now - at) / 3_600_000)} h ago` : 'never';
  };
  const names = (xs: string[]) => xs.map(id => `${FEED_NAMES[id] ?? id} (${errored.has(id) ? 'last run failed' : `updated ${age(id)}`})`).join(', ');
  const live = ids.filter(id => LIVE_FEEDS.has(id)), rest = ids.filter(id => !LIVE_FEEDS.has(id));
  const out: string[] = [];
  if (live.length) out.push(`The live crime map is behind: ${names(live)}. GitHub has been starting these jobs hours late; the HQ clock now starts them every 30 minutes. If this repeats tomorrow, open Actions → Ingest Live Data.`);
  if (rest.length) out.push(`Listings pipeline: ${names(rest)}. Events and listings still show; new ones wait for the next import.`);
  return out.join(' ');
}

async function sitemapCheck(): Promise<Item> {
  try {
    const xml = await (await fetch('https://calgarywatch.ca/sitemap.xml', { signal: AbortSignal.timeout(15_000) })).text();
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    const sample = urls.sort(() => Math.random() - 0.5).slice(0, 15);
    const broken: string[] = [];
    await Promise.all(sample.map(async u => {
      const r = await fetch(u, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(15_000) }).catch(() => null);
      if (!r || r.status >= 400) broken.push(`${u} (${r?.status ?? 'no response'})`);
    }));
    return { id: 'routes', label: 'Site pages', ok: !broken.length, detail: broken.length ? `Broken: ${broken.join(', ')}` : `${sample.length} of ${urls.length} sitemap pages checked, all load.` };
  } catch (e) {
    return { id: 'routes', label: 'Site pages', ok: false, detail: `Sitemap unreachable: ${e instanceof Error ? e.message : e}` };
  }
}

/** What a recurring failure means, so the digest says more than a workflow name. */
const KNOWN_FAILURES: Record<string, string> = {
  'HQ agent clock (email)': 'it reads the ArctosLaunchpad repository for HQ email jobs; if GitHub has disabled that repository, Operations and live feeds still run, but HQ email answers wait',
};

async function workflowCheck(): Promise<Item> {
  const repo = process.env.GITHUB_REPOSITORY, token = process.env.GITHUB_TOKEN;
  if (!repo || !token) return { id: 'workflows', label: 'Scheduled jobs', ok: true, detail: 'Not checked outside GitHub Actions.' };
  const since = new Date(Date.now() - DAY).toISOString();
  const r = await fetch(`https://api.github.com/repos/${repo}/actions/runs?status=failure&created=>=${since}&per_page=50`, { headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' } });
  const body: any = await r.json().catch(() => ({}));
  const byName = new Map<string, { n: number; url: string }>();
  for (const w of body.workflow_runs ?? []) {
    const seen = byName.get(w.name);
    byName.set(w.name, { n: (seen?.n ?? 0) + 1, url: seen?.url ?? w.html_url });
  }
  const detail = [...byName].map(([name, { n, url }]) => `${name} failed ${n === 1 ? 'once' : `${n} times`}${KNOWN_FAILURES[name] ? ` (${KNOWN_FAILURES[name]})` : ''}: ${url}`).join('; ');
  return { id: 'workflows', label: 'Scheduled jobs', ok: byName.size === 0, detail: byName.size ? `In the last 24h, ${detail}` : 'No failed runs in the last 24h.' };
}

export async function checkHealth(db: Firestore | null, index: DiscoveryIndex, now: number, log: Log): Promise<OpsHealth> {
  const items: Item[] = [];
  for (const brand of BRANDS) {
    const kit = brandKit(brand);
    if (!kit.confirmed) items.push({ id: `kit-${brand}`, label: `${kit.name} brand kit`, ok: false, detail: kit.confirmNote ?? 'Provisional.' });
    if (!igToken(brand)) { items.push({ id: `ig-${brand}`, label: `Instagram ${kit.name}`, ok: false, detail: 'Not connected yet.' }); continue; }
    try {
      // Instagram-login tokens are renewed here every day, so they never run out.
      const renewed = db ? await keepAlive(db, brand, now) : null;
      const token = (await currentToken(db, brand))!;
      const account = await igAccount(token, kit.handle);
      const exp = renewed ?? await tokenExpiry(token);
      const days = exp ? Math.floor((exp - now) / DAY) : null;
      const detail = renewed ? 'token renews itself daily.' : days === null ? 'token does not expire.' : `token expires in ${days} days.`;
      items.push({ id: `ig-${brand}`, label: `Instagram ${kit.name}`, ok: days === null || days > 10, detail: `@${account.username} connected; ${detail}` });
    } catch (e) {
      items.push({ id: `ig-${brand}`, label: `Instagram ${kit.name}`, ok: false, detail: e instanceof Error ? e.message : String(e) });
    }
  }
  if (scoutConfigured()) {
    // A Page token never expires, but Meta stops returning data ~90 days after
    // the person last approved the app. Re-approving is one click in the Graph API Explorer.
    try {
      const at = await tokenExpiry(process.env.IG_DISCOVERY_TOKEN!);
      const days = at ? Math.floor((at - now) / DAY) : null;
      items.push({ id: 'scout', label: 'Instagram Scout', ok: days === null || days > 14, detail: days === null ? 'Reading other Calgary accounts.' : days > 14 ? `Reading other Calgary accounts; data access renews in ${days} days.` : `Data access ends in ${days} days: open the Graph API Explorer, pick CalgaryDaily Scout and click Generate Access Token once.` });
    } catch (e) {
      items.push({ id: 'scout', label: 'Instagram Scout', ok: false, detail: e instanceof Error ? e.message : String(e) });
    }
  } else {
    items.push({ id: 'scout', label: 'Instagram Scout', ok: false, detail: 'Not connected: add IG_DISCOVERY_TOKEN and IG_USER_ID to the repository secrets.' });
  }
  items.push({ id: 'claude', label: 'Drafting (Claude)', ...await claudeStatus() });
  items.push({ id: 'outlook', label: 'Outreach mailbox', ok: outlookConfigured(), detail: outlookConfigured() ? 'Connected.' : 'Microsoft Graph app not configured (MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET); queued emails wait.' });

  const upcoming = happenings(index).filter(h => h.start > now && h.start < now + 7 * DAY).length;
  items.push({ id: 'inventory', label: 'Listings next 7 days', ok: upcoming >= 5, detail: `${upcoming} dated events and market days.` });

  if (db) {
    // Live feeds write to the default database; the catalogue feeds may live in a named
    // one (scripts/ingest/check-freshness.ts reads both the same way).
    const live = getFirestore();
    const [own, other] = await Promise.all([db.collection('ingestion_health').get(), live === db ? null : live.collection('ingestion_health').get()]);
    const feeds = new Map([...(other?.docs ?? []), ...own.docs].map(doc => [doc.id, doc.data() as FeedHealth]));
    const problems = feedProblems(feeds, now);
    items.push({ id: 'feeds', label: 'Data feeds', ok: !problems.length, detail: problems.length ? feedSummary(problems, feeds, now) : 'Live map and listings feeds are current.' });
  }
  items.push(await sitemapCheck());
  items.push(await workflowCheck());

  const health: OpsHealth = { checkedAt: now, items };
  if (db) await db.collection(COLLECTIONS.health).doc('latest').set(health);
  for (const i of items) log(`${i.ok ? 'OK  ' : 'WARN'} ${i.label}: ${i.detail}`);
  return health;
}

/**
 * A reply that still needs Aldo: not yet answered by the agent (approved) and not marked
 * "I answered myself" (sent). Before Dec 2026 the digest only checked `approved`, so replies
 * he had answered himself, and leads with no reply on file, were counted for 30 days.
 */
export function replyNeedsYou(l: PartnerLead): boolean {
  return (l.status === 'replied' || l.status === 'interested') && !l.doNotContact
    && Boolean(l.lastReply) && !l.lastReply!.sent && !l.lastReply!.approved;
}

const snippet = (text: string) => {
  const firstLines = text.split(/\n\s*(?:On .{5,120} wrote:|From: |-----Original)/)[0].replace(/\s+/g, ' ').trim();
  return firstLines.length > 160 ? `${firstLines.slice(0, 157).trimEnd()}…` : firstLines;
};

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Followers, what's working, and whether posts go out on time. */
function performanceHtml(p: OpsPerformance, now: number): string {
  const days = Object.keys(p.followers).sort();
  const today = days.at(-1), weekAgo = days.filter(d => d <= calgaryDate(now - 7 * DAY)).at(-1);
  const lines: string[] = [];
  if (today) {
    const change = weekAgo ? p.followers[today] - p.followers[weekAgo] : null;
    lines.push(`<li><strong>${p.followers[today].toLocaleString('en-CA')}</strong> followers${change !== null ? ` (${change >= 0 ? '+' : ''}${change} this week)` : ''}</li>`);
  }
  const [bestFormat] = p.byFormat;
  if (bestFormat && p.byFormat.length > 1) lines.push(`<li>${esc(bestFormat.label)} reach the most people: ${bestFormat.avgReach} on average over ${bestFormat.posts} posts.</li>`);
  if (p.top[0]) lines.push(`<li>Best post this month: <a href="${esc(p.top[0].permalink)}" style="color:#1554D1">${esc(p.top[0].headline)}</a> (${p.top[0].reach} reached, ${p.top[0].savesShares} saves and shares)</li>`);
  if (p.avgDelayMinutes !== null) lines.push(`<li>Automatic posts went out ${p.avgDelayMinutes} minutes after their slot on average this week.</li>`);
  return lines.length ? `<h3 style="margin:18px 0 6px">How @calgarydaily is doing</h3><ul style="padding-left:18px;line-height:1.6">${lines.join('')}</ul>` : '';
}

export async function sendSummary(db: Firestore, health: OpsHealth, now: number, log: Log): Promise<void> {
  const to = process.env.OPS_SUMMARY_TO, key = process.env.RESEND_API_KEY;
  if (!to || !key) { log('No OPS_SUMMARY_TO or RESEND_API_KEY; summary not emailed.'); return; }
  // The daily job runs several times a morning; the email goes out once, after 6 am.
  const sentRef = db.collection(COLLECTIONS.health).doc('summary');
  if (calgaryMinutes(now) < 6 * 60) { log('Before 6 am; the summary waits for a later run.'); return; }
  if ((await sentRef.get()).get('sentFor') === calgaryDate(now)) { log('Summary already sent today.'); return; }
  const posts = (await db.collection(COLLECTIONS.posts).where('updatedAt', '>=', now - 14 * DAY).get()).docs.map(d => d.data() as OpsPost);
  const leads = (await db.collection(COLLECTIONS.leads).where('updatedAt', '>=', now - 30 * DAY).get()).docs.map(d => d.data() as PartnerLead);
  const count = <T,>(xs: T[], f: (x: T) => boolean) => xs.filter(f).length;
  const waitingReplies = leads.filter(replyNeedsYou).sort((a, b) => b.lastReply!.at - a.lastReply!.at);

  const lines = [
    [count(posts, p => p.status === 'drafted'), 'posts waiting for your review'],
    [count(posts, p => p.status === 'approved'), 'approved posts scheduled'],
    [count(posts, p => p.status === 'published' && (p.publishedAt ?? 0) > now - DAY), 'posts published in the last 24 hours'],
    [count(posts, p => p.status === 'needs-correction'), 'published posts need a correction'],
    [count(posts, p => p.status === 'failed' || Boolean(p.error && p.status === 'approved')), 'posts failed or held'],
    [count(leads, l => l.status === 'ready' || l.status === 'follow-up-ready'), 'partner emails drafted for approval'],
    [waitingReplies.length, waitingReplies.length === 1 ? 'business reply needs your answer' : 'business replies need your answer'],
    [count(leads, l => l.status === 'contacted' && (l.lastContactAt ?? 0) > now - DAY), 'partner emails sent in the last 24 hours'],
    [count(leads, l => l.status === 'approved'), 'partner emails queued for the next send window'],
  ] as const;
  const warnings = health.items.filter(i => !i.ok);
  const perf = (await db.collection(COLLECTIONS.health).doc('performance').get()).data() as OpsPerformance | undefined;
  const perfHtml = perf ? performanceHtml(perf, now) : '';
  const money = await moneyBrief(db, now).catch(e => { log(`money brief skipped: ${e instanceof Error ? e.message : e}`); return { html: '', needsYou: 0 }; });
  const needsYou = lines[0][0] + lines[3][0] + lines[4][0] + lines[5][0] + lines[6][0] + money.needsYou;
  const subject = needsYou ? `CalgaryWatch ops: ${needsYou} thing${needsYou === 1 ? '' : 's'} need you` : 'CalgaryWatch ops: all quiet';
  const published = posts.filter(p => p.status === 'published' && p.permalink && (p.publishedAt ?? 0) > now - DAY);
  const upcoming = posts.filter(p => p.status === 'approved' && p.scheduledFor).sort((a, b) => a.scheduledFor! - b.scheduledFor!).slice(0, 8);
  const when = (ms: number) => calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
  const html = `<div style="font-family:Inter,Arial,sans-serif;color:#151515;max-width:560px">
<h2 style="font-family:'Bricolage Grotesque',Arial,sans-serif;margin:0 0 12px">${esc(subject)}</h2>
<ul style="padding-left:18px;line-height:1.6">${lines.filter(([n]) => n > 0).map(([n, t]) => `<li><strong>${n}</strong> ${t}</li>`).join('') || '<li>Nothing waiting.</li>'}</ul>
${waitingReplies.length ? `<h3 style="margin:18px 0 6px">Replies waiting for you</h3><ul style="padding-left:18px;line-height:1.6">${waitingReplies.slice(0, 8).map(l => `<li><strong>${esc(l.businessName)}</strong> (${esc(l.lastReply!.from)}, ${esc(when(l.lastReply!.at))}): “${esc(snippet(l.lastReply!.text))}”${l.lastReply!.suggestedBody ? ' A suggested answer is ready to approve.' : ' No suggested answer; write one or tap “I answered myself”.'}</li>`).join('')}</ul><p style="margin:0"><a href="https://calgarywatch.ca/admin?section=partners" style="color:#1554D1">Answer them in Partners → Replies</a></p>` : ''}
${published.length ? `<h3 style="margin:18px 0 6px">Posted in the last 24 hours</h3><ul style="padding-left:18px;line-height:1.6">${published.map(p => `<li><a href="${esc(p.permalink ?? '')}" style="color:#1554D1">${esc(p.imageText.headline)}</a> · ${p.brand === 'calgarydaily' ? '@calgarydaily' : '@calgarywatch'}</li>`).join('')}</ul>` : ''}
${upcoming.length ? `<h3 style="margin:18px 0 6px">Scheduled next</h3><ul style="padding-left:18px;line-height:1.6">${upcoming.map(p => `<li>${esc(when(p.scheduledFor!))} · ${esc(p.imageText.headline)}${p.reviewedByEmail?.startsWith('auto') ? ' (automatic)' : ''}</li>`).join('')}</ul>` : ''}
${warnings.length ? `<h3 style="margin:18px 0 6px">Health</h3><ul style="padding-left:18px;line-height:1.6">${warnings.map(w => `<li><strong>${esc(w.label)}:</strong> ${esc(w.detail)}</li>`).join('')}</ul>` : ''}
${money.html}
${perfHtml}
<p><a href="https://calgarywatch.ca/admin" style="color:#1554D1">Open the admin Operations page</a></p></div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: process.env.OPS_SUMMARY_FROM || 'CalgaryWatch Ops <digest@calgarywatch.ca>', to: [to], subject, html }),
  });
  if (res.ok) await sentRef.set({ sentFor: calgaryDate(now), at: now });
  log(res.ok ? `summary emailed to ${to}` : `summary failed: HTTP ${res.status} ${await res.text()}`);
}
