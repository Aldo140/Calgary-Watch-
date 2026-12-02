import { doc, getDoc, serverTimestamp, Timestamp, type Firestore, type WriteBatch } from 'firebase/firestore';

/**
 * Per-account posting limits for resident reports, enforced by firestore.rules
 * (match /report_quota). Every report write carries an update to the
 * reporter's quota doc in the same batch, and the rules refuse the report
 * unless that update is valid. Keep these numbers in sync with the rules.
 */
export const REPORT_MIN_GAP_MS = 60_000;          // one report a minute
export const REPORT_DAILY_LIMIT = 5;               // five reports per rolling 24 h
const DAY_MS = 86_400_000;

export const REPORT_LIMIT_MESSAGE =
  'You have posted a lot of reports in a short time. Please wait a bit before posting another.';
export const REPORT_BLOCKED_MESSAGE =
  'This account can no longer post reports. Contact us if you think this is a mistake.';

type QuotaDoc = { windowStart?: Timestamp; count?: number; lastAt?: Timestamp };

/** Why a new report would be refused right now, or null when it can go. */
export function quotaProblem(quota: QuotaDoc | null, now = Date.now()): string | null {
  if (!quota?.lastAt) return null;
  if (now - quota.lastAt.toMillis() < REPORT_MIN_GAP_MS) return REPORT_LIMIT_MESSAGE;
  const windowStart = quota.windowStart?.toMillis() ?? 0;
  if (now - windowStart < DAY_MS && (quota.count ?? 0) >= REPORT_DAILY_LIMIT) return REPORT_LIMIT_MESSAGE;
  return null;
}

/**
 * Reads the reporter's quota and adds its next state to `batch`. Returns a
 * message instead when the report would be refused, so the form can say why
 * without a failed write. The server clock decides in the rules; the local
 * check here is only for a friendly message.
 */
export async function addReportQuota(db: Firestore, batch: WriteBatch, uid: string): Promise<string | null> {
  const ref = doc(db, 'report_quota', uid);
  const blocked = await getDoc(doc(db, 'blocked_reporters', uid)).then((b) => b.exists()).catch(() => false);
  if (blocked) return REPORT_BLOCKED_MESSAGE;
  const snap = await getDoc(ref).catch(() => null);
  const quota = (snap?.exists() ? snap.data() : null) as QuotaDoc | null;
  const problem = quotaProblem(quota);
  if (problem) return problem;
  const windowStart = quota?.windowStart?.toMillis() ?? 0;
  // The rules accept a fresh window from 23 h on and the old one until 24 h,
  // so switching at 23.5 h by the local clock tolerates 30 min of skew.
  const sameWindow = Boolean(quota) && Date.now() - windowStart < DAY_MS - 30 * 60_000;
  batch.set(ref, sameWindow
    ? { windowStart: quota!.windowStart, count: (quota!.count ?? 0) + 1, lastAt: serverTimestamp() }
    : { windowStart: serverTimestamp(), count: 1, lastAt: serverTimestamp() });
  return null;
}
