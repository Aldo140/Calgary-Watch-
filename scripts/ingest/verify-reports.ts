/**
 * Check neighbours' reports against the official feeds and count "I saw this
 * too" taps. Runs inside the ingest job, which already holds this run's feed
 * rows in memory, so the official side costs one read (the crime board, for
 * police and news records older than this run's feeds).
 *
 * Rules: src/lib/reportVerification.ts. Writes only fields that changed.
 */

import type { Firestore } from 'firebase-admin/firestore';
import type { Incident } from '../../src/types/index.js';
import { CRIME_BOARD_DOC, isMemberReport, type BoardEntry } from '../../src/lib/crimeBoard.js';
import type { IncidentFeedback } from '../../src/lib/feedback.js';
import {
  decideVerification, findOfficialMatch, neighbourCorroborators, verificationPatch,
  VERIFY_LOOKBACK_MS, type OfficialRecord,
} from '../../src/lib/reportVerification.js';
import type { NormalizedIncident } from './types.js';

/** Enough for every neighbour report of the last two weeks (about 25 today, plus examples). */
const REPORT_LIMIT = 400;

export interface VerifySummary {
  checked: number;
  updated: number;
  raised: number;
  officialMatches: number;
  /** A crime or emergency report changed, so the crime board should rebuild. */
  boardChanged: boolean;
}

export function officialFromFeed(rows: NormalizedIncident[], docId: (key: string) => string, now: number): OfficialRecord[] {
  return rows.map((r) => ({
    id: docId(r.dedup_key),
    title: r.title,
    category: r.category,
    neighborhood: r.neighborhood,
    lat: r.lat,
    lng: r.lng,
    timestamp: r.timestamp ?? now,
    source_type: r.source_type,
    source_name: r.source_name,
    source_url: r.source_url,
  }));
}

async function boardOfficials(db: Firestore): Promise<OfficialRecord[]> {
  try {
    const snap = await db.collection(CRIME_BOARD_DOC.collection).doc(CRIME_BOARD_DOC.id).get();
    const entries = (snap.get('entries') as BoardEntry[] | undefined) ?? [];
    return entries
      .filter((e) => !e.member && (e.data_source === 'official' || e.data_source === 'system'))
      .map((e) => ({
        id: e.id, title: e.title, category: e.category, neighborhood: e.neighborhood,
        lat: Number(e.lat), lng: Number(e.lng), timestamp: Number(e.timestamp),
        source_type: e.source_type, source_name: e.source_name, source_url: e.source_url,
      }));
  } catch {
    return [];
  }
}

async function loadFeedback(db: Firestore, ids: string[]): Promise<Map<string, IncidentFeedback[]>> {
  const out = new Map<string, IncidentFeedback[]>();
  for (let i = 0; i < ids.length; i += 30) {
    const chunk = ids.slice(i, i + 30);
    const snap = await db.collection('incident_feedback').where('incidentId', 'in', chunk).get();
    for (const doc of snap.docs) {
      const d = doc.data() as IncidentFeedback;
      if (!d.incidentId) continue;
      const list = out.get(d.incidentId) ?? [];
      list.push(d);
      out.set(d.incidentId, list);
    }
  }
  return out;
}

export async function verifyCommunityReports(
  db: Firestore, fetched: NormalizedIncident[], docId: (key: string) => string,
): Promise<VerifySummary> {
  const now = Date.now();
  const summary: VerifySummary = { checked: 0, updated: 0, raised: 0, officialMatches: 0, boardChanged: false };

  // Equality filters only, so no composite index is needed. Confirmed reports
  // are left out: they have nothing higher to reach, and the confirmed set
  // holds every official feed row (thousands of reads).
  const snap = await db.collection('incidents')
    .where('visibility', '==', 'public')
    .where('verified_status', 'in', ['unverified', 'multiple_reports'])
    .limit(REPORT_LIMIT)
    .get();

  const reports = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as Incident)
    .filter((i) => isMemberReport(i) && Number(i.timestamp) >= now - VERIFY_LOOKBACK_MS && Number(i.timestamp) <= now + 60_000);
  if (reports.length === 0) return summary;

  const officials = [...officialFromFeed(fetched, docId, now), ...(await boardOfficials(db))];
  const feedback = await loadFeedback(db, reports.map((r) => r.id));

  for (const report of reports) {
    summary.checked++;
    const found = findOfficialMatch(report, officials);
    const result = decideVerification({
      report,
      officialMatch: found ?? report.official_match ?? null,
      neighbours: neighbourCorroborators(report, reports),
      feedback: feedback.get(report.id) ?? [],
    }, now);
    const patch = verificationPatch(report, result);
    if (Object.keys(patch).length === 0) continue;
    await db.collection('incidents').doc(report.id).update({ ...patch, verification_checked_at: now });
    summary.updated++;
    if (patch.official_match) summary.officialMatches++;
    if (patch.verified_status) {
      summary.raised++;
      console.log(`[verify] ${report.id} (${report.category}, ${report.neighborhood}): ${report.verified_status} → ${patch.verified_status}`
        + (result.official_match ? ` · ${result.official_match.source_name} ${result.official_match.distance_m ?? 'same community'}m` : ''));
    }
    if (report.category === 'crime' || report.category === 'emergency') summary.boardChanged = true;
  }
  return summary;
}
