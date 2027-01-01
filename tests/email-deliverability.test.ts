/**
 * Deliverability + compliance QA (CASL / CAN-SPAM, Gmail & Yahoo bulk rules)
 * against the ACTUAL Resend payloads send.ts puts on the wire.
 *
 * Every email is composed exactly as the senders compose it (weekly.ts,
 * events.ts, alerts/send.ts, notice senders), handed to sendDigestEmail with a
 * stubbed global fetch, and the captured JSON body is inspected. Nothing leaves
 * the process: the stub never calls the network, and there is no API key.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { buildDigestSummary, digestSubject, unsubscribeUrl, type DigestRecipient } from '../src/lib/digest.js';
import { allUnsubscribeUrl, eventsUnsubscribeUrl } from '../src/lib/eventsDigest.js';
import { buildEventPicks } from '../src/lib/eventPicks.js';
import type { Event } from '../src/types/discovery.js';
import type { Incident } from '../src/types/index.js';
import { WELCOME } from '../scripts/digest/copy.js';
import {
  combinedEmailContent, eventsEmailContent, renderCombinedHtml, renderCombinedText, renderDigestHtml, renderDigestText,
  renderEventsHtml, renderEventsText, renderWelcomeHtml, renderWelcomeText, type DigestBranding,
} from '../scripts/digest/render.js';
import { digestImages } from '../scripts/digest/art.js';
import { loadSenderConfig, sendDigestEmail, unsubscribeHeaders, type OutgoingEmail } from '../scripts/digest/send.js';
import { alertOutgoingEmail } from '../scripts/alerts/render.js';
import { parseCityPageJson } from '../scripts/digest/paper/weather.js';
import * as wx from '../scripts/digest/paper/weather.js';
import { NEW_LOOK_NOTE } from '../scripts/digest/newLook.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const H = 3_600_000;

// ── Workflow-like environment (vars are set, as docs/weekly-digest-setup.md says) ──
const ENV = {
  RESEND_API_KEY: 're_test_not_a_real_key',
  DIGEST_FROM: 'Calgary Watch <digest@calgarywatch.ca>',
  DIGEST_SUPPORT_EMAIL: 'hello@calgarywatch.ca',
  DIGEST_REPLY_TO: 'aldo@calgarywatch.ca',
  DIGEST_INBOUND_ADDRESS: 'replies@inbound.calgarywatch.ca',
  DIGEST_LIMIT: '50',
  DIGEST_THROTTLE_MS: '0',
} as NodeJS.ProcessEnv;

const BRANDING: DigestBranding = {
  senderName: 'Calgary Watch',
  mailingAddress: '2011 Ulster Road NW, Calgary, AB T2N 4G6',
  supportEmail: 'hello@calgarywatch.ca',
  origin: 'https://calgarywatch.ca',
};

// ── Fixtures: Monday Jan 11 2027 09:00 MT with the ECCC sample week ──────────
const MON = Date.UTC(2027, 0, 11, 16);
const THU = Date.UTC(2027, 0, 14, 15);
const HOME = { lat: 51.0447, lng: -114.0719 };
const near = (m: number) => ({ lat: HOME.lat + m / 111_320, lng: HOME.lng });
const mk = (o: Partial<Incident> & { id: string }): Incident => ({
  title: 'A report', description: 'x', category: 'crime', neighborhood: 'Beltline',
  ...near(300), timestamp: MON - H, name: 'A neighbour', verified_status: 'unverified',
  report_count: 1, visibility: 'public', data_source: 'community', ...o,
} as Incident);
const INCIDENTS = [
  mk({ id: 'a', title: 'Break and enter reported on the 200 block', ...near(240), data_source: 'official', source_name: 'Calgary Police Service' }),
  mk({ id: 'b', title: 'Water main break', ...near(620), timestamp: MON - 30 * H, category: 'infrastructure', data_source: 'official', source_name: 'Calgary 311' }),
  mk({ id: 'c', title: 'Car window smashed in the alley', ...near(880), timestamp: MON - 52 * H }),
  mk({ id: 'd', title: 'Lane closure at 12 Ave and 4 St SW', ...near(1050), timestamp: MON - 76 * H, category: 'traffic', data_source: 'official', source_name: '511 Alberta' }),
];
const PROFILE: DigestRecipient = { uid: 'uid-1', email: 'reader@example.com', displayName: 'Vicky', neighborhood: 'Beltline', weeklyDigestOptIn: true, weeklyDigestOptInAt: MON - 90 * 24 * H };
const TOKEN = 'a'.repeat(32);
const forecast = parseCityPageJson(JSON.parse(readFileSync(join(root, 'tests/fixtures/weather/eccc-citypage-sample-week-2027-01-11.json'), 'utf8')), { now: MON });
const WEATHER = { forecast, warnings: [], normals: { high: -3, low: -15 } };
const ev = (id: string, title: string, start: number): Event => ({
  kind: 'event', id, slug: id, title, summary: '', description: '', categories: [], tags: [],
  sources: [{ name: 'Organizer', url: 'https://example.org', kind: 'official' }], status: 'published', verification: 'source-feed', updatedAt: '2027-01-10',
  start: new Date(start).toISOString(), end: new Date(start + 2 * H).toISOString(),
  timezone: 'America/Edmonton', pricing: 'free', organizer: 'Org', address: 'Calgary', venue: 'Central Library', neighbourhood: 'Downtown',
} as Event);
const ENTITIES = [ev('a', 'Storytime', THU + 30 * H), ev('b', 'Jazz night', THU + 37 * H), ev('c', 'Night market', THU + 56 * H)];
const picksAt = (now: number, days: number, going: string[] = ['a']) => buildEventPicks({ entities: ENTITIES, occurrences: [], interests: [], goingIds: new Set(going), homeArea: 'Beltline', now: new Date(now), days, limit: 5 });

// ── Capture ──────────────────────────────────────────────────────────────────
type Payload = {
  from: string; to: string[]; subject: string; html: string; text: string; reply_to?: string;
  attachments?: { filename: string; content: string; content_id: string; content_type: string; disposition?: string }[];
  headers: Record<string, string>;
};
const captured: Payload[] = [];
const realFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    assert.equal(String(url), 'https://api.resend.com/emails', 'only the Resend emails endpoint may be called');
    captured.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ id: `stub-${captured.length}` }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
});
after(() => { globalThis.fetch = realFetch; });

async function wire(email: OutgoingEmail, env: NodeJS.ProcessEnv = ENV): Promise<Payload> {
  const config = loadSenderConfig(env);
  const before = captured.length;
  const result = await sendDigestEmail(email, config);
  assert.ok(result.ok && !result.skipped, `send refused: ${result.error}`);
  assert.equal(captured.length, before + 1);
  return captured[captured.length - 1];
}

// ── Build each email type exactly like the senders do ───────────────────────
// weekly.ts:83 verbatim (weekly.ts runs its job on import, so it cannot be imported).
function tokenizedReplyAddress(inbox: string | undefined, token: string): string | undefined {
  if (!inbox) return undefined;
  const match = inbox.trim().match(/^([^@]+)@([^@]+)$/);
  if (!match) return inbox;
  return `${match[1]}+${token}@${match[2]}`;
}
it('tokenizedReplyAddress copy matches weekly.ts', () => {
  const src = readFileSync(join(root, 'scripts/digest/weekly.ts'), 'utf8');
  assert.ok(src.includes('const match = inbox.trim().match(/^([^@]+)@([^@]+)$/);'));
  assert.ok(src.includes('return `${match[1]}+${token}@${match[2]}`;'));
});
const sender = loadSenderConfig(ENV);
const replyToken = '0123456789abcdef0123';
const mondayReplyTo = tokenizedReplyAddress(sender.inboundAddress, replyToken) ?? sender.replyTo;
const unsubMonday = unsubscribeUrl(BRANDING.origin, PROFILE.uid, TOKEN);
const unsubEvents = eventsUnsubscribeUrl(BRANDING.origin, PROFILE.uid, TOKEN);
const unsubAll = allUnsubscribeUrl(BRANDING.origin, PROFILE.uid, TOKEN);
const summary = buildDigestSummary({ incidents: INCIDENTS, profile: PROFILE, home: HOME, now: MON });
const citySummary = buildDigestSummary({ incidents: INCIDENTS, profile: { ...PROFILE, neighborhood: undefined }, home: null, now: MON });

type Case = { name: string; bulk: boolean; email: OutgoingEmail; newLook?: boolean; list?: string; expectReplyToInbox?: boolean };

function mondayCase(name: string, opts: { welcome?: boolean; newLook?: boolean; weather?: boolean; city?: boolean }): Case {
  const shared = {
    summary: opts.city ? citySummary : summary, displayName: PROFILE.displayName, unsubscribeUrl: unsubMonday, branding: BRANDING,
    newLook: !opts.welcome && !!opts.newLook, weather: opts.weather ? WEATHER : undefined, offerThursday: true,
    usual: [2, 6, 3], readerSince: PROFILE.weeklyDigestOptInAt, recipient: PROFILE.email!,
  };
  const html = (opts.welcome ? renderWelcomeHtml : renderDigestHtml)(shared);
  return {
    name, bulk: true, newLook: shared.newLook, list: 'monday', expectReplyToInbox: true,
    email: {
      to: PROFILE.email!, subject: opts.welcome ? WELCOME.subject : digestSubject(shared.summary), html,
      text: (opts.welcome ? renderWelcomeText : renderDigestText)(shared), unsubscribeUrl: unsubMonday,
      replyTo: mondayReplyTo, inline: digestImages(html),
    },
  };
}

function combinedCase(name: string, opts: { newLook?: boolean; weather?: boolean; first?: boolean }): Case {
  const combined = {
    summary, picks: picksAt(MON, 7), fallback: null, interests: [], area: 'Beltline', displayName: PROFILE.displayName, branding: BRANDING,
    newLook: !!opts.newLook, weather: opts.weather ? WEATHER : undefined, firstCombined: !!opts.first,
    unsubscribeAllUrl: unsubAll, unsubscribeMondayUrl: unsubMonday, unsubscribeEventsUrl: unsubEvents,
    usual: [2, 6, 3], readerSince: PROFILE.weeklyDigestOptInAt, recipient: PROFILE.email!,
  };
  const content = combinedEmailContent(combined);
  const html = renderCombinedHtml(combined);
  return {
    name, bulk: true, newLook: combined.newLook, list: 'all', expectReplyToInbox: true,
    email: { to: PROFILE.email!, subject: content.subject, html, text: renderCombinedText(combined), unsubscribeUrl: unsubAll, replyTo: mondayReplyTo, inline: digestImages(html) },
  };
}

function thursdayCase(name: string, opts: { newLook?: boolean; weather?: boolean; first?: boolean }, env: NodeJS.ProcessEnv = ENV): Case {
  const shared = {
    picks: picksAt(THU, 10), fallback: null, interests: [], area: 'Beltline', displayName: PROFILE.displayName, unsubscribeUrl: unsubEvents, branding: BRANDING, at: THU,
    first: !!opts.first, newLook: !!opts.newLook, weather: opts.weather ? WEATHER : undefined, offerMonday: true, readerSince: MON - 60 * 24 * H, recipient: PROFILE.email!,
  };
  const content = eventsEmailContent(shared);
  const html = renderEventsHtml(shared);
  return {
    name, bulk: true, newLook: shared.newLook, list: 'events', expectReplyToInbox: true,
    email: {
      to: PROFILE.email!, subject: content.subject, html, text: renderEventsText(shared), unsubscribeUrl: unsubEvents,
      // events.ts verbatim (QA round 2: sender.replyTo, so the inbound inbox comes first)
      replyTo: loadSenderConfig({ ...env, DIGEST_DRY_RUN: '1' }).replyTo || undefined,
      inline: digestImages(html),
    },
  };
}

function alertCase(name: string, incidents: Incident[], warnings: wx.WeatherWarning[] | null = null): Case {
  return {
    name, bulk: false, list: 'alerts',
    email: alertOutgoingEmail(PROFILE.email!, incidents, MON, BRANDING.origin, {
      branding: BRANDING, prefs: undefined, home: HOME, nearby: [], recipient: PROFILE.email!, fontsOrigin: BRANDING.origin, weatherWarnings: warnings,
    } as Parameters<typeof alertOutgoingEmail>[4]),
  };
}

const WARN: wx.WeatherWarning = { id: 'w', name: 'Extreme cold warning', type: 'warning', issued: MON - 3 * H, expires: MON + 30 * H, risk: 'orange', zone: wx.ECCC_CALGARY_ZONE } as wx.WeatherWarning;

const CASES: Case[] = [
  mondayCase('welcome', { welcome: true }),
  mondayCase('welcome + weather', { welcome: true, weather: true }),
  mondayCase('welcome city-wide', { welcome: true, city: true }),
  mondayCase('monday', {}),
  mondayCase('monday + new look + weather', { newLook: true, weather: true }),
  mondayCase('monday city-wide + new look', { newLook: true, city: true }),
  combinedCase('combined first', { first: true }),
  combinedCase('combined + new look + weather', { newLook: true, weather: true }),
  thursdayCase('thursday first', { first: true }),
  thursdayCase('thursday + new look + weather', { newLook: true, weather: true }),
  alertCase('alert crime', [mk({ id: 'x1', timestamp: MON - 12 * 60_000, title: 'Break and enter on the 200 block' })]),
  alertCase('alert emergency + cold warning', [mk({ id: 'x2', category: 'emergency', timestamp: MON - 5 * 60_000, title: 'Grass fire near the pathway' })], [WARN]),
];

const payloads = new Map<string, Payload>();
before(async () => {
  for (const c of CASES) payloads.set(c.name, await wire(c.email));
});

const strip = (html: string) => html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&#8217;/g, '’');
function preheaderOf(html: string): string | null {
  // The hidden preview text: the first display:none block in the body.
  const m = html.match(/<div[^>]*display:\s*none[^>]*>([\s\S]*?)<\/div>/i);
  return m ? strip(m[1]).replace(/[\u034f\u200c\u200b\u00ad\u2007\u00a0]|&zwnj;|&#847;|&shy;/g, '').trim() : null;
}

describe('deliverability: Resend payload per email type', () => {
  it('prints the wire metrics for every type (for the QA report)', () => {
    const rows = CASES.map((c) => {
      const p = payloads.get(c.name)!;
      const bytes = Buffer.byteLength(JSON.stringify(p));
      const att = p.attachments ?? [];
      const attBytes = att.reduce((n, a) => n + Buffer.from(a.content, 'base64').length, 0);
      return `${c.name.padEnd(34)} json=${(bytes / 1024).toFixed(0)}KB html=${(Buffer.byteLength(p.html) / 1024).toFixed(0)}KB att=${att.length} (${(attBytes / 1024).toFixed(0)}KB raw) reply_to=${p.reply_to ?? '-'} subj="${p.subject}" pre="${(preheaderOf(p.html) ?? '').slice(0, 70)}"`;
    });
    console.log(`\n${rows.join('\n')}\n`);
    if (process.env.QA_DUMP) for (const c of CASES) console.log(c.name, JSON.stringify((payloads.get(c.name)!.attachments ?? []).map((a) => `${a.content_id}|${a.filename}|${a.content_type}|${Buffer.from(a.content, 'base64').length}`)));
  });

  for (const c of CASES) {
    describe(c.name, () => {
      const p = () => payloads.get(c.name)!;

      it('has sender identity: From with display name on the verified domain', () => {
        assert.match(p().from, /^[^<>]+ <[^@<>]+@calgarywatch\.ca>$/);
        assert.deepEqual(p().to, [PROFILE.email]);
      });

      it('subject is present, plain text, sane length and not spammy', () => {
        const s = p().subject;
        assert.ok(s.trim().length >= 8 && s.length <= 110, `subject length ${s.length}: ${s}`);
        assert.doesNotMatch(s, /&[a-z#0-9]+;|<|>/i, 'no HTML entities or tags in a header');
        assert.doesNotMatch(s, /!!|\$\$|FREE|URGENT|ACT NOW|100%|click here/, 'spam trigger');
        assert.doesNotMatch(s, /\s{2,}|^\s|\s$/, 'stray whitespace');
        assert.ok(s.replace(/[^A-Z]/g, '').length <= Math.max(6, s.length * 0.3), 'shouting caps');
        assert.doesNotMatch(s, /[\r\n]/, 'header injection');
      });

      it('has a non-empty preheader that is not a copy of the subject', () => {
        const pre = preheaderOf(p().html);
        assert.ok(pre && pre.length >= 20, `preheader missing/short: ${pre}`);
        assert.notEqual(pre, p().subject);
        assert.doesNotMatch(pre!, /undefined|null|NaN|\[object/);
      });

      it('HTML and text both carry sender name and postal mailing address (CASL/CAN-SPAM)', () => {
        const html = decode(strip(p().html));
        for (const body of [html, p().text]) {
          assert.ok(body.includes(BRANDING.mailingAddress), 'mailing address');
          assert.ok(/Calgary ?Watch/i.test(body), 'sender name');
          assert.ok(body.includes(BRANDING.supportEmail) || /reply/i.test(body), 'a contact route');
        }
      });

      it('has a why-you-got-this line in HTML and text', () => {
        const re = /(You['’]re getting|you (turned|signed|asked)|because you|because (instant alerts|emergencies)|Why (this reached you|you got this)|You asked for)/i;
        assert.match(decode(strip(p().html)), re);
        assert.match(p().text, re);
      });

      it('visible unsubscribe / preference links resolve to the header URL', () => {
        const url = c.email.unsubscribeUrl!;
        assert.ok(url, 'every bulk/alert email passes an unsubscribeUrl');
        const escaped = url.replace(/&/g, '&amp;');
        assert.ok(p().html.includes(`href="${escaped}"`) || p().html.includes(`href="${url}"`), 'visible unsubscribe link in HTML has the same URL');
        assert.ok(p().text.includes(url), 'unsubscribe URL in text part');
        assert.match(p().html, /href="https:\/\/calgarywatch\.ca\/(plans#emails|map\?settings=alerts)"/, 'preference link');
        if (c.bulk) assert.match(decode(strip(p().html)), /Unsubscribe|Stop/);
      });

      it('List-Unsubscribe header is exactly the mailto + https pair (send.ts unchanged)', () => {
        const h = p().headers;
        assert.equal(h['List-Unsubscribe'], `<mailto:${BRANDING.supportEmail}?subject=unsubscribe>, <${c.email.unsubscribeUrl}>`);
        assert.ok(!/[\r\n]/.test(h['List-Unsubscribe']));
        assert.equal(Object.keys(h).length, 1, `unexpected extra headers: ${Object.keys(h)}`);
      });

      it('unsubscribe URL targets the right list and carries uid + token', () => {
        const u = new URL(c.email.unsubscribeUrl!);
        if (c.list === 'alerts') { assert.equal(u.pathname, '/map'); return; }
        assert.equal(u.pathname, '/unsubscribe');
        assert.equal(u.searchParams.get('uid'), PROFILE.uid);
        assert.match(u.searchParams.get('t') ?? '', /^[a-f0-9]{32}$/);
        const want = c.list === 'monday' ? null : c.list;
        assert.equal(u.searchParams.get('list'), want);
      });

      it('attachments: inline cid parts match html references 1:1, well formed', () => {
        const att = p().attachments ?? [];
        const refs = [...new Set([...p().html.matchAll(/cid:([A-Za-z0-9._@-]+)/g)].map((m) => m[1]))].sort();
        const ids = att.map((a) => a.content_id);
        assert.deepEqual([...ids].sort(), refs, 'every cid referenced is attached and nothing extra');
        assert.equal(new Set(ids).size, ids.length, 'no duplicate content_id');
        for (const a of att) {
          assert.doesNotMatch(a.content_id, /[<>\s]/, 'content_id has no angle brackets/whitespace');
          assert.match(a.content_type, /^image\/(png|jpeg|gif)$/);
          assert.match(a.filename, /^[\w.-]+\.(png|jpe?g|gif)$/);
          const ext = a.filename.split('.').pop()!.replace('jpg', 'jpeg');
          assert.equal(a.content_type, `image/${ext}`, `${a.filename} type mismatch`);
          assert.ok(a.content.length > 100 && !a.content.startsWith('data:'), 'raw base64, no data: prefix');
          assert.equal(Buffer.from(a.content, 'base64').toString('base64'), a.content, 'valid base64');
        }
        const filenames = att.map((a) => a.filename);
        assert.equal(new Set(filenames).size, filenames.length, `duplicate attachment filenames: ${filenames}`);
        assert.ok(att.length <= 25, `attachment count ${att.length}`);
      });

      it('every <img> has alt text; images use cid: or https only', () => {
        for (const tag of p().html.match(/<img\b[^>]*>/gi) ?? []) {
          assert.match(tag, /\balt="[^"]*"/, `img without alt: ${tag.slice(0, 120)}`);
          assert.match(tag, /\bsrc="(cid:|https:\/\/)/, `img src not cid/https: ${tag.slice(0, 120)}`);
        }
      });

      it('total message size is reasonable (< 1 MB encoded, HTML under Gmail clip)', () => {
        const att = p().attachments ?? [];
        // MIME base64 of attachments + html + text, ~ what the recipient downloads.
        const mime = Buffer.byteLength(p().html) + Buffer.byteLength(p().text) + att.reduce((n, a) => n + a.content.length, 0);
        assert.ok(mime < 1_000_000, `~${Math.round(mime / 1024)} KB`);
        assert.ok(Buffer.byteLength(p().html) < 102_000, 'Gmail clips at 102 KB');
      });

      it('no spammy body patterns: no URL shorteners, no http:, no javascript:, no forms/scripts', () => {
        const html = p().html;
        assert.doesNotMatch(html, /<script|<form|<iframe|javascript:/i);
        assert.doesNotMatch(html, /href="http:\/\//i, 'insecure link');
        assert.doesNotMatch(html, /bit\.ly|tinyurl|t\.co\//i);
        assert.doesNotMatch(p().text, /undefined|\[object Object\]|NaN/);
        assert.doesNotMatch(html, />\s*(undefined|null|NaN)\s*</);
      });

      it('text part is substantial (not a stub) — multipart/alternative quality', () => {
        assert.ok(p().text.length > 300, `text part ${p().text.length} chars`);
        assert.ok(p().text.length / Buffer.byteLength(p().html) > 0.02);
      });

      it('Reply-To is set', () => {
        assert.ok(p().reply_to, 'reply_to is present');
      });

      if (c.newLook) {
        it('new-look note (invites replies) sits in an email whose Reply-To reaches the reply inbox that sync-replies ingests', () => {
          assert.ok(p().html.includes('replying right to this email'));
          assert.ok(p().text.includes('replying right to'));
          assert.ok(p().text.includes(NEW_LOOK_NOTE.signoff));
          const inbox = ENV.DIGEST_INBOUND_ADDRESS!;
          const [local, domain] = inbox.split('@');
          const rt = (p().reply_to ?? '').toLowerCase();
          assert.ok(rt === inbox || (rt.startsWith(`${local}+`) && rt.endsWith(`@${domain}`)),
            `reply_to ${rt} does not reach ${inbox}; sync-replies.ts only ingests mail addressed to the inbound inbox`);
        });
      }
    });
  }
});

describe('deliverability: sender config edge cases (GitHub vars resolve unset to "")', () => {
  it('unset vars: DIGEST_FROM="" falls back to the default From (was an empty From, Resend 422)', () => {
    const cfg = loadSenderConfig({ ...ENV, DIGEST_FROM: '' });
    assert.equal(cfg.from, 'Calgary Watch <digest@calgarywatch.ca>', 'QA round 2: "" is treated as unset');
  });

  it('unset vars: DIGEST_SUPPORT_EMAIL="" yields a broken mailto in List-Unsubscribe', () => {
    const cfg = loadSenderConfig({ ...ENV, DIGEST_SUPPORT_EMAIL: '' });
    const h = unsubscribeHeaders({ to: 'x@y.z', subject: 's', html: '', text: '', unsubscribeUrl: unsubMonday }, cfg);
    assert.equal(h['List-Unsubscribe'], `<mailto:?subject=unsubscribe>, <${unsubMonday}>`);
  });

  it('unset vars: DIGEST_LIMIT="" falls back to the cap of 50 (was 0: Thursday and alerts mailed nobody)', () => {
    assert.equal(loadSenderConfig({ ...ENV, DIGEST_LIMIT: '' }).limit, 50);
    assert.equal(loadSenderConfig({ ...ENV, DIGEST_LIMIT: '0' }).limit, 50);
    assert.equal(loadSenderConfig({ ...ENV, DIGEST_LIMIT: '7' }).limit, 7);
  });

  it('List-Unsubscribe-Post (RFC 8058 one-click) is absent for every bulk type', () => {
    for (const c of CASES) assert.equal(payloads.get(c.name)!.headers['List-Unsubscribe-Post'], undefined);
  });

  it('Thursday with DIGEST_REPLY_TO and SUPPORT unset falls back to sender replyTo', async () => {
    const env = { ...ENV, DIGEST_REPLY_TO: '', DIGEST_SUPPORT_EMAIL: '', DIGEST_INBOUND_ADDRESS: '' };
    const c = thursdayCase('thursday no reply vars', { newLook: true }, env);
    const p = await wire(c.email, env);
    // events-digest.yml does not pass DIGEST_INBOUND_ADDRESS at all.
    assert.equal(p.reply_to, undefined, 'no Reply-To: replies go to the From (digest@) mailbox');
  });

  it('digest test redirect keeps the real unsubscribe headers (proof mail is representative)', async () => {
    const c = CASES.find((x) => x.name === 'monday')!;
    const p = await wire(c.email, { ...ENV, DIGEST_TEST_EMAIL: 'proof@calgarywatch.ca' });
    assert.deepEqual(p.to, ['proof@calgarywatch.ca']);
    assert.ok(p.headers['List-Unsubscribe'].includes(unsubMonday));
  });
});

describe('deliverability: workflow wiring', () => {
  const yml = (f: string) => readFileSync(join(root, '.github/workflows', f), 'utf8');
  it('weekly-digest.yml passes the inbound address (tokenised reply routing)', () => {
    assert.match(yml('weekly-digest.yml'), /DIGEST_INBOUND_ADDRESS:/);
  });
  it('events-digest.yml passes the inbound address so Thursday new-look replies land in the reply inbox', () => {
    assert.match(yml('events-digest.yml'), /DIGEST_INBOUND_ADDRESS:/);
  });
  it('every bulk sender passes DIGEST_MAILING_ADDRESS and DIGEST_SENDER_NAME', () => {
    for (const f of ['weekly-digest.yml', 'events-digest.yml', 'incident-alerts.yml']) {
      assert.match(yml(f), /DIGEST_MAILING_ADDRESS:/, f);
      assert.match(yml(f), /DIGEST_SENDER_NAME:/, f);
    }
  });
});

describe('deliverability: worst-case size (Gmail clip hides the footer: unsubscribe + mailing address)', () => {
  // A plausible Jan 4 2027 combined email: a quiet 4-report week, new-look card,
  // weather with one ECCC warning, an admin opening note, five picks and three
  // "I'm going" stubs. weekly.ts has no size guard for digest/combined/Thursday
  // (alerts: render.ts:757, notices: notices.ts:343 do have one).
  const contribution = {
    weekKey: summary.weekKey, weekStart: MON, headline: 'Coverage expands across Calgary this Monday', preheader: 'Two new feeds.',
    body: 'Calgary Watch added two new public-data feeds this week. '.repeat(20), style: 'news-brief', byline: 'By Maya',
    ctaLabel: 'See what changed', ctaUrl: 'https://calgarywatch.ca/map', status: 'published',
  } as const;
  const many = Array.from({ length: 30 }, (_, i) => ({ ...ev(`e${i}`, `Calgary Flames vs. Edmonton Oilers ${i}`, THU + (6 + i * 5) * H), categories: ['music'], pricing: 'paid' } as Event));
  const sizeOf = (going: number, withContribution: boolean) => {
    const picks = buildEventPicks({ entities: many, occurrences: [], interests: ['music'], goingIds: new Set(['e0', 'e1', 'e2', 'e3'].slice(0, going)), homeArea: 'Beltline', now: new Date(MON), days: 7, limit: 5 });
    const html = renderCombinedHtml({
      summary, picks, fallback: null, interests: ['music'], area: 'Beltline', displayName: PROFILE.displayName, branding: BRANDING,
      contribution: withContribution ? contribution as never : undefined, newLook: true, weather: { ...WEATHER, warnings: [WARN] },
      unsubscribeAllUrl: unsubAll, unsubscribeMondayUrl: unsubMonday, unsubscribeEventsUrl: unsubEvents, usual: [2, 6, 3], readerSince: 1, recipient: PROFILE.email!,
    });
    return Buffer.byteLength(html);
  };
  it('combined, 1 going, no opening note stays under the 100 KiB kit budget', () => {
    assert.ok(sizeOf(1, false) < 100 * 1024, `${sizeOf(1, false)} bytes`);
  });
  it('combined, 3 going + opening note stays under the 100 KiB kit budget', () => {
    const n = sizeOf(3, true);
    assert.ok(n < 100 * 1024, `${n} bytes`);
  });
});

describe('deliverability: subject length with real-world event titles', () => {
  it('combined/Thursday subjects stay <= 100 chars when a going title is long', () => {
    const title = 'The Calgary Philharmonic Orchestra presents an evening of Beethoven, Brahms and friends';
    const ents = [{ ...ev('long', title, THU + 30 * H) }, ev('b', 'Jazz night', THU + 37 * H)];
    const picks = buildEventPicks({ entities: ents, occurrences: [], interests: [], goingIds: new Set(['long']), homeArea: 'Beltline', now: new Date(MON), days: 7, limit: 5 });
    const s = combinedEmailContent({ summary, picks, interests: [], area: 'Beltline', branding: BRANDING, unsubscribeAllUrl: unsubAll, unsubscribeMondayUrl: unsubMonday, unsubscribeEventsUrl: unsubEvents }).subject;
    assert.ok(s.length <= 100, `${s.length}: ${s}`);
  });
});

describe('deliverability: reply inbox plumbing', () => {
  const src = (f: string) => readFileSync(join(root, f), 'utf8');
  it('weekly.ts stores replyToken on the ledger row that sync-replies looks up', () => {
    assert.match(src('scripts/digest/weekly.ts'), /claim\.create\(\{[\s\S]{0,200}replyToken,/);
    assert.match(src('scripts/digest/sync-replies.ts'), /where\('replyToken', '==', token\)/);
  });
  it('sync-replies opens the same Firestore database as the senders (VITE_FIRESTORE_DATABASE_ID)', () => {
    assert.match(src('scripts/digest/sync-replies.ts'), /getFirestore\(process\.env\.VITE_FIRESTORE_DATABASE_ID/);
    assert.match(src('.github/workflows/sync-email-replies.yml'), /VITE_FIRESTORE_DATABASE_ID:/);
  });
  it('sync-replies address matching accepts the tokenised Monday Reply-To', () => {
    // Mirrors sync-replies.ts matchesInbox/replyToken on the address weekly.ts produces.
    const inbox = ENV.DIGEST_INBOUND_ADDRESS!;
    const rt = mondayReplyTo!;
    const [tl, td] = inbox.split('@');
    const [rl, rd] = rt.split('@');
    assert.equal(rd, td);
    assert.ok(rl.startsWith(`${tl}+`));
    assert.equal(rl.slice(tl.length + 1), replyToken);
  });
});
