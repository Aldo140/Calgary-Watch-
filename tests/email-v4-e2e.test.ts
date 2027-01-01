/**
 * Email v4 end to end: segmentation and data plumbing.
 *
 * Runs the REAL senders (scripts/digest/weekly.ts, scripts/digest/events.ts,
 * scripts/alerts/send.ts) as child processes, unmodified, over ~30 synthetic
 * readers held in an in-memory Firestore. The preload in
 * tests/fixtures/email-v4-e2e/ swaps firebase-admin for the fake, freezes the
 * clock, and answers every fetch from fixtures: Resend is captured (nothing is
 * sent), ECCC is a shifted copy of the saved sample week, the City geocoder
 * returns fixed points. Any other host is refused, so this never touches the
 * network, production Firestore or a real inbox.
 *
 * The week it simulates is the launch: Mon Jan 4 2027 9:00 MT (weekly-digest
 * cron 15:00 UTC), Thu Jan 7 8:00 MT (events cron 14:00 UTC), then week 2
 * (Jan 11 / Jan 14) to prove the new-look hello never comes back.
 *
 * Tests marked `todo` are known findings (see the QA report): they run and
 * print their failure, but do not fail `npm test` until fixed.
 *
 * Run with: node --import tsx --test tests/email-v4-e2e.test.ts
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, describe, it } from 'node:test';

import { NEW_LOOK_NOTE } from '../scripts/digest/newLook.js';
import { WELCOME } from '../scripts/digest/copy.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(ROOT, 'tests/fixtures/email-v4-e2e');
const TSX = join(ROOT, 'node_modules/tsx/dist/loader.mjs');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Mon Jan 4 2027 09:00 MT (UTC-6) = the weekly-digest cron. */
const MON1 = Date.UTC(2027, 0, 4, 15);
/** Thu Jan 7 2027 08:00 MT = the events-digest cron. */
const THU1 = Date.UTC(2027, 0, 7, 14);
const MON2 = MON1 + 7 * DAY;
const THU2 = THU1 + 7 * DAY;
const CONSENT = Date.UTC(2026, 8, 1);
const WELCOMED = Date.UTC(2026, 8, 7, 15);

// ── Fixtures ──────────────────────────────────────────────────────────────

/** Shift every ISO timestamp in the sample week (issued Mon Jan 11) by `days`. */
function shiftIso(value: unknown, days: number): unknown {
  if (typeof value === 'string' && /^2027-01-1[12]T/.test(value)) return new Date(Date.parse(value) + days * DAY).toISOString().replace('.000Z', 'Z');
  if (Array.isArray(value)) return value.map((v) => shiftIso(v, days));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shiftIso(v, days)]));
  return value;
}
const SAMPLE = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/weather/eccc-citypage-sample-week-2027-01-11.json'), 'utf8'));
/** A Monday city page (issued 5 am MT that day) for a Monday run `days` after/before Jan 11. */
const mondayPage = (days: number) => shiftIso(SAMPLE, days);
/** A Thursday city page: the sample's Thu..Sun periods, plus Sun night..Tue so >= 5 days. */
function thursdayPage(days: number): unknown {
  const page = shiftIso(SAMPLE, days + 3) as { properties: { forecastGroup: { forecasts: Array<{ period: { value: { en: string; fr: string } } }> } } };
  const f = page.properties.forecastGroup.forecasts;
  const thuOn = f.slice(6); // Thursday .. Sunday
  const copy = (src: number, name: string) => { const p = structuredClone(f[src]); p.period.value = { en: name, fr: name }; return p; };
  page.properties.forecastGroup.forecasts = [...thuOn, copy(1, 'Sunday night'), copy(0, 'Monday'), copy(1, 'Monday night'), copy(2, 'Tuesday')];
  return page;
}
const NO_ALERTS = { type: 'FeatureCollection', features: [] };

const BRANDING_ENV = {
  DIGEST_MAILING_ADDRESS: '4825 Mount Royal Gate SW, Calgary, AB T3E 6K6',
  DIGEST_SENDER_NAME: 'Calgary Watch',
  DIGEST_SUPPORT_EMAIL: 'hello@calgarywatch.ca',
};

/** Where a saved address resolves: 201 23 AV NE, a few hundred metres from the Tuxedo incidents. */
const HOME = { lat: 51.0735, lng: -114.0560 };
const GEOCODE = { '201 23 AV NE': HOME };

// ── Inventory (src/generated/discovery-index.json in the child's cwd) ─────

function event(id: string, title: string, start: number, categories: string[], extra: Record<string, unknown> = {}, verifiedAt = start - 5 * DAY) {
  const verified = new Date(verifiedAt).toISOString();
  return {
    kind: 'event', id, slug: id, title, summary: title, description: `${title}.`, categories, tags: [],
    sources: [{ name: 'Organizer', url: `https://example.org/${id}`, kind: 'official', retrievedAt: verified }],
    status: 'published', verification: 'source-feed', verifiedAt: verified, fetchedAt: verified, updatedAt: verified,
    start: new Date(start).toISOString(), end: new Date(start + 2 * HOUR).toISOString(), timezone: 'America/Edmonton',
    pricing: 'paid', organizer: 'Organizer', address: 'Calgary', venue: 'Ironwood Stage', neighbourhood: 'Inglewood', cancelled: false,
    ...extra,
  };
}
/** Listings for the week starting Monday `mon` (epoch of Mon 09:00 MT). */
function weekListings(mon: number) {
  // Midnight Monday in Calgary (UTC-6), then Calgary wall-clock hours.
  const at = (dayOffset: number, hourMt: number) => mon - 9 * HOUR + dayOffset * DAY + hourMt * HOUR;
  // Checked against the organizer the day before the Monday run (fresh for 14 days).
  const v = mon - DAY;
  return [
    event(`jazz-${mon}`, 'Late-night jazz at the Ironwood', at(4, 20), ['music'], {}, v),
    event(`phil-${mon}`, 'Calgary Phil plays Beethoven 7', at(5, 19), ['music'], { venue: 'Jack Singer Concert Hall', neighbourhood: 'Downtown Commercial Core' }, v),
    event(`kids-${mon}`, 'Family storytime and crafts', at(5, 10), ['family'], { pricing: 'free' }, v),
    event(`skate-${mon}`, 'Skate the lagoon at Bowness Park', at(6, 13), ['outdoors'], { pricing: 'free', neighbourhood: 'Bowness' }, v),
    event(`talk-${mon}`, 'Author talk: Calgary winters', at(9, 19), ['learning'], {}, v),
  ];
}
function inventoryDir(entities: unknown[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'cw-e2e-'));
  mkdirSync(join(dir, 'src/generated'), { recursive: true });
  writeFileSync(join(dir, 'src/generated/discovery-index.json'), JSON.stringify({ generatedAt: 'e2e', entities, occurrences: [] }));
  return dir;
}

// ── Incidents ─────────────────────────────────────────────────────────────

function incident(id: string, over: Record<string, unknown>) {
  return {
    title: `Report ${id}`, description: 'Body', category: 'crime', neighborhood: 'Beltline', lat: 51.0374, lng: -114.0781,
    name: 'A neighbour', verified_status: 'unverified', report_count: 1, visibility: 'public', data_source: 'community',
    ...over,
  };
}
function incidentsFor(now: number) {
  return {
    [`beltline-1-${now}`]: incident('b1', { timestamp: now - 2 * DAY }),
    [`beltline-2-${now}`]: incident('b2', { timestamp: now - 3 * DAY, category: 'traffic' }),
    [`tuxedo-1-${now}`]: incident('t1', { neighborhood: 'Tuxedo Park', lat: HOME.lat + 0.002, lng: HOME.lng, timestamp: now - 1 * DAY }),
    [`tuxedo-2-${now}`]: incident('t2', { neighborhood: 'Tuxedo Park', lat: HOME.lat - 0.001, lng: HOME.lng + 0.001, timestamp: now - 4 * DAY, category: 'infrastructure' }),
    [`demo-${now}`]: incident('demo', { data_source: 'demo', timestamp: now - 1 * DAY, title: 'Demo report' }),
  };
}

// ── Readers ───────────────────────────────────────────────────────────────

type Doc = Record<string, unknown>;
const monday = (over: Doc = {}): Doc => ({ weeklyDigestOptIn: true, weeklyDigestOptInAt: CONSENT, digestWelcomeSentAt: WELCOMED, digestUnsubToken: 'a'.repeat(32), ...over });
const thursday = (over: Doc = {}): Doc => ({ eventsDigestOptIn: true, eventsDigestOptInAt: CONSENT, eventsWelcomeSentAt: WELCOMED + 3 * DAY, eventInterests: ['music'], digestUnsubToken: 'a'.repeat(32), ...over });

const READERS: Record<string, Doc> = {
  // Monday list only
  m_home: monday({ address: '201 23 AV NE', neighborhood: 'Tuxedo Park' }),
  m_comm: monday({ neighborhood: 'Beltline' }),
  m_comm_lower: monday({ neighborhood: 'beltline' }),
  m_city: monday({}),
  m_quiet: monday({ neighborhood: 'Bridgeland', digestCategories: ['weather'] }),
  m_typed_addr: monday({ neighborhood: '201 23 AV NE' }),
  m_welcome: monday({ digestWelcomeSentAt: null, neighborhood: 'Beltline' }),
  m_legacy_consent: monday({ weeklyDigestOptInAt: null, digestPromptedAt: CONSENT - DAY, neighborhood: 'Beltline' }),
  m_no_consent: monday({ weeklyDigestOptInAt: null }),
  m_unsub: monday({ neighborhood: 'Beltline' }),
  m_unsub_resub: monday({ neighborhood: 'Beltline', weeklyDigestOptInAt: Date.UTC(2027, 0, 2) }),
  m_off: monday({ weeklyDigestOptIn: false }),
  m_dupe: monday({ neighborhood: 'Beltline', weeklyDigestOptInAt: CONSENT + DAY }),
  m_bad_email: monday({}),
  m_no_token: monday({ neighborhood: 'Beltline', digestUnsubToken: undefined }),
  // Both lists
  b_combined: { ...monday({ neighborhood: 'Beltline' }), ...thursday(), combinedIntroSentAt: null },
  b_combined_again: { ...monday({ neighborhood: 'Beltline' }), ...thursday(), combinedIntroSentAt: WELCOMED + 7 * DAY },
  b_fallback: { ...monday({ neighborhood: 'Beltline' }), ...thursday({ eventInterests: ['sports'] }) },
  b_home: { ...monday({ address: '201 23 AV NE' }), ...thursday({ eventInterests: ['family', 'outdoors'] }) },
  b_welcome: { ...monday({ digestWelcomeSentAt: null, neighborhood: 'Beltline' }), ...thursday({ eventsWelcomeSentAt: null }) },
  b_events_no_ts: { ...monday({ neighborhood: 'Beltline' }), ...thursday({ eventsDigestOptInAt: null }) },
  b_events_unsub: { ...monday({ neighborhood: 'Beltline' }), ...thursday() },
  b_leaves_monday: { ...monday({ neighborhood: 'Beltline' }), ...thursday() },
  // Thursday list only
  t_picks: thursday({ neighborhood: 'Inglewood' }),
  t_first: thursday({ eventsWelcomeSentAt: null, eventInterests: ['family'] }),
  t_fallback: thursday({ eventInterests: ['food'] }),
  t_going: thursday({ eventInterests: [] }),
  t_unsub: thursday(),
  t_no_ts: thursday({ eventsDigestOptInAt: null }),
  t_off: thursday({ eventsDigestOptIn: false }),
  t_joins_monday_late: thursday(),
  // Monday-only on Monday, joins Thursday on Tuesday
  m_joins_thursday: monday({ neighborhood: 'Beltline' }),
};

function users(): Record<string, Doc> {
  const out: Record<string, Doc> = {};
  for (const [uid, d] of Object.entries(READERS)) {
    const clean = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined));
    out[uid] = { uid, email: `${uid.replace(/_/g, '.')}@example.com`, displayName: `Reader ${uid}`, ...clean };
  }
  out.m_dupe.email = 'M.Comm@example.com '; // same inbox as m_comm, different case/space
  out.m_bad_email.email = 'not-an-email';
  return out;
}

function seed(now: number): Record<string, Record<string, Doc>> {
  return {
    users: users(),
    incidents: incidentsFor(now),
    digest_unsubscribes: {
      m_unsub: { uid: 'm_unsub', token: 'a'.repeat(32), requestedAt: Date.UTC(2027, 0, 1), processedAt: null },
      m_unsub_resub: { uid: 'm_unsub_resub', token: 'a'.repeat(32), requestedAt: Date.UTC(2027, 0, 1), processedAt: null },
    },
    events_digest_unsubscribes: {
      t_unsub: { uid: 't_unsub', token: 'a'.repeat(32), requestedAt: Date.UTC(2027, 0, 5), processedAt: null },
      b_events_unsub: { uid: 'b_events_unsub', token: 'a'.repeat(32), requestedAt: Date.UTC(2027, 0, 3), processedAt: null },
    },
    event_rsvps: {
      r1: { uid: 't_going', eventId: `phil-${MON1}` },
    },
  };
}

// ── Runner ────────────────────────────────────────────────────────────────

interface Email { to: string[]; subject: string; html: string; text: string; headers: Record<string, string>; reply_to?: string; attachments: string[] }
interface RunOut { db: Record<string, Record<string, Doc>>; emails: Email[]; pushes: unknown[]; fetches: Array<{ host: string }>; exitCode: number; stdout: string; status: number | null }

function run(script: 'weekly' | 'events' | 'alerts', opts: { now: number; db: Record<string, Record<string, Doc>>; inventory?: unknown[]; weather?: { citypage: unknown; alerts?: unknown } | null; env?: Record<string, string> }): RunOut {
  const dir = inventoryDir(opts.inventory ?? []);
  const stateIn = join(dir, 'state.json');
  const out = join(dir, 'out.json');
  writeFileSync(stateIn, JSON.stringify({ db: opts.db }));
  let wx = '';
  if (opts.weather) { wx = join(dir, 'wx.json'); writeFileSync(wx, JSON.stringify(opts.weather)); }
  const file = script === 'alerts' ? 'scripts/alerts/send.ts' : `scripts/digest/${script}.ts`;
  const res = spawnSync(process.execPath, ['--import', TSX, '--import', join(FIX, 'preload.mjs'), join(ROOT, file)], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 90_000,
    env: {
      PATH: process.env.PATH ?? '',
      TSX_TSCONFIG_PATH: join(ROOT, 'tsconfig.json'),
      E2E_STATE_IN: stateIn, E2E_OUT: out, E2E_NOW: String(opts.now), E2E_WX: wx, E2E_GEOCODE: JSON.stringify(GEOCODE),
      FIREBASE_SERVICE_ACCOUNT: '{}', RESEND_API_KEY: 're_fake_e2e_not_a_key', DIGEST_THROTTLE_MS: '0',
      ...BRANDING_ENV,
      ...opts.env,
    },
  });
  const stdout = `${res.stdout}\n${res.stderr}`;
  let parsed: Omit<RunOut, 'stdout' | 'status'>;
  try { parsed = JSON.parse(readFileSync(out, 'utf8')); } catch { throw new Error(`${script} produced no output:\n${stdout}`); }
  return { ...parsed, stdout, status: res.status };
}

const to = (uid: string) => `${uid.replace(/_/g, '.')}@example.com`;
const mailFor = (r: RunOut, uid: string) => r.emails.filter((e) => e.to[0].toLowerCase() === to(uid));
const one = (r: RunOut, uid: string): Email => {
  const m = mailFor(r, uid);
  assert.equal(m.length, 1, `${uid}: expected exactly one email, got ${m.length}\n${r.stdout.split('\n').filter((l) => l.includes(uid)).join('\n')}`);
  return m[0];
};
const none = (r: RunOut, uid: string) => assert.equal(mailFor(r, uid).length, 0, `${uid}: expected no email, got ${mailFor(r, uid).map((e) => e.subject).join(' | ')}`);
const hasNewLook = (e: Email) => e.html.includes('cw-new-look');
const textNewLook = (e: Email) => e.text.includes(NEW_LOOK_NOTE.heading);
type Kind = 'welcome' | 'digest' | 'combined' | 'events';
function kindOf(e: Email): Kind {
  const unsub = e.headers['List-Unsubscribe'] ?? '';
  if (unsub.includes('list=all')) return 'combined';
  if (unsub.includes('list=events')) return 'events';
  return e.subject === WELCOME.subject ? 'welcome' : 'digest';
}
const newLookCount = (emails: Email[], uid: string) => emails.filter((e) => e.to[0].toLowerCase() === to(uid) && hasNewLook(e)).length;

// ── The launch week ───────────────────────────────────────────────────────

const WX_MON1 = { citypage: mondayPage(-7), alerts: NO_ALERTS };
const WX_THU1 = { citypage: thursdayPage(-7), alerts: NO_ALERTS };

let mon1: RunOut;
let thu1: RunOut;
let mon2: RunOut;
let thu2: RunOut;
let monNoWx: RunOut;

describe('email v4 e2e: launch week (Mon Jan 4 / Thu Jan 7 2027)', () => {
  before(() => {
    mon1 = run('weekly', { now: MON1, db: seed(MON1), inventory: weekListings(MON1), weather: WX_MON1 });
    // Between Monday and Thursday: one reader joins Thursday, one leaves Monday
    // from the web (profile flag flipped by the settings page, not the queue).
    const db = structuredClone(mon1.db);
    Object.assign(db.users.m_joins_thursday, { eventsDigestOptIn: true, eventsDigestOptInAt: MON1 + DAY, eventInterests: ['music'] });
    Object.assign(db.users.b_leaves_monday, { weeklyDigestOptIn: false, weeklyDigestOptInAt: null });
    db.event_rsvps.r1 = { uid: 't_going', eventId: `phil-${MON1}` };
    thu1 = run('events', { now: THU1, db, inventory: weekListings(MON1), weather: WX_THU1 });
    mon2 = run('weekly', { now: MON2, db: { ...structuredClone(thu1.db), incidents: incidentsFor(MON2) }, inventory: weekListings(MON2), weather: { citypage: mondayPage(0), alerts: NO_ALERTS } });
    thu2 = run('events', { now: THU2, db: structuredClone(mon2.db), inventory: weekListings(MON2), weather: { citypage: thursdayPage(0), alerts: NO_ALERTS } });
    monNoWx = run('weekly', { now: MON1, db: seed(MON1), inventory: weekListings(MON1), weather: null });
    if (process.env.E2E_DUMP) writeFileSync(process.env.E2E_DUMP, JSON.stringify({ mon1, thu1, mon2, thu2 }));
  });

  it('every run exits cleanly, with no network except fixtures', () => {
    for (const [name, r] of Object.entries({ mon1, thu1, mon2, thu2, monNoWx })) {
      assert.equal(r.status, 0, `${name} exit ${r.status}\n${r.stdout}`);
      assert.equal(r.exitCode, 0, `${name} exitCode`);
      for (const f of r.fetches) assert.ok(['api.resend.com', 'api.weather.gc.ca', 'dd.weather.gc.ca', 'data.calgary.ca'].includes(f.host), f.host);
    }
    assert.match(mon1.stdout, /2027-W01 is the new-look week/);
    assert.match(thu1.stdout, /2027-W01 is the new-look week/);
    assert.doesNotMatch(mon2.stdout, /new-look week/);
    assert.doesNotMatch(thu2.stdout, /new-look week/);
  });

  describe('Monday Jan 4', () => {
    it('Monday-only, home address: brief scoped to home, new look, Thursday offered', () => {
      const e = one(mon1, 'm_home');
      assert.equal(kindOf(e), 'digest');
      assert.match(e.subject, /near you this week/);
      assert.ok(hasNewLook(e) && textNewLook(e));
      assert.doesNotMatch(e.text, /201 23 AV NE/i, 'the street address never reaches the body');
      assert.equal(mon1.db.digest_sends['m_home_2027-W01'].newLook, true);
    });
    it('Monday-only, community: "in Beltline", demo reports never counted', () => {
      const e = one(mon1, 'm_comm');
      assert.equal(e.subject, '2 reports in Beltline this week');
      assert.doesNotMatch(e.html, /Demo report/);
    });
    it('lower-case community reads as "Beltline"', () => {
      assert.equal(one(mon1, 'm_comm_lower').subject, '2 reports in Beltline this week');
    });
    it('city reader (no area): city-wide brief', () => {
      const e = one(mon1, 'm_city');
      assert.match(e.subject, /Calgary/);
      assert.equal(mon1.db.digest_sends['m_city_2027-W01'].ring, 'across Calgary');
    });
    it('quiet week (topic filter, nothing matched): quiet subject, still gets the hello', () => {
      const e = one(mon1, 'm_quiet');
      assert.equal(e.subject, 'A quiet week across Calgary');
      assert.ok(hasNewLook(e));
    });
    it('address typed into the area field: placed as home, never printed as an area', () => {
      const e = one(mon1, 'm_typed_addr');
      assert.match(e.subject, /near you this week/);
      assert.doesNotMatch(e.subject + e.text, /201 23/);
    });
    it('first email is the welcome: no new-look note, lifecycle stamped', () => {
      const e = one(mon1, 'm_welcome');
      assert.equal(kindOf(e), 'welcome');
      assert.ok(!hasNewLook(e) && !textNewLook(e));
      assert.equal(typeof mon1.db.users.m_welcome.digestWelcomeSentAt, 'number');
      assert.equal(mon1.db.digest_sends['m_welcome_2027-W01'].kind, 'welcome');
      assert.equal(mon1.db.digest_sends['m_welcome_2027-W01'].newLook, undefined);
    });
    it('welcome caption carries today\'s Environment Canada weather', () => {
      assert.match(one(mon1, 'm_welcome').html, /It lands every Monday morning\. Today in Calgary: high /);
    });
    it('legacy consent (no weeklyDigestOptInAt) is recovered and mailed', () => {
      one(mon1, 'm_legacy_consent');
      assert.equal(mon1.db.users.m_legacy_consent.weeklyDigestOptInAtSource, 'recovered');
    });
    it('no consent evidence, opted out, bad address: never mailed', () => {
      none(mon1, 'm_no_consent');
      none(mon1, 'm_off');
      assert.equal(mon1.emails.filter((e) => e.to[0] === 'not-an-email').length, 0);
    });
    it('pending unsubscribe is honoured before selection; a newer re-consent wins', () => {
      none(mon1, 'm_unsub');
      assert.equal(mon1.db.users.m_unsub.weeklyDigestOptIn, false);
      assert.equal(mon1.db.digest_unsubscribes.m_unsub.outcome, 'unsubscribed');
      one(mon1, 'm_unsub_resub');
      assert.equal(mon1.db.digest_unsubscribes.m_unsub_resub.outcome, 'superseded-by-new-consent');
    });
    it('two accounts on one inbox get one email', () => {
      const same = mon1.emails.filter((e) => e.to[0].trim().toLowerCase() === 'm.comm@example.com');
      assert.equal(same.length, 1);
    });
    it('a reader with no unsubscribe token gets one minted before the send', () => {
      const e = one(mon1, 'm_no_token');
      const token = mon1.db.users.m_no_token.digestUnsubToken as string;
      assert.match(token, /^[0-9a-f]{32}$/);
      assert.ok(e.headers['List-Unsubscribe'].includes(`t=${token}`));
    });

    it('both lists: the combined "Your week", new look, first-combined intro stamped', () => {
      const e = one(mon1, 'b_combined');
      assert.equal(kindOf(e), 'combined');
      assert.ok(hasNewLook(e) && textNewLook(e));
      const row = mon1.db.digest_sends['b_combined_2027-W01'];
      assert.equal(row.kind, 'combined');
      assert.equal(row.newLook, true);
      assert.equal(row.eventsMode, 'picks');
      assert.equal(typeof mon1.db.users.b_combined.combinedIntroSentAt, 'number');
      assert.match(e.html, /Late-night jazz|Calgary Phil/);
    });
    it('both lists, nothing matched their interests: combined with "what else is on"', () => {
      const e = one(mon1, 'b_fallback');
      assert.equal(kindOf(e), 'combined');
      assert.equal(mon1.db.digest_sends['b_fallback_2027-W01'].eventsMode, 'fallback');
    });
    it('both lists, home address: combined, brief scoped to home', () => {
      const e = one(mon1, 'b_home');
      assert.equal(kindOf(e), 'combined');
      assert.equal(mon1.db.digest_sends['b_home_2027-W01'].ring !== 'across Calgary', true);
    });
    it('both lists, first email: one welcome covering both, Thursday list stamped', () => {
      const e = one(mon1, 'b_welcome');
      assert.equal(kindOf(e), 'welcome');
      assert.ok(!hasNewLook(e));
      assert.equal(mon1.db.digest_sends['b_welcome_2027-W01'].coversEvents, true);
      assert.equal(typeof mon1.db.users.b_welcome.eventsWelcomeSentAt, 'number');
    });
    it('both lists but Thursday consent has no timestamp: plain Monday brief', () => {
      assert.equal(kindOf(one(mon1, 'b_events_no_ts')), 'digest');
    });
    it('Thursday opt-out filed before Monday: plain brief, no picks', () => {
      const e = one(mon1, 'b_events_unsub');
      assert.equal(kindOf(e), 'digest');
      assert.equal(mon1.db.users.b_events_unsub.eventsDigestOptIn, false);
    });
    it('Thursday-only readers get nothing on Monday', () => {
      for (const uid of Object.keys(READERS).filter((u) => u.startsWith('t_'))) none(mon1, uid);
    });
    it('weather: the week-ahead row is in every Monday brief and combined, credited to ECCC', () => {
      for (const uid of ['m_comm', 'm_city', 'b_combined']) assert.match(one(mon1, uid).text, /Environment Canada/, uid);
    });
    it('weather outage: the same readers get the same emails, with no weather at all', () => {
      assert.deepEqual(monNoWx.emails.map((e) => [e.to[0], e.subject]).sort(), mon1.emails.map((e) => [e.to[0], e.subject]).sort());
      for (const e of monNoWx.emails) {
        assert.doesNotMatch(e.text, /Environment Canada|Today in Calgary/, e.to[0]);
        assert.ok(!e.attachments.some((c) => c.startsWith('cw-wx-')), `${e.to[0]} carries no weather glyph`);
      }
    });
    it('every email: List-Unsubscribe, CASL footer, inline parts match cid references, under Gmail clip', () => {
      for (const e of mon1.emails) {
        assert.ok(e.headers['List-Unsubscribe'], e.to[0]);
        assert.ok(e.text.includes(BRANDING_ENV.DIGEST_MAILING_ADDRESS), `${e.to[0]} mailing address`);
        const cids = [...new Set([...e.html.matchAll(/cid:([^"')\s]+)/g)].map((m) => m[1]))].sort();
        assert.deepEqual([...e.attachments].sort(), cids, e.to[0]);
        assert.ok(Buffer.byteLength(e.html) < 100 * 1024, `${e.to[0]} ${Buffer.byteLength(e.html)} bytes`);
      }
    });
  });

  describe('Thursday Jan 7', () => {
    it('combined readers are skipped (Monday covered them); welcomed-both readers too', () => {
      for (const uid of ['b_combined', 'b_combined_again', 'b_fallback', 'b_home', 'b_welcome']) none(thu1, uid);
    });
    it('Thursday-only returning reader: picks, new look (first of the week)', () => {
      const e = one(thu1, 't_picks');
      assert.equal(kindOf(e), 'events');
      assert.ok(hasNewLook(e) && textNewLook(e));
      assert.equal(thu1.db.events_digest_sends['t_picks_2027-W01'].newLook, true);
    });
    it('Thursday first email: the Thursday hello, no new-look note, stamped', () => {
      const e = one(thu1, 't_first');
      assert.ok(!hasNewLook(e));
      assert.match(e.subject, /Your first Thursday picks/);
      assert.equal(typeof thu1.db.users.t_first.eventsWelcomeSentAt, 'number');
    });
    it('going reminder survives with no interests', () => {
      const e = one(thu1, 't_going');
      assert.match(e.subject, /Calgary Phil/);
    });
    it('opted out, no consent timestamp, pending unsubscribe: never mailed', () => {
      none(thu1, 't_off');
      none(thu1, 't_no_ts');
      none(thu1, 't_unsub');
      assert.equal(thu1.db.users.t_unsub.eventsDigestOptIn, false);
    });
    it('joined Thursday after getting Monday\'s new look: Thursday picks without a second hello', () => {
      const e = one(thu1, 'm_joins_thursday');
      assert.ok(!hasNewLook(e), 'said hello on Monday already');
    });
    it('Monday-only readers get nothing on Thursday', () => {
      for (const uid of ['m_home', 'm_comm', 'm_city', 'm_quiet', 'm_welcome']) none(thu1, uid);
    });
    it('weather: Thursday picks carry the ECCC credit', () => {
      assert.match(one(thu1, 't_picks').text, /Environment Canada/);
    });
  });

  describe('new-look note: exactly once per reader in W01, never after', () => {
    // b_leaves_monday is finding F1 (below): excluded here so the invariant
    // keeps guarding everybody else; F1 turns green when it is fixed.
    const KNOWN = new Set(['b.leaves.monday@example.com']);
    it('no reader sees it twice in the launch week', () => {
      const all = [...mon1.emails, ...thu1.emails];
      for (const uid of Object.keys(READERS).filter((u) => !KNOWN.has(to(u)))) assert.ok(newLookCount(all, uid) <= 1, `${uid} saw it ${newLookCount(all, uid)} times`);
    });
    it('every returning reader mailed in W01 saw it once', () => {
      const all = [...mon1.emails, ...thu1.emails];
      const returning = new Set(all.filter((e) => kindOf(e) !== 'welcome' && !/Your first Thursday picks/.test(e.subject)).map((e) => e.to[0].trim().toLowerCase()));
      for (const addr of [...returning].filter((a) => !KNOWN.has(a))) {
        const n = all.filter((e) => e.to[0].trim().toLowerCase() === addr && hasNewLook(e)).length;
        assert.equal(n, 1, `${addr} saw the new look ${n} times`);
      }
    });
    it('week 2 (Jan 11 / Jan 14): nobody sees it', () => {
      for (const e of [...mon2.emails, ...thu2.emails]) {
        assert.ok(!hasNewLook(e) && !textNewLook(e), `${e.to[0]} ${e.subject}`);
      }
      assert.ok(mon2.emails.length > 10 && thu2.emails.length > 0, 'week 2 actually sent');
    });
    it('week 2: last week\'s welcomes are now regular briefs / combined', () => {
      assert.equal(kindOf(one(mon2, 'm_welcome')), 'digest');
      assert.equal(kindOf(one(mon2, 'b_welcome')), 'combined');
    });
    it('a re-run of Monday W01 sends nobody anything twice', () => {
      const again = run('weekly', { now: MON1 + 2 * HOUR, db: structuredClone(mon1.db), inventory: weekListings(MON1), weather: WX_MON1 });
      assert.equal(again.emails.length, 0, again.emails.map((e) => e.to[0]).join(', '));
    });
    it('DIGEST_NEW_LOOK_WEEK=off removes it everywhere', () => {
      const off = run('weekly', { now: MON1, db: seed(MON1), inventory: weekListings(MON1), weather: null, env: { DIGEST_NEW_LOOK_WEEK: 'off' } });
      assert.ok(off.emails.length > 10);
      for (const e of off.emails) assert.ok(!hasNewLook(e), e.to[0]);
    });
  });

  describe('known findings (todo until fixed)', () => {
    it('F1: reader who leaves Monday (web settings) after the combined email gets Thursday picks again + a second hello', () => {
      const mondayMail = one(mon1, 'b_leaves_monday');
      assert.equal(kindOf(mondayMail), 'combined');
      assert.ok(hasNewLook(mondayMail));
      none(thu1, 'b_leaves_monday');
    });
    it('F2: fallback subject with one listing reads "1 things are on"', () => {
      const inv = weekListings(MON1).slice(0, 1);
      const r = run('events', { now: THU1, db: { users: { t_fallback: users().t_fallback } }, inventory: inv, weather: null });
      const e = one(r, 't_fallback');
      assert.doesNotMatch(e.subject, /\b1 things\b/, e.subject);
    });
    it('F8: first Thursday subject with one pick reads "1 things to do"', () => {
      const e = one(thu1, 't_first');
      assert.doesNotMatch(e.subject, /\b1 things\b/, e.subject);
    });
    it('F9: address-only Monday reader\'s subject ends "— Your Area"', () => {
      assert.doesNotMatch(one(mon1, 'm_typed_addr').subject, /Your Area/);
    });
    it('F3: DIGEST_LIMIT unset in the repo vars ("" in the job env) mails nobody on Thursday, 50 on Monday', () => {
      const thu = run('events', { now: THU1, db: structuredClone(mon1.db), inventory: weekListings(MON1), weather: null, env: { DIGEST_LIMIT: '' } });
      assert.ok(thu.emails.length > 0, 'Thursday sent nothing with DIGEST_LIMIT=""');
    });
  });
});

// ── Failure and rehearsal paths ───────────────────────────────────────────

describe('email v4 e2e: failures, dry runs, test sends, allowlist', () => {
  it('provider rejects a combined send: claim released, exit 1, Thursday then sends picks with the hello', () => {
    const m = run('weekly', { now: MON1, db: seed(MON1), inventory: weekListings(MON1), weather: null, env: { E2E_RESEND_FAIL: to('b_combined') } });
    assert.equal(m.exitCode, 1);
    none(m, 'b_combined');
    assert.equal(m.db.digest_sends['b_combined_2027-W01'], undefined, 'claim released');
    assert.equal(m.db.users.b_combined.combinedIntroSentAt, null, 'lifecycle not advanced');
    const t = run('events', { now: THU1, db: structuredClone(m.db), inventory: weekListings(MON1), weather: null });
    const e = one(t, 'b_combined');
    assert.ok(hasNewLook(e), 'first email of the week, so it says hello');
  });
  it('dry run: nothing transmitted, no ledger rows, no lifecycle stamps; the real run afterwards sends everyone', () => {
    const dry = run('weekly', { now: MON1, db: seed(MON1), inventory: weekListings(MON1), weather: null, env: { DIGEST_DRY_RUN: '1', RESEND_API_KEY: '' } });
    assert.equal(dry.status, 0, dry.stdout);
    assert.equal(dry.emails.length, 0);
    assert.equal(Object.keys(dry.db.digest_sends ?? {}).length, 0);
    assert.equal(dry.db.users.m_welcome.digestWelcomeSentAt, null);
    const real = run('weekly', { now: MON1, db: structuredClone(dry.db), inventory: weekListings(MON1), weather: null });
    assert.equal(real.emails.length, mon1.emails.length);
  });
  it('redirected test send: goes only to the tester, does not spend the week or the welcome', () => {
    const t = run('weekly', { now: MON1, db: seed(MON1), inventory: weekListings(MON1), weather: null, env: { DIGEST_TEST_EMAIL: 'qa@example.com', DIGEST_ONLY_UID: 'm_welcome' } });
    assert.deepEqual(t.emails.map((e) => e.to[0]), ['qa@example.com']);
    assert.equal(t.db.digest_sends?.['m_welcome_2027-W01'], undefined);
    assert.equal(t.db.users.m_welcome.digestWelcomeSentAt, null);
    const te = run('events', { now: THU1, db: seed(MON1), inventory: weekListings(MON1), weather: null, env: { DIGEST_TEST_EMAIL: 'qa@example.com', DIGEST_ONLY_UID: 't_first' } });
    assert.deepEqual(te.emails.map((e) => e.to[0]), ['qa@example.com']);
    assert.equal(te.db.users.t_first.eventsWelcomeSentAt, null);
  });
  it('allowlist: only listed inboxes are mailed; everybody else keeps their week', () => {
    const a = run('weekly', { now: MON1, db: seed(MON1), inventory: weekListings(MON1), weather: null, env: { DIGEST_ALLOWLIST: `${to('m_comm')},${to('b_combined')}` } });
    assert.deepEqual(a.emails.map((e) => e.to[0]).sort(), [to('b_combined'), to('m_comm')]);
    assert.equal(Object.keys(a.db.digest_sends ?? {}).length, 2);
    const t = run('events', { now: THU1, db: structuredClone(a.db), inventory: weekListings(MON1), weather: null, env: { DIGEST_ALLOWLIST: to('t_picks') } });
    assert.deepEqual(t.emails.map((e) => e.to[0]), [to('t_picks')]);
  });
  it('F10: a reader who just left Thursday is offered "Add Thursdays" in the same Monday', () => {
    assert.ok(!one(mon1, 'b_events_unsub').text.includes('Add Thursdays'));
  });
});

// ── Thursday with nothing on ──────────────────────────────────────────────

describe('email v4 e2e: Thursday with an empty inventory', () => {
  it('no email is better than an empty one; the week is not spent', () => {
    const r = run('events', { now: THU1, db: { users: { t_picks: users().t_picks } }, inventory: [], weather: null });
    assert.equal(r.status, 0, r.stdout);
    none(r, 't_picks');
    assert.equal(r.db.events_digest_sends?.['t_picks_2027-W01'], undefined);
  });
  it('Monday combined falls back to the plain brief, and Thursday then still sends', () => {
    const m = run('weekly', { now: MON1, db: { users: { b_combined: users().b_combined } }, inventory: [], weather: null });
    assert.equal(kindOf(one(m, 'b_combined')), 'digest');
    assert.ok(hasNewLook(one(m, 'b_combined')));
    const t = run('events', { now: THU1, db: structuredClone(m.db), inventory: weekListings(MON1), weather: null });
    const e = one(t, 'b_combined');
    assert.equal(kindOf(e), 'events');
    assert.ok(!hasNewLook(e), 'Monday already said hello');
  });
});

// ── Instant alerts ────────────────────────────────────────────────────────

describe('email v4 e2e: instant alerts', () => {
  const base = (over: Doc = {}): Doc => ({ alertsEnabled: true, neighborhood: 'Beltline', alertTimezone: 'America/Edmonton', alertLastSentAt: null, ...over });
  const alertUsers = (uids: Record<string, Doc>) => Object.fromEntries(Object.entries(uids).map(([uid, d]) => [uid, { uid, email: to(uid), ...d }]));
  const inc = (id: string, now: number, over: Record<string, unknown> = {}) => ({ [id]: incident(id, { timestamp: now - 30 * 60_000, ...over }) });

  it('daytime: community reader alerted, off / other-area / wrong-category readers not; cursor advanced', () => {
    const now = Date.UTC(2027, 0, 5, 18); // Tue 11:00 MT
    const r = run('alerts', {
      now,
      db: {
        users: alertUsers({
          a_on: base(), a_off: base({ alertsEnabled: false }), a_elsewhere: base({ neighborhood: 'Bowness' }),
          a_traffic_only: base({ alertCategories: ['traffic'] }), a_noemail: { ...base(), email: '' },
        }),
        incidents: inc('x1', now),
      },
    });
    assert.equal(r.status, 0, r.stdout);
    one(r, 'a_on');
    for (const uid of ['a_off', 'a_elsewhere', 'a_traffic_only']) none(r, uid);
    assert.equal(r.db.users.a_on.alertLastSentAt, now);
    assert.equal(r.db.users.a_off.alertLastSentAt, null);
  });

  it('quiet hours (22 to 7, Calgary clock): nothing at 23:30 MT, emergencies still go; delivered after quiet ends', () => {
    const night = Date.UTC(2027, 0, 6, 5, 30); // Tue 22:30 MT
    // Readers who have had an alert before (a cursor from Tuesday afternoon).
    const cursor = Date.UTC(2027, 0, 5, 22);
    const users0 = alertUsers({
      q_reader: base({ alertQuietStartHour: 22, alertQuietEndHour: 7, alertLastSentAt: cursor }),
      q_no_emerg: base({ alertQuietStartHour: 22, alertQuietEndHour: 7, alertEmergencyAlways: false, alertLastSentAt: cursor }),
    });
    const r = run('alerts', { now: night, db: { users: users0, incidents: inc('n1', night) } });
    assert.equal(r.status, 0, r.stdout);
    none(r, 'q_reader');
    none(r, 'q_no_emerg');
    assert.equal(r.db.users.q_reader.alertLastSentAt, cursor, 'cursor held during quiet hours');
    const morning = Date.UTC(2027, 0, 6, 14); // Wed 07:00 MT
    const r2 = run('alerts', { now: morning, db: structuredClone(r.db) });
    assert.match(one(r2, 'q_reader').subject, /Report n1/);
    const e = run('alerts', { now: night, db: { users: users0, incidents: inc('e1', night, { category: 'emergency', neighborhood: 'Bowness' }) } });
    one(e, 'q_reader');
    none(e, 'q_no_emerg');
  });

  it('quiet hours with no saved timezone are read in UTC (legacy): 22-7 UTC is 15:00-00:00 MT', () => {
    const afternoon = Date.UTC(2027, 0, 5, 23); // Tue 16:00 MT = 23:00 UTC
    const r = run('alerts', { now: afternoon, db: { users: alertUsers({ q_utc: base({ alertTimezone: undefined, alertQuietStartHour: 22, alertQuietEndHour: 7 }) }), incidents: inc('u1', afternoon) } });
    none(r, 'q_utc'); // documents current behaviour; see report
  });

  it('F7: a first-time alert reader loses quiet-hour reports older than 6 h (no cursor yet)', () => {
    const night = Date.UTC(2027, 0, 6, 5); // 23:00 MT
    const r = run('alerts', { now: night, db: { users: alertUsers({ q_new: base({ alertQuietStartHour: 22, alertQuietEndHour: 7 }) }), incidents: inc('early', night) } });
    none(r, 'q_new');
    const r2 = run('alerts', { now: Date.UTC(2027, 0, 6, 14), db: structuredClone(r.db) });
    one(r2, 'q_new');
  });

  it('F4: an emergency during quiet hours advances the cursor past the held neighbourhood reports', () => {
    const night = Date.UTC(2027, 0, 6, 6); // 23:00 MT
    const db = { users: alertUsers({ q: base({ alertQuietStartHour: 22, alertQuietEndHour: 7, alertLastSentAt: night - 2 * HOUR }) }), incidents: { ...inc('held', night), ...inc('emerg', night, { category: 'emergency', timestamp: night - 10 * 60_000 }) } };
    const r = run('alerts', { now: night, db });
    one(r, 'q');
    const r2 = run('alerts', { now: Date.UTC(2027, 0, 6, 14), db: structuredClone(r.db) });
    const e = one(r2, 'q');
    assert.match(e.text, /Report held/);
  });

  it('F5: a demo (sample) report is never alerted as real', () => {
    const now = Date.UTC(2027, 0, 5, 18);
    const r = run('alerts', { now, db: { users: alertUsers({ a_on: base() }), incidents: inc('d1', now, { data_source: 'demo' }) } });
    none(r, 'a_on');
  });

  it('F6: the run cap counts readers with nothing to send, so reader 51+ never gets an alert', () => {
    const now = Date.UTC(2027, 0, 5, 18);
    const many: Record<string, Doc> = {};
    for (let i = 0; i < 3; i++) many[`a_${i}_bowness`] = base({ neighborhood: 'Bowness' });
    many.z_beltline = base();
    const r = run('alerts', { now, db: { users: alertUsers(many), incidents: inc('c1', now) }, env: { DIGEST_LIMIT: '3' } });
    one(r, 'z_beltline');
  });
});
