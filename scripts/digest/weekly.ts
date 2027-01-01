/**
 * Calgary Watch — Weekly Digest Sender
 *
 * Run via GitHub Actions, Mondays:
 *   npx tsx scripts/digest/weekly.ts
 *
 * Required environment variables:
 *   FIREBASE_SERVICE_ACCOUNT   — JSON string of a Firebase service-account key
 *   RESEND_API_KEY             — Resend API key (not needed with DIGEST_DRY_RUN=1)
 *   DIGEST_MAILING_ADDRESS     — physical address; CASL requires it in every message
 *   DIGEST_SENDER_NAME         — who the message is from, in the footer
 *   DIGEST_SUPPORT_EMAIL       — a mailbox a person actually reads
 *
 * Optional:
 *   DIGEST_DRY_RUN=1           — render and log, transmit nothing
 *   DIGEST_TEST_EMAIL=you@…    — redirect every message to one address
 *   DIGEST_ONLY_UID=abc123     — restrict the run to a single account
 *   DIGEST_LIMIT=50            — hard ceiling on messages per run
 *   DIGEST_ORIGIN=https://…    — site origin used for links (default production)
 *
 * ── The order of operations matters ────────────────────────────────────────
 * Unsubscribes are processed BEFORE recipients are selected. Doing it the other
 * way round would mail somebody in the same run that acknowledged their request
 * to stop, which is precisely the failure CASL exists to prevent.
 *
 * ── On idempotency ─────────────────────────────────────────────────────────
 * Every send is claimed by creating `digest_sends/{uid}_{isoWeek}` with a
 * create-only transaction *before* the provider is called. GitHub Actions
 * re-runs jobs, humans press "Re-run failed jobs", and a timeout can leave a
 * run half-finished — without the claim, any of those mails the list twice. The
 * claim is taken first and released only on a failure that definitely never
 * reached the provider, because a duplicate email is worse than a missed one.
 *
 * ── On addresses ───────────────────────────────────────────────────────────
 * A saved street address is resolved to coordinates in memory and never written
 * back. `src/hooks/useHomeLocation.ts` made that choice for the browser and the
 * reasoning is identical here: we need the point for the length of one render,
 * not a precise residential coordinate sitting in the database forever.
 */

import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import { randomBytes } from 'node:crypto';

import {
  buildDigestSummary,
  consentRefusal,
  consentTimestamp,
  consentTimestampIsInferred,
  digestSendId,
  digestDeliveryKind,
  digestSubject,
  digestWeekKey,
  DIGEST_CONTEXT_MS,
  isValidUnsubToken,
  unsubscribeUrl,
  WEEK_MS,
  type DigestRecipient,
  type DigestSummary,
} from '../../src/lib/digest.js';
import { buildDigestAudienceForecast, normalizeDigestContribution, type DigestContribution } from '../../src/lib/digestPlanner.js';
import { aggregateFeedback, type IncidentFeedback } from '../../src/lib/feedback.js';
import { resolveHomeLocation, type HomeLocation } from '../../src/hooks/useHomeLocation.js';
import { looksLikeStreetAddress } from '../../src/lib/homeArea.js';
import { assertBrandingComplete, combinedEmailContent, renderCombinedHtml, renderCombinedText, renderDigestHtml, renderDigestText, renderWelcomeHtml, renderWelcomeText, warnIfClipped, type DigestBranding } from './render.js';
import { normalizeInterests, type EventInterestId, type Point } from '../../src/lib/eventPicks.js';
import { allUnsubscribeUrl, eventsConsentRefusal, eventsUnsubscribeUrl } from '../../src/lib/eventsDigest.js';
import { loadInventory, processEventsUnsubscribes, readerPicks, withLineups, type Inventory } from './eventsShared.js';
import { WELCOME } from './copy.js';
import { digestImages } from './art.js';
import { isNewLookWeek } from './newLook.js';
import { loadRunWeather } from './runWeather.js';
import { loadSenderConfig, sendDigestEmail, sleep } from './send.js';
import type { Incident } from '../../src/types/index.js';

const PRODUCTION_ORIGIN = 'https://calgarywatch.ca';
const SENDS = 'digest_sends';
const REPLY_ROUTES = 'digest_reply_routes';
const UNSUBS = 'digest_unsubscribes';
const PLANS = 'weekly_email_plans';

export function tokenizedReplyAddress(inbox: string | undefined, token: string): string | undefined {
  if (!inbox) return undefined;
  const match = inbox.trim().match(/^([^@]+)@([^@]+)$/);
  if (!match) return inbox;
  return `${match[1]}+${token}@${match[2]}`;
}

function initFirebase(): Firestore {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountJson) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT environment variable is not set.');
  }
  if (!getApps().length) {
    initializeApp({ credential: cert(JSON.parse(serviceAccountJson)) });
  }
  return getFirestore(process.env.VITE_FIRESTORE_DATABASE_ID || '(default)');
}

// ── Unsubscribes ────────────────────────────────────────────────────────────

/**
 * Honour every pending unsubscribe, then mark it honoured.
 *
 * The unsubscribe page cannot flip `weeklyDigestOptIn` itself — the rules only
 * let the owner write their own profile, and somebody clicking a link in an
 * email is by definition not signed in. So the page files a request that the
 * rules validate against the account's token, and this job is what actually
 * carries it out with admin credentials.
 *
 * Requests are stamped rather than deleted. CASL puts the burden of proving we
 * honoured a withdrawal on us, and a deleted document proves nothing.
 */
async function processUnsubscribes(db: Firestore): Promise<number> {
  const pending = await db.collection(UNSUBS).where('processedAt', '==', null).get();
  let honoured = 0;

  for (const request of pending.docs) {
    const uid = request.id;
    try {
      const requestData = request.data();
      const profileRef = db.collection('users').doc(uid);
      const profile = await profileRef.get();
      const requestedAt = typeof requestData.requestedAt === 'number' ? requestData.requestedAt : 0;
      const newConsentAt = profile.data()?.weeklyDigestOptIn === true
        && typeof profile.data()?.weeklyDigestOptInAt === 'number'
        ? profile.data()!.weeklyDigestOptInAt as number
        : 0;
      if (newConsentAt > requestedAt) {
        await request.ref.set({ processedAt: Date.now(), outcome: 'superseded-by-new-consent' }, { merge: true });
        console.log(`[digest] kept ${uid} subscribed: consent is newer than the opt-out request`);
        continue;
      }
      await profileRef.set({
        weeklyDigestOptIn: false,
        weeklyDigestOptInAt: null,
        digestUnsubscribedAt: Date.now(),
        digestUnsubscribeSource: 'email-link',
      }, { merge: true });
      await request.ref.set({ processedAt: Date.now(), outcome: 'unsubscribed' }, { merge: true });
      honoured += 1;
      console.log(`[digest] unsubscribed ${uid}`);
    } catch (error) {
      // Leave the request pending so the next run retries it. Never swallow.
      console.error(`[digest] FAILED to honour unsubscribe for ${uid}:`, error);
      process.exitCode = 1;
    }
  }
  return honoured;
}

// ── Recipients ──────────────────────────────────────────────────────────────

type Loaded = DigestRecipient & {
  _address: string;
  _eventsOn: boolean;
  _eventsLeftAt: number | null;
  _eventsConsentOk: boolean;
  _interests: EventInterestId[];
  _combinedIntroSentAt: number | null;
  _eventsWelcomeSentAt: number | null;
};

/** Event picks inside the combined email cover Monday to Sunday. */
const COMBINED_DAYS = 7;
const COMBINED_PICKS = 5;

async function loadRecipients(db: Firestore): Promise<Loaded[]> {
  const onlyUid = process.env.DIGEST_ONLY_UID?.trim();
  const onlyEmail = process.env.DIGEST_ONLY_EMAIL?.trim().toLowerCase();
  if (onlyUid && onlyEmail) throw new Error('Set DIGEST_ONLY_UID or DIGEST_ONLY_EMAIL, not both.');
  const snapshot = onlyUid
    ? await db.collection('users').where('uid', '==', onlyUid).get()
    : onlyEmail
      ? await db.collection('users').where('email', '==', onlyEmail).get()
      : await db.collection('users').where('weeklyDigestOptIn', '==', true).get();

  return snapshot.docs.map((doc) => {
    const d = doc.data();
    return {
      uid: doc.id,
      email: typeof d.email === 'string' ? d.email : undefined,
      displayName: typeof d.displayName === 'string' ? d.displayName : undefined,
      neighborhood: typeof d.neighborhood === 'string' ? d.neighborhood : undefined,
      inferredNeighborhood: typeof d.inferredNeighborhood === 'string' ? d.inferredNeighborhood : undefined,
      weeklyDigestOptIn: d.weeklyDigestOptIn === true,
      weeklyDigestOptInAt: typeof d.weeklyDigestOptInAt === 'number' ? d.weeklyDigestOptInAt : null,
      // Older evidence of the same consent, for accounts that predate the
      // weeklyDigestOptInAt field. See consentTimestamp() in src/lib/digest.ts.
      digestPromptedAt: typeof d.digestPromptedAt === 'number' ? d.digestPromptedAt : null,
      onboardingCompletedAt: typeof d.onboardingCompletedAt === 'number' ? d.onboardingCompletedAt : null,
      piiConsentAt: typeof d.piiConsentAt === 'number' ? d.piiConsentAt : null,
      profileUpdatedAt: typeof d.profileUpdatedAt === 'number' ? d.profileUpdatedAt : null,
      digestCategories: Array.isArray(d.digestCategories) ? d.digestCategories : [],
      digestUnsubToken: typeof d.digestUnsubToken === 'string' ? d.digestUnsubToken : undefined,
      digestWelcomeSentAt: typeof d.digestWelcomeSentAt === 'number' ? d.digestWelcomeSentAt : null,
      // Kept out of DigestRecipient so it cannot reach a template by accident.
      _address: typeof d.address === 'string' ? d.address : '',
      // Already on the Thursday list? Then the Monday email doesn't offer it,
      // and (with valid consent) it becomes the combined "your week" email.
      _eventsOn: d.eventsDigestOptIn === true,
      // Left Thursday on purpose (email link or web settings)? Then Monday does not offer it back (QA round 2).
      _eventsLeftAt: typeof d.eventsDigestUnsubscribedAt === 'number' ? d.eventsDigestUnsubscribedAt : null,
      _eventsConsentOk: eventsConsentRefusal({
        uid: doc.id,
        email: typeof d.email === 'string' ? d.email : undefined,
        eventsDigestOptIn: d.eventsDigestOptIn === true,
        eventsDigestOptInAt: typeof d.eventsDigestOptInAt === 'number' ? d.eventsDigestOptInAt : null,
        eventInterests: [],
      }) === null,
      _interests: normalizeInterests(d.eventInterests),
      _combinedIntroSentAt: typeof d.combinedIntroSentAt === 'number' ? d.combinedIntroSentAt : null,
      _eventsWelcomeSentAt: typeof d.eventsWelcomeSentAt === 'number' ? d.eventsWelcomeSentAt : null,
    } as Loaded;
  });
}

/**
 * Mint the account's unsubscribe token the first time it is needed.
 *
 * Stored on the profile rather than signed, because the link has to be checked
 * by Firestore rules on a static site with nowhere to keep a signing key. 128
 * bits from a CSPRNG is not guessable, and it is scoped to one account: the uid
 * and the token must agree, so editing the URL unsubscribes nobody.
 */
async function ensureUnsubToken(db: Firestore, profile: DigestRecipient): Promise<string> {
  if (isValidUnsubToken(profile.digestUnsubToken)) return profile.digestUnsubToken!;
  const token = randomBytes(16).toString('hex');
  await db.collection('users').doc(profile.uid).set({ digestUnsubToken: token }, { merge: true });
  return token;
}

// ── Incidents ───────────────────────────────────────────────────────────────

/**
 * Four weeks of public reports, fetched once for the whole run.
 *
 * Fourteen days are required for the week-over-week count. The extra two weeks
 * let a quiet neighbourhood show a useful, explicitly dated local crime item
 * instead of filling the email with unrelated city infrastructure.
 */
/**
 * Reports per week for the three weeks before this one, oldest first, from
 * the 28 days already loaded. Only returned when every one of those weeks was
 * measured the same way as this one (same scope, same ring): a "usual range"
 * mixing a 1 km ring with a 3 km one would be a made-up comparison, so the
 * module is left out instead.
 */
function usualWeeks(input: Parameters<typeof buildDigestSummary>[0], current: DigestSummary): number[] | undefined {
  if (current.widenedToCity) return undefined;
  const weeks: number[] = [];
  for (const back of [3, 2, 1]) {
    const earlier = buildDigestSummary({ ...input, now: input.now - back * WEEK_MS });
    if (earlier.scope !== current.scope || earlier.ringLabel !== current.ringLabel || earlier.widenedToCity) return undefined;
    weeks.push(earlier.total);
  }
  return weeks;
}

async function loadRecentIncidents(db: Firestore, now: number): Promise<Incident[]> {
  // The explicit descending order is load-bearing, not cosmetic.
  //
  // An equality filter plus a range filter and NO orderBy makes Firestore ask
  // for an index ordered (visibility ASC, timestamp ASC) — which the project
  // does not have, so the first run against production died with
  // FAILED_PRECONDITION before a single message was built. Naming the order
  // the project already indexes (visibility ASC, timestamp DESC) serves the
  // same query from the existing composite, so no index has to be created or
  // deployed. Newest-first also happens to be the order the digest wants.
  const snapshot = await db.collection('incidents')
    .where('visibility', '==', 'public')
    .where('timestamp', '>=', now - DIGEST_CONTEXT_MS)
    .orderBy('timestamp', 'desc')
    .get();

  return snapshot.docs.map((doc) => {
    const d = doc.data();
    return { id: doc.id, ...d, lat: Number(d.lat), lng: Number(d.lng) } as Incident;
  });
}

/**
 * Resident corroboration per incident, from incident_feedback. Feedback is
 * small relative to the incident set, so one read of the collection is cheaper
 * than a per-incident query, and the aggregate reuses the same reducer the map
 * detail panel uses so the two never drift.
 */
async function loadCorroborations(db: Firestore, now: number): Promise<Map<string, number>> {
  const snapshot = await db.collection('incident_feedback').get();
  const byIncident = new Map<string, IncidentFeedback[]>();
  for (const doc of snapshot.docs) {
    const d = doc.data() as IncidentFeedback;
    if (!d?.incidentId) continue;
    const list = byIncident.get(d.incidentId);
    if (list) list.push(d);
    else byIncident.set(d.incidentId, [d]);
  }
  const out = new Map<string, number>();
  for (const [incidentId, docs] of byIncident) {
    out.set(incidentId, aggregateFeedback(docs, now).corroborations);
  }
  return out;
}

async function loadWeeklyContribution(db: Firestore, weekKey: string): Promise<DigestContribution | undefined> {
  const snapshot = await db.collection(PLANS).doc(weekKey).get();
  if (!snapshot.exists || snapshot.data()?.status !== 'published') return undefined;
  const contribution = normalizeDigestContribution(snapshot.data());
  if (!contribution) {
    console.warn(`[digest] ${weekKey} has an invalid planner contribution; sending the default brief`);
    return undefined;
  }
  return contribution;
}

// ── Run ─────────────────────────────────────────────────────────────────────

async function run(): Promise<void> {
  const now = Date.now();
  const weekKey = digestWeekKey(now);
  const origin = process.env.DIGEST_ORIGIN?.trim() || PRODUCTION_ORIGIN;
  console.log(`[digest] ${weekKey} — starting ${new Date(now).toISOString()}`);

  const sender = loadSenderConfig();
  const branding: DigestBranding = {
    mailingAddress: process.env.DIGEST_MAILING_ADDRESS ?? '',
    senderName: process.env.DIGEST_SENDER_NAME ?? '',
    supportEmail: process.env.DIGEST_SUPPORT_EMAIL ?? '',
    origin,
  };
  // Fail on the legal requirements before a single document is touched. The
  // renderer checks these too, but by then a ledger claim has been taken and
  // the failure is per-recipient noise rather than one clear line at the top.
  // Dry runs are checked as well — a rehearsal that skips the check is not one.
  assertBrandingComplete(branding);

  if (sender.dryRun) console.log('[digest] DRY RUN — nothing will be transmitted');
  if (sender.testRecipient) console.log(`[digest] TEST MODE — all mail → ${sender.testRecipient}`);
  if (sender.testRecipient && !process.env.DIGEST_ONLY_UID?.trim() && !process.env.DIGEST_ONLY_EMAIL?.trim()) {
    throw new Error('A live redirected test must set DIGEST_ONLY_UID or DIGEST_ONLY_EMAIL to prevent duplicate test deliveries.');
  }
  if (sender.allowlist.length > 0) {
    console.log(`[digest] ALLOWLIST ACTIVE — only ${sender.allowlist.join(', ')} can be mailed`);
  } else {
    console.log('[digest] NO ALLOWLIST — every opted-in subscriber is in scope');
  }

  const db = initFirebase();
  if (!sender.inboundAddress) {
    const replyHealth = await db.collection('ingestion_health').doc('resend_inbound').get().catch(() => null);
    const discovered = replyHealth?.data()?.inboundAddress;
    if (typeof discovered === 'string' && discovered.includes('@')) {
      sender.inboundAddress = discovered;
      sender.replyTo = discovered;
      console.log(`[digest] reader replies route through ${discovered}`);
    }
  }

  const honoured = await processUnsubscribes(db);
  if (honoured > 0) console.log(`[digest] honoured ${honoured} unsubscribe(s)`);
  // Event-picks opt-outs too: the combined email carries picks, so somebody
  // who left that list since Thursday must not see them today.
  const honouredEvents = await processEventsUnsubscribes(db, 'digest');
  if (honouredEvents > 0) console.log(`[digest] honoured ${honouredEvents} event-picks unsubscribe(s)`);

  const loadedRecipients = await loadRecipients(db);
  console.log(`[digest] ${loadedRecipients.length} profile(s) flagged for the digest`);
  if (loadedRecipients.length === 0) return;
  if (sender.testRecipient && loadedRecipients.length !== 1) {
    throw new Error(`A redirected test must resolve exactly one subscriber; resolved ${loadedRecipients.length}.`);
  }

  // Freeze the audience before rendering or sending. This is the same planner
  // used by the admin forecast: consent, route priority, duplicate addresses,
  // allowlist and cap are resolved once, so a failure midway through cannot
  // pull an unplanned 17th or 51st person into the run.
  const forecast = buildDigestAudienceForecast(loadedRecipients, {
    allowlist: sender.testRecipient ? [] : sender.allowlist,
    limit: sender.limit,
  });
  const byUid = new Map(loadedRecipients.map((profile) => [profile.uid, profile]));
  const recipients = forecast.rows
    .filter((row) => row.status === 'scheduled')
    .map((row) => byUid.get(row.uid))
    .filter((profile): profile is Loaded => !!profile);
  const held = forecast.rows.length - recipients.length;
  console.log(`[digest] frozen plan — ${recipients.length} delivery attempt(s), ${held} held, cap ${forecast.limit}`);
  if (recipients.length === 0) return;

  const incidents = await loadRecentIncidents(db, now);
  console.log(`[digest] ${incidents.length} public report(s) in the last 28 days`);
  const corroborations = await loadCorroborations(db, now);
  console.log(`[digest] resident corroboration on ${corroborations.size} report(s)`);
  const contribution = await loadWeeklyContribution(db, weekKey);
  console.log(`[digest] opening contribution ${contribution ? `revision ${contribution.revision ?? 1}` : 'not scheduled'}`);
  // The one-time "new year, new look" hello: gated on this send's week key,
  // so a re-run of the same week carries it and the next week never does.
  const newLook = isNewLookWeek(weekKey);
  if (newLook) console.log(`[digest] ${weekKey} is the new-look week: returning readers get the hello`);
  // Weather: one city-wide fetch per run, shared by every reader (never a
  // reader's point). A failed or invalid fetch is "no weather" and the email
  // renders exactly as without it. DIGEST_WEATHER=off is the kill switch.
  const weather = await loadRunWeather(now, 'digest');

  // Addresses repeat across a household; resolve each one once per run.
  const geocodeCache = new Map<string, HomeLocation | null>();

  // The event inventory, only if somebody on this run gets the combined email.
  let inventory: Inventory | null = null;
  if (recipients.some((r) => r._eventsOn && r._eventsConsentOk)) {
    try {
      inventory = await withLineups(db, loadInventory());
      console.log(`[digest] event inventory ${inventory.generatedAt ?? 'unknown'}: ${inventory.entities.length} listings`);
    } catch (error) {
      // No inventory means no picks: everybody gets the plain Monday brief.
      console.error('[digest] could not load the event inventory; sending Monday briefs only:', error);
    }
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const profile of recipients) {
    const refusal = consentRefusal(profile);
    if (refusal) {
      console.log(`[digest] skip ${profile.uid}: ${refusal}`);
      skipped += 1;
      continue;
    }

    // Write the recovered date back, once. These accounts consented before the
    // field existed; persisting our best evidence now means the record stops
    // depending on a fallback chain and the next run reads it directly.
    if (consentTimestampIsInferred(profile)) {
      const recovered = consentTimestamp(profile)!;
      await db.collection('users').doc(profile.uid).set({
        weeklyDigestOptInAt: recovered,
        weeklyDigestOptInAtSource: 'recovered',
      }, { merge: true }).catch((error) => {
        console.error(`[digest] could not backfill consent date for ${profile.uid}:`, error);
      });
      console.log(`[digest] recovered consent date for ${profile.uid}`
        + ` (${new Date(recovered).toISOString().slice(0, 10)})`);
    }

    // Claim the week before doing anything that could send. A second run, a
    // manual re-run or an overlapping job all lose the race here rather than
    // in somebody's inbox.
    const replyToken = randomBytes(10).toString('hex');
    // A manual redirected proof must not collide with (or consume) Monday's
    // production ledger row. GitHub's run identity still gives the proof an
    // idempotent claim while it is being delivered.
    const claimWeekKey = sender.testRecipient
      ? `${weekKey}_test_${process.env.GITHUB_RUN_ID ?? replyToken}`
      : weekKey;
    const claim = db.collection(SENDS).doc(digestSendId(profile.uid, claimWeekKey));
    try {
      await claim.create({
        uid: profile.uid,
        weekKey,
        claimedAt: now,
        status: 'claimed',
        replyToken,
      });
    } catch {
      console.log(`[digest] skip ${profile.uid}: already sent for ${weekKey}`);
      skipped += 1;
      continue;
    }

    try {
      const typedArea = (profile.neighborhood ?? '').trim();
      const address = profile._address.trim() || (looksLikeStreetAddress(typedArea) ? typedArea : '');
      let home: HomeLocation | null = null;
      if (address) {
        if (!geocodeCache.has(address)) {
          geocodeCache.set(address, await resolveHomeLocation(address));
        }
        home = geocodeCache.get(address) ?? null;
      }

      const summary = buildDigestSummary({ incidents, profile, home, now, corroborations, categories: profile.digestCategories });
      const usual = usualWeeks({ incidents, profile, home, now, corroborations, categories: profile.digestCategories }, summary);
      const readerSince = profile.weeklyDigestOptInAt ?? null;
      const token = await ensureUnsubToken(db, profile);
      const unsubUrl = unsubscribeUrl(origin, profile.uid, token);

      // The first message anybody gets is the introduction, not a digest.
      // A brief arriving cold from a half-remembered signup reads as spam, so
      // one person gets one hello — tracked on the profile rather than by
      // counting ledger rows, because the flag survives a ledger cleanup and
      // costs no extra read.
      const isFirstEmail = digestDeliveryKind(profile) === 'welcome';

      // On both lists (and past the welcome)? Then this is the combined
      // "your week" email: both halves in one, and Thursday skips them.
      // Nothing on at all this week falls back to the plain Monday brief.
      const events = !isFirstEmail && inventory && profile._eventsOn && profile._eventsConsentOk
        ? await readerPicks({
          db, inventory, uid: profile.uid, interests: profile._interests,
          neighbourhood: profile.neighborhood || profile.inferredNeighborhood || '', address: profile._address,
          now: new Date(now), days: COMBINED_DAYS, limit: COMBINED_PICKS, fallbackLimit: 4,
          geocode: geocodeCache as Map<string, Point | null>,
        }).catch((error) => {
          console.error(`[digest] picks failed for ${profile.uid}; sending the Monday brief:`, error);
          return null;
        })
        : null;

      if (events && events.mode !== 'skip') {
        const combined = {
          summary,
          picks: events.picks,
          fallback: events.fallback,
          interests: profile._interests,
          area: events.area,
          displayName: profile.displayName,
          branding,
          contribution,
          newLook,
          weather,
          categories: profile.digestCategories,
          firstCombined: profile._combinedIntroSentAt == null,
          unsubscribeAllUrl: allUnsubscribeUrl(origin, profile.uid, token),
          unsubscribeMondayUrl: unsubUrl,
          unsubscribeEventsUrl: eventsUnsubscribeUrl(origin, profile.uid, token),
          usual,
          readerSince,
          recipient: profile.email!.trim(),
        };
        const content = combinedEmailContent(combined);
        const combinedHtml = renderCombinedHtml(combined);
        warnIfClipped('digest', profile.uid, combinedHtml);
        const result = await sendDigestEmail({
          to: profile.email!.trim(),
          subject: content.subject,
          html: combinedHtml,
          text: renderCombinedText(combined),
          unsubscribeUrl: combined.unsubscribeAllUrl,
          replyTo: tokenizedReplyAddress(sender.inboundAddress, replyToken) ?? sender.replyTo,
          inline: digestImages(combinedHtml),
        }, sender);
        const stats = `${summary.total} report(s) ${summary.ringLabel}, ${content.mode} picks: ${content.list.length} listed, ${events.picks.going.length} going`;
        if (result.skipped) {
          await claim.delete().catch(() => {});
          skipped += 1;
          console.log(`[digest] ${result.blocked ? 'blocked' : 'dry run'} ${profile.uid} — combined, ${stats}; claim released`);
        } else if (result.ok && sender.testRecipient) {
          sent += 1;
          await db.collection(REPLY_ROUTES).doc(replyToken).set({
            uid: profile.uid, weekKey, kind: 'combined', subject: content.subject, test: true,
            createdAt: Date.now(), expiresAt: Date.now() + 180 * 24 * 60 * 60 * 1000,
          });
          await claim.delete().catch(() => {});
          console.log(`[digest] test delivered for ${profile.uid} → ${sender.testRecipient} — combined, ${stats}; claim released`);
        } else if (result.ok) {
          sent += 1;
          await claim.set({
            status: 'sent', recipientEmail: profile.email!.trim(), sentAt: Date.now(), providerId: result.id ?? null, subject: content.subject,
            kind: 'combined', reportCount: summary.total, ring: summary.ringLabel,
            eventsMode: content.mode, picks: content.list.length, going: events.picks.going.length,
            ...(newLook ? { newLook: true } : {}),
          }, { merge: true });
          // Thursday reads `kind: 'combined'` on this row and skips them this week.
          const stamp = Date.now();
          await db.collection('users').doc(profile.uid).set({
            ...(profile._combinedIntroSentAt == null ? { combinedIntroSentAt: stamp } : {}),
            ...(profile._eventsWelcomeSentAt == null ? { eventsWelcomeSentAt: stamp } : {}),
          }, { merge: true });
          console.log(`[digest] sent ${profile.uid} — combined, ${stats}`);
        } else {
          failed += 1;
          await claim.delete().catch(() => {});
          console.error(`[digest] FAILED ${profile.uid}: ${result.error}`);
        }
        await sleep(sender.throttleMs);
        continue;
      }

      const render = isFirstEmail ? renderWelcomeHtml : renderDigestHtml;
      const renderText = isFirstEmail ? renderWelcomeText : renderDigestText;
      const shared = {
        summary,
        displayName: profile.displayName,
        unsubscribeUrl: unsubUrl,
        branding,
        contribution: isFirstEmail ? undefined : contribution,
        // Welcome readers' first email is already a hello; "new look" is for returning readers.
        newLook: !isFirstEmail && newLook,
        weather,
        offerThursday: !profile._eventsOn && profile._eventsLeftAt == null,
        categories: isFirstEmail ? undefined : profile.digestCategories,
        usual,
        readerSince,
        recipient: profile.email!.trim(),
      };

      const html = render(shared);
      warnIfClipped('digest', profile.uid, html);
      const email = {
        to: profile.email!.trim(),
        subject: isFirstEmail ? WELCOME.subject : digestSubject(summary),
        html,
        text: renderText(shared),
        unsubscribeUrl: unsubUrl,
        replyTo: tokenizedReplyAddress(sender.inboundAddress, replyToken) ?? sender.replyTo,
        // Exactly the covers and marks this body references, nothing more.
        inline: digestImages(html),
      };

      const result = await sendDigestEmail(email, sender);

      // Nothing left the building — a dry run, or a recipient the allowlist
      // refused. Release the claim.
      //
      // A claim that outlives a rehearsal is worse than no claim at all: the
      // week is marked spent, and the REAL Monday run skips everybody as
      // already sent. That turned the safest way to test into the one action
      // guaranteed to break the next live send, and left "remember to delete
      // the ledger rows afterwards" as a manual step nobody should be asked to
      // remember. The claim is still taken first, so the ordering that makes
      // duplicates impossible is exercised exactly as it will be in production.
      if (result.skipped) {
        await claim.delete().catch(() => {});
        skipped += 1;
        console.log(`[digest] ${result.blocked ? 'blocked' : 'dry run'} ${profile.uid}`
          + ` — ${summary.total} report(s) ${summary.ringLabel}, claim released`);
        continue;
      }
      if (result.ok) {
        sent += 1;
        // A redirected test proves the real rendered email without consuming
        // Monday's ledger entry or advancing this person's welcome lifecycle.
        // Otherwise a Sunday test would silently turn Monday's first welcome
        // into a recurring brief and the preview action would change production.
        if (sender.testRecipient) {
          // Keep only the reply-routing context after releasing the temporary
          // send claim. This lets an admin reply to a proof without making the
          // proof count as the subscriber's Monday delivery.
          await db.collection(REPLY_ROUTES).doc(replyToken).set({
            uid: profile.uid,
            weekKey,
            kind: isFirstEmail ? 'welcome' : 'digest',
            subject: email.subject,
            test: true,
            createdAt: Date.now(),
            expiresAt: Date.now() + 180 * 24 * 60 * 60 * 1000,
          });
          await claim.delete().catch(() => {});
          console.log(`[digest] test delivered for ${profile.uid} → ${sender.testRecipient}; claim released`);
          continue;
        }
        // A new reader on both lists gets one hello, here on Monday: the
        // welcome tells them Thursday picks are on, Thursday skips them this
        // week (`coversEvents`), and their first Thursday email is not a
        // second hello.
        const welcomesBoth = isFirstEmail && profile._eventsOn && profile._eventsConsentOk;
        await claim.set({
          status: 'sent',
          recipientEmail: email.to,
          sentAt: Date.now(),
          providerId: result.id ?? null,
          subject: email.subject,
          kind: isFirstEmail ? 'welcome' : 'digest',
          reportCount: summary.total,
          ring: summary.ringLabel,
          ...(welcomesBoth ? { coversEvents: true } : {}),
          // Thursday reads this and does not say hello twice in one week.
          ...(shared.newLook ? { newLook: true } : {}),
        }, { merge: true });
        if (isFirstEmail) {
          await db.collection('users').doc(profile.uid).set({
            digestWelcomeSentAt: Date.now(),
            ...(welcomesBoth && profile._eventsWelcomeSentAt == null ? { eventsWelcomeSentAt: Date.now() } : {}),
          }, { merge: true });
        }
        console.log(`[digest] sent ${profile.uid}${isFirstEmail ? ' (hello)' : ''}`
          + ` — ${summary.total} report(s) ${summary.ringLabel}`);
      } else {
        failed += 1;
        // The provider rejected it, so nothing was delivered — release the
        // claim so next week's run (or a re-run today) can try again.
        await claim.delete().catch(() => {});
        console.error(`[digest] FAILED ${profile.uid}: ${result.error}`);
      }
    } catch (error) {
      failed += 1;
      await claim.delete().catch(() => {});
      console.error(`[digest] FAILED ${profile.uid}:`, error);
    }

    await sleep(sender.throttleMs);
  }

  if (sent > recipients.length) throw new Error('Invariant failed: delivered more messages than the frozen plan.');
  console.log(`[digest] done — sent ${sent}, skipped ${skipped}, failed ${failed}`);
  if (failed > 0) process.exitCode = 1;
}

run().catch((error) => {
  console.error('[digest] fatal:', error);
  process.exit(1);
});
