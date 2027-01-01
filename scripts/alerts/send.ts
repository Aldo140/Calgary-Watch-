/**
 * Instant incident alerts.
 *
 * The weekly digest is a scheduled recap; this is the sharp, between-digest
 * nudge for the few things worth interrupting a day for. It runs often (every
 * ~15 minutes), asks selectAlerts what — if anything — each opted-in reader
 * should hear about since we last wrote to them, and emails only those.
 *
 * Safety is inherited from the digest sender: it is DRY RUN unless a real key
 * is present, honours DIGEST_TEST_EMAIL redirection, and is capped per run. The
 * eligibility policy itself lives in src/lib/alerts.ts and is unit-tested; this
 * file is the plumbing around it.
 *
 * Environment:
 *   FIREBASE_SERVICE_ACCOUNT   — JSON string of a Firebase service-account key
 *   RESEND_API_KEY             — Resend key (omit with DIGEST_DRY_RUN=1)
 *   DIGEST_DRY_RUN=1           — render and log, transmit nothing
 *   DIGEST_TEST_EMAIL          — redirect every message to this address
 *   DIGEST_MAILING_ADDRESS, DIGEST_SENDER_NAME, DIGEST_SUPPORT_EMAIL
 *                              — CASL sender identity for the footer; the run
 *                                refuses to start without them (as the digest does)
 *   ALERT_ONLY_UID / ALERT_ONLY_EMAIL — restrict the run to one account
 *   ALERT_LOOKBACK_HOURS       — window for a first run / missing cursor (default 6)
 *
 * Run:  DIGEST_DRY_RUN=1 tsx scripts/alerts/send.ts
 */

import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import type { Firestore } from 'firebase-admin/firestore';

import type { Incident } from '../../src/types/index.js';
import { isWithinQuietHours, selectAlerts, alertPushContent } from '../../src/lib/alerts.js';
import { readAlertPreferences, type AlertProfileFields } from '../../src/lib/alertProfile.js';
import type { AlertPreferences } from '../../src/lib/alerts.js';
import { resolveHomeLocation, type HomeLocation } from '../../src/hooks/useHomeLocation.js';
import { alertOutgoingEmail, pickNearby } from './render.js';
import { assertPaperBranding, type Branding } from '../digest/paper/index.js';
import { loadSenderConfig, sendDigestEmail, sleep, type OutgoingEmail } from '../digest/send.js';
import { loadRunWarnings } from '../digest/runWeather.js';
import type { WeatherWarning } from '../digest/paper/weather.js';

const ORIGIN = 'https://calgarywatch.ca';
const DEFAULT_LOOKBACK_MS = 6 * 60 * 60 * 1000;
/**
 * The furthest back a catch-up run will look, however stale a reader's cursor
 * is. A schedule that was paused for a week should not replay a week of
 * reports the first time it wakes; it also bounds the incident read.
 */
const MAX_CATCHUP_MS = 72 * 60 * 60 * 1000;
/** Hard ceiling on the incident snapshot, newest kept. */
const INCIDENT_QUERY_LIMIT = 500;

function initFirebase(): Firestore {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountJson) throw new Error('FIREBASE_SERVICE_ACCOUNT environment variable is not set.');
  if (!getApps().length) initializeApp({ credential: cert(JSON.parse(serviceAccountJson)) });
  // The same database the weekly and Thursday senders read users from.
  return getFirestore(process.env.VITE_FIRESTORE_DATABASE_ID || '(default)');
}

interface AlertRecipient {
  uid: string;
  email: string;
  displayName?: string;
  profile: Record<string, unknown>;
  alertLastSentAt: number | null;
  /** Set when an emergency went out during quiet hours: the older cursor the held neighbourhood reports still run from. */
  alertHeldSince: number | null;
  pushTokens: string[];
  /** Saved street address, geocoded in memory (never stored) for "400 m from home". */
  address: string;
}

async function loadAlertRecipients(db: Firestore): Promise<AlertRecipient[]> {
  const onlyUid = process.env.ALERT_ONLY_UID?.trim();
  const onlyEmail = process.env.ALERT_ONLY_EMAIL?.trim().toLowerCase();
  const snapshot = onlyUid
    ? await db.collection('users').where('uid', '==', onlyUid).get()
    : await db.collection('users').where('alertsEnabled', '==', true).get();

  return snapshot.docs
    .map((doc) => {
      const d = doc.data();
      return {
        uid: doc.id,
        email: typeof d.email === 'string' ? d.email : '',
        displayName: typeof d.displayName === 'string' ? d.displayName : undefined,
        profile: d,
        alertLastSentAt: typeof d.alertLastSentAt === 'number' ? d.alertLastSentAt : null,
        alertHeldSince: typeof d.alertHeldSince === 'number' ? d.alertHeldSince : null,
        pushTokens: Array.isArray(d.pushTokens) ? d.pushTokens.filter((t: unknown): t is string => typeof t === 'string') : [],
        address: typeof d.address === 'string' ? d.address.trim() : '',
      };
    })
    .filter((r) => r.email && r.profile.alertsEnabled === true)
    .filter((r) => !onlyEmail || r.email.toLowerCase() === onlyEmail);
}

/**
 * Load every public report that could still be new to *someone* on this run.
 * The window has to reach back to the oldest recipient cursor — a fixed 6h
 * window silently drops everything between 6h ago and a staler cursor — but is
 * floored at MAX_CATCHUP so a long pause does not replay days of reports, and
 * capped at INCIDENT_QUERY_LIMIT rows.
 */
async function loadRecentIncidents(db: Firestore, now: number, earliestSince: number): Promise<Incident[]> {
  const envLookback = Number(process.env.ALERT_LOOKBACK_HOURS ?? '6') * 60 * 60 * 1000;
  const floor = now - MAX_CATCHUP_MS;
  const from = Math.max(floor, Math.min(earliestSince, now - Math.max(envLookback, DEFAULT_LOOKBACK_MS)));
  const snapshot = await db.collection('incidents')
    .where('visibility', '==', 'public')
    .where('timestamp', '>=', from)
    .orderBy('timestamp', 'desc')
    .limit(INCIDENT_QUERY_LIMIT)
    .get();
  return snapshot.docs.map((doc) => {
    const d = doc.data();
    return { id: doc.id, ...d, lat: Number(d.lat), lng: Number(d.lng) } as Incident;
  });
}

/**
 * The stop-press email for one reader. Home is geocoded only for readers who
 * are actually getting an alert this run, once per address (in memory, never
 * written anywhere), the same way the weekly digest does it. A failed lookup
 * just drops the distance line.
 */
async function renderAlert(
  recipient: AlertRecipient,
  alerts: Incident[],
  incidents: Incident[],
  prefs: AlertPreferences,
  now: number,
  branding: Branding,
  geocode: Map<string, HomeLocation | null>,
  weatherWarnings: WeatherWarning[] | null,
): Promise<OutgoingEmail> {
  let home: HomeLocation | null = null;
  if (recipient.address) {
    if (!geocode.has(recipient.address)) {
      geocode.set(recipient.address, await resolveHomeLocation(recipient.address).catch(() => null));
    }
    home = geocode.get(recipient.address) ?? null;
  }
  const nearby = pickNearby({ incidents, alerts, prefs, now, home });
  return alertOutgoingEmail(recipient.email, alerts, now, ORIGIN, {
    branding, prefs, home, nearby, recipient: recipient.email, fontsOrigin: ORIGIN, weatherWarnings,
  });
}

/**
 * Deliver a push to the reader's registered devices, alongside the email. Best
 * effort: a bad token is pruned, and any failure is swallowed so it never
 * blocks the run. A dry run logs and sends nothing.
 */
async function sendPush(recipient: AlertRecipient, alerts: Incident[], dryRun: boolean): Promise<void> {
  if (recipient.pushTokens.length === 0) return;
  const { title, body } = alertPushContent(alerts);
  if (dryRun) {
    console.log(`[alerts] dry run — would push to ${recipient.pushTokens.length} device(s) for ${recipient.uid}`);
    return;
  }
  try {
    const res = await getMessaging().sendEachForMulticast({
      tokens: recipient.pushTokens,
      notification: { title, body },
      data: { url: `${ORIGIN}/map` },
    });
    // Prune tokens the provider rejected as unregistered.
    const dead: string[] = [];
    res.responses.forEach((r, i) => { if (!r.success) dead.push(recipient.pushTokens[i]); });
    if (dead.length) {
      const { FieldValue } = await import('firebase-admin/firestore');
      await getFirestore(process.env.VITE_FIRESTORE_DATABASE_ID || '(default)').collection('users').doc(recipient.uid)
        .update({ pushTokens: FieldValue.arrayRemove(...dead) }).catch(() => {});
    }
  } catch (error) {
    console.warn(`[alerts] push failed ${recipient.uid}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function run(): Promise<void> {
  const config = loadSenderConfig(process.env);
  const branding: Branding = {
    mailingAddress: process.env.DIGEST_MAILING_ADDRESS ?? '',
    senderName: process.env.DIGEST_SENDER_NAME ?? '',
    supportEmail: process.env.DIGEST_SUPPORT_EMAIL ?? '',
    origin: ORIGIN,
  };
  // Every alert carries the sender identity and mailing address in its footer.
  // Fail once, clearly, before any document is read (dry runs included).
  assertPaperBranding(branding);
  if (config.dryRun) console.log('[alerts] DRY RUN — nothing will be transmitted');

  const db = initFirebase();
  const now = Date.now();
  const recipients = await loadAlertRecipients(db);
  console.log(`[alerts] ${recipients.length} account(s) with instant alerts on`);
  if (recipients.length === 0) return;

  const cursorFor = (r: AlertRecipient) => r.alertLastSentAt ?? now - DEFAULT_LOOKBACK_MS;
  const earliestSince = recipients.reduce((min, r) => Math.min(min, cursorFor(r), r.alertHeldSince ?? now), now);
  const incidents = await loadRecentIncidents(db, now, earliestSince);
  console.log(`[alerts] ${incidents.length} public report(s) since ${new Date(Math.max(earliestSince, now - MAX_CATCHUP_MS)).toISOString()}`);

  let sent = 0;
  let failed = 0;
  let cursorFailures = 0;
  const geocode = new Map<string, HomeLocation | null>();
  // ECCC warnings for the City of Calgary: fetched once, and only if this run
  // has an alert to send. A failure prints no line (DIGEST_WEATHER=off too).
  let warnings: Promise<WeatherWarning[] | null> | null = null;
  const weatherWarnings = () => (warnings ??= loadRunWarnings(now, 'alerts').catch(() => null));
  // The cap counts emails, not accounts: a reader with nothing new this run
  // does not use up a slot (QA round 2: reader 51 onwards never got an alert).
  let attempted = 0;
  let capped = 0;
  const live = !config.dryRun && !config.testRecipient;
  for (const recipient of recipients) {
    const prefs = readAlertPreferences(recipient.profile as AlertProfileFields);
    if (!prefs.enabled) continue;
    // Clamp the cursor to the catch-up floor so a very stale account does not
    // get a burst of everything the loaded window happens to contain.
    const since = Math.max(cursorFor(recipient), now - MAX_CATCHUP_MS);
    const reportsSince = recipient.alertHeldSince != null ? Math.max(Math.min(recipient.alertHeldSince, since), now - MAX_CATCHUP_MS) : since;
    const alerts = selectAlerts({ incidents, prefs, since, now, reportsSince }).slice(0, 5);
    if (alerts.length === 0) {
      // A reader with no cursor yet starts one, so a quiet night longer than
      // the 6 h first-run window does not drop the reports it held (QA round 2).
      if (recipient.alertLastSentAt == null && live) {
        await db.collection('users').doc(recipient.uid).set({ alertLastSentAt: since }, { merge: true })
          .catch((error) => console.warn(`[alerts] could not start a cursor for ${recipient.uid}: ${error instanceof Error ? error.message : String(error)}`));
      }
      continue;
    }
    if (attempted >= config.limit) { capped += 1; continue; }
    attempted += 1;
    // Quiet hours: only emergencies went out, so the neighbourhood reports
    // still run from the older cursor; a send outside quiet hours clears it.
    const heldSince = isWithinQuietHours(prefs, now) ? reportsSince : null;

    let email: OutgoingEmail;
    try {
      email = await renderAlert(recipient, alerts, incidents, prefs, now, branding, geocode, await weatherWarnings());
    } catch (error) {
      failed += 1;
      console.warn(`[alerts] render refused ${recipient.uid}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    if (config.testRecipient) email = { ...email, to: config.testRecipient };
    const result = await sendDigestEmail(email, config);
    if (result.ok && !result.skipped) {
      sent += 1;
      await sendPush(recipient, alerts, config.dryRun);
      // Advance the cursor only on a real send, so a dry run never suppresses
      // the next live run's alerts. A failure here means the same alerts resend
      // next run (a duplicate email), so it is surfaced, not swallowed.
      try {
        await db.collection('users').doc(recipient.uid).set({ alertLastSentAt: now, alertHeldSince: heldSince }, { merge: true });
      } catch (error) {
        cursorFailures += 1;
        console.warn(`[alerts] cursor NOT advanced for ${recipient.uid} — alerts may resend: ${error instanceof Error ? error.message : String(error)}`);
      }
      console.log(`[alerts] sent ${alerts.length} to ${recipient.uid}`);
    } else if (result.skipped) {
      await sendPush(recipient, alerts, true);
      console.log(`[alerts] dry run — would send ${alerts.length} to ${recipient.uid}`);
    } else {
      failed += 1;
      console.warn(`[alerts] failed ${recipient.uid}: ${result.error}`);
    }
    await sleep(config.throttleMs);
  }

  if (capped) console.warn(`[alerts] run cap ${config.limit} reached: ${capped} reader(s) with alerts wait for the next run`);
  console.log(`[alerts] done — ${sent} sent, ${failed} failed, ${cursorFailures} cursor write failure(s)`);
  if (failed > 0 || cursorFailures > 0) process.exitCode = 1;
}

run().catch((error) => {
  console.error('[alerts] fatal', error);
  process.exit(1);
});
