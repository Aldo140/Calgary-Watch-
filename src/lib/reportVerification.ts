/**
 * Automatic checking of neighbours' reports against the official feeds.
 *
 * Why this exists (2026-12-02 snapshot of the public incidents): every one of
 * the 22 real neighbour reports on the map still read "Unverified", and not
 * one had ever moved to "Several reports" or "Confirmed by neighbours". Two
 * things were missing:
 *
 *  1. Nothing compared a neighbour's report with the official records the
 *     ingest already holds (Calgary Police releases, 311 safety requests,
 *     511 Alberta, Environment Canada, Alberta Emergency Alerts). A stolen-car
 *     report and the police release about the same street sat side by side on
 *     the map as strangers.
 *  2. "I saw this too" taps were stored but never counted: the Cloud Function
 *     that summed them cannot deploy on the free Firebase plan, so
 *     feedback_corroborations was never written.
 *
 * The ingest job (admin credentials, every 30 minutes) now runs this check.
 * It only ever raises a report's standing, never lowers it, never touches a
 * report a moderator holds for review, and never says the police verified
 * anything: an official match is shown as "an official record nearby", with
 * the link, so the reader can judge it.
 *
 * Pure, so the rules are testable without Firestore.
 */

import type { CredibilityStatus, Incident, IncidentCategory, OfficialMatch, SourceType } from '../types';

export type { OfficialMatch };
import { aggregateFeedback, type IncidentFeedback } from './feedback';

/** An official record a report can be checked against (a feed row or a crime-board entry). */
export interface OfficialRecord {
  id: string;
  title: string;
  category: IncidentCategory;
  neighborhood?: string;
  lat: number;
  lng: number;
  timestamp: number;
  source_type?: SourceType;
  source_name?: string;
  source_url?: string;
}

/** How far and how long apart a record may be and still count, per report category. */
interface Window {
  radiusM: number;
  /** How long before the report an official record may be. */
  beforeMs: number;
  /** How long after the report (police releases often come a day or two later). */
  afterMs: number;
  /** Which official sources can speak to this kind of report. */
  sources: SourceType[];
  /** Report categories the official record may carry. */
  categories: IncidentCategory[];
  /** Police releases are often pinned to the community, not the street. */
  sameNeighbourhood?: SourceType[];
  /** How close and how near in time another neighbour's report must be. */
  neighbourRadiusM: number;
  neighbourWindowMs: number;
}

const H = 60 * 60 * 1000;

export const VERIFICATION_WINDOWS: Record<IncidentCategory, Window> = {
  crime: {
    radiusM: 800, beforeMs: 12 * H, afterMs: 72 * H,
    sources: ['calgary_police_crime', 'news_rss', 'calgary_open_data', 'alberta_emergency_alert'],
    categories: ['crime', 'emergency'],
    sameNeighbourhood: ['calgary_police_crime', 'news_rss'],
    neighbourRadiusM: 500, neighbourWindowMs: 24 * H,
  },
  emergency: {
    radiusM: 2000, beforeMs: 12 * H, afterMs: 24 * H,
    sources: ['alberta_emergency_alert', 'calgary_police_crime', 'news_rss'],
    categories: ['emergency', 'crime'],
    sameNeighbourhood: ['calgary_police_crime', 'news_rss'],
    neighbourRadiusM: 1500, neighbourWindowMs: 12 * H,
  },
  traffic: {
    radiusM: 500, beforeMs: 3 * H, afterMs: 6 * H,
    sources: ['511_alberta_traffic', 'calgary_open_data'],
    categories: ['traffic'],
    neighbourRadiusM: 400, neighbourWindowMs: 6 * H,
  },
  infrastructure: {
    radiusM: 500, beforeMs: 24 * H, afterMs: 48 * H,
    sources: ['calgary_open_data', 'calgary_water_main_breaks', 'calgary_infrastructure', 'enmax_power_outage'],
    categories: ['infrastructure'],
    neighbourRadiusM: 400, neighbourWindowMs: 24 * H,
  },
  weather: {
    // Weather alerts cover the whole city, so the radius is the city.
    radiusM: 40_000, beforeMs: 6 * H, afterMs: 6 * H,
    sources: ['env_canada_weather'],
    categories: ['weather'],
    neighbourRadiusM: 10_000, neighbourWindowMs: 6 * H,
  },
};

/** Only reports this recent are checked; older ones keep whatever they have. */
export const VERIFY_LOOKBACK_MS = 14 * 24 * H;

const RANK: Record<CredibilityStatus, number> = {
  pending_review: -1,
  unverified: 0,
  multiple_reports: 1,
  community_confirmed: 2,
};

export function distanceMetres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function norm(name: string | undefined): string {
  return (name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function hasPin(p: { lat: number; lng: number }): boolean {
  return Number.isFinite(p.lat) && Number.isFinite(p.lng) && !(p.lat === 0 && p.lng === 0);
}

type ReportFields = Pick<Incident, 'id' | 'category' | 'lat' | 'lng' | 'timestamp' | 'neighborhood'>;

/**
 * The best official record for a report: inside the category's radius and
 * time window, closest first, then nearest in time. Police and news releases
 * pinned to a community also count when they name the report's community.
 */
export function findOfficialMatch(report: ReportFields, officials: OfficialRecord[]): OfficialMatch | null {
  const w = VERIFICATION_WINDOWS[report.category];
  if (!w || !hasPin(report)) return null;
  let best: { rec: OfficialRecord; d: number | null; score: number } | null = null;
  for (const rec of officials) {
    if (!rec.source_type || !w.sources.includes(rec.source_type)) continue;
    if (!w.categories.includes(rec.category)) continue;
    const dt = rec.timestamp - report.timestamp;
    if (!Number.isFinite(dt) || dt < -w.beforeMs || dt > w.afterMs) continue;
    const d = hasPin(rec) ? distanceMetres(report, rec) : null;
    const near = d !== null && d <= w.radiusM;
    const sameCommunity = Boolean(w.sameNeighbourhood?.includes(rec.source_type))
      && norm(rec.neighborhood) !== '' && norm(rec.neighborhood) !== 'calgary'
      && norm(rec.neighborhood) === norm(report.neighborhood);
    if (!near && !sameCommunity) continue;
    // Distance first (a community-only match sorts after any pin match), then time.
    const score = (near ? d! : w.radiusM + 1) + Math.abs(dt) / H;
    if (!best || score < best.score) best = { rec, d: near ? d : null, score };
  }
  if (!best) return null;
  return {
    id: best.rec.id,
    title: best.rec.title,
    source_name: best.rec.source_name?.trim() || 'Official feed',
    ...(best.rec.source_url ? { source_url: best.rec.source_url } : {}),
    distance_m: best.d === null ? null : Math.round(best.d),
    minutes_apart: Math.round((best.rec.timestamp - report.timestamp) / 60_000),
  };
}

type NeighbourFields = ReportFields & Pick<Incident, 'authorUid'>;

/** Other neighbours (distinct accounts) who reported the same kind of thing close by, around the same time. */
export function neighbourCorroborators(report: NeighbourFields, others: NeighbourFields[]): number {
  const w = VERIFICATION_WINDOWS[report.category];
  if (!w || !hasPin(report)) return 0;
  const authors = new Set<string>();
  for (const o of others) {
    if (o.id === report.id || o.category !== report.category || !hasPin(o)) continue;
    if (!o.authorUid || o.authorUid === report.authorUid) continue;
    if (Math.abs(o.timestamp - report.timestamp) > w.neighbourWindowMs) continue;
    if (distanceMetres(report, o) > w.neighbourRadiusM) continue;
    authors.add(o.authorUid);
  }
  return authors.size;
}

export interface VerificationInput {
  report: Pick<Incident, 'verified_status' | 'report_count'>;
  officialMatch: OfficialMatch | null;
  neighbours: number;
  feedback: IncidentFeedback[];
}

export interface VerificationResult {
  verified_status: CredibilityStatus;
  report_count: number;
  feedback_total: number;
  feedback_corroborations: number;
  feedback_disputed: boolean;
  feedback_resolved: boolean;
  feedback_last_active: number | null;
  official_match: OfficialMatch | null;
}

/**
 * The standing a report has earned:
 *  - "Several reports": an official record lines up, or one other neighbour
 *    reported it or tapped "I saw this too".
 *  - "Confirmed by neighbours": two or more other neighbours back it, or one
 *    does and an official record lines up too.
 * Residents calling it resolved don't count against it here (that is shown
 * separately), but a report residents dispute is not raised on taps alone.
 * Never lowers a status, never touches one held for review.
 */
export function decideVerification(input: VerificationInput, now: number): VerificationResult {
  const agg = aggregateFeedback(input.feedback, now);
  const taps = agg.disputed || agg.resolvedByResidents ? 0 : agg.corroborations;
  const backers = taps + input.neighbours;
  const official = input.officialMatch !== null;

  let earned: CredibilityStatus = 'unverified';
  if (backers >= 2 || (official && backers >= 1)) earned = 'community_confirmed';
  else if (official || backers >= 1) earned = 'multiple_reports';

  const current = input.report.verified_status ?? 'unverified';
  const verified_status = current === 'pending_review' || RANK[current] >= RANK[earned] ? current : earned;

  return {
    verified_status,
    report_count: Math.max(input.report.report_count ?? 1, 1 + input.neighbours),
    feedback_total: agg.total,
    feedback_corroborations: agg.corroborations,
    feedback_disputed: agg.disputed,
    feedback_resolved: agg.resolvedByResidents,
    feedback_last_active: agg.lastActiveAt,
    official_match: input.officialMatch,
  };
}

/** The fields of a result that differ from what the report already carries (empty = no write). */
export function verificationPatch(report: Partial<Incident>, result: VerificationResult): Partial<VerificationResult> {
  const patch: Partial<VerificationResult> = {};
  if (result.verified_status !== report.verified_status) patch.verified_status = result.verified_status;
  if (result.report_count !== (report.report_count ?? 1)) patch.report_count = result.report_count;
  if (result.feedback_total !== (report.feedback_total ?? 0)) patch.feedback_total = result.feedback_total;
  if (result.feedback_corroborations !== (report.feedback_corroborations ?? 0)) patch.feedback_corroborations = result.feedback_corroborations;
  if (result.feedback_disputed !== (report.feedback_disputed ?? false)) patch.feedback_disputed = result.feedback_disputed;
  if (result.feedback_resolved !== (report.feedback_resolved ?? false)) patch.feedback_resolved = result.feedback_resolved;
  if (result.feedback_last_active !== (report.feedback_last_active ?? null)) patch.feedback_last_active = result.feedback_last_active;
  // A match, once found, is kept: feeds drop old rows, the report shouldn't forget.
  const had = report.official_match ?? null;
  if (result.official_match && (!had || had.id !== result.official_match.id)) {
    // Keep the earlier match unless the new one is strictly closer.
    const closer = !had || (result.official_match.distance_m ?? Infinity) < (had.distance_m ?? Infinity);
    if (closer) patch.official_match = result.official_match;
  }
  return patch;
}

/** One plain line for the report panel: what lines up, how far, how far apart in time. */
export function officialMatchLine(match: OfficialMatch): string {
  const where = match.distance_m === null
    ? 'in the same community'
    : match.distance_m < 100 ? 'at the same spot' : `${formatDistance(match.distance_m)} away`;
  const mins = match.minutes_apart;
  const abs = Math.abs(mins);
  const span = abs < 60 ? `${Math.max(1, abs)} min` : abs < 48 * 60 ? `${Math.round(abs / 60)} h` : `${Math.round(abs / 1440)} days`;
  const when = abs < 15 ? 'around the same time' : mins > 0 ? `${span} later` : `${span} earlier`;
  return `${match.source_name} posted a matching record ${where}, ${when}.`;
}

function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}
