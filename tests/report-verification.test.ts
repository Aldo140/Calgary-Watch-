/**
 * Neighbours' reports checked against the official feeds.
 *
 * On 2026-12-02 every real neighbour report on the map read "Unverified": no
 * step compared them with the police, 311, 511 or weather records the ingest
 * already holds, and "I saw this too" taps were never counted (the Cloud
 * Function that summed them can't deploy on the free plan).
 *
 * Run with: npm test
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  decideVerification, findOfficialMatch, neighbourCorroborators, officialMatchLine, verificationPatch,
  type OfficialRecord,
} from '../src/lib/reportVerification.ts';
import type { IncidentFeedback } from '../src/lib/feedback.ts';

const NOW = 1_764_700_000_000;
const H = 3_600_000;
// Kensington, roughly.
const HERE = { lat: 51.0526, lng: -114.0870 };
// About 330 m east.
const NEAR = { lat: 51.0526, lng: -114.0823 };
// About 2.2 km east.
const FAR = { lat: 51.0526, lng: -114.0560 };

const report = {
  id: 'r1', category: 'crime' as const, ...HERE, timestamp: NOW - 2 * H,
  neighborhood: 'Hillhurst', authorUid: 'u1', verified_status: 'unverified' as const, report_count: 1,
};

function police(over: Partial<OfficialRecord> = {}): OfficialRecord {
  return {
    id: 'calgary_police_crime:1', title: 'Vehicle stolen in Hillhurst', category: 'crime',
    neighborhood: 'Hillhurst', ...NEAR, timestamp: NOW, source_type: 'calgary_police_crime',
    source_name: 'Calgary Police Service', source_url: 'https://newsroom.calgary.ca/x', ...over,
  };
}

function tap(uid: string, kind: IncidentFeedback['kind'] = 'saw_it'): IncidentFeedback {
  return { incidentId: 'r1', uid, kind, createdAt: NOW - H, updatedAt: NOW - H };
}

describe('findOfficialMatch', () => {
  it('matches a police record close by, a little later', () => {
    const m = findOfficialMatch(report, [police()]);
    assert.ok(m);
    assert.equal(m.source_name, 'Calgary Police Service');
    assert.ok(m.distance_m! > 250 && m.distance_m! < 400);
    assert.equal(m.minutes_apart, 120);
  });

  it('ignores records too far away, too early, or about something else', () => {
    assert.equal(findOfficialMatch(report, [police({ ...FAR, neighborhood: 'Bridgeland' })]), null);
    assert.equal(findOfficialMatch(report, [police({ timestamp: report.timestamp - 13 * H })]), null);
    assert.equal(findOfficialMatch(report, [police({ timestamp: report.timestamp + 73 * H })]), null);
    assert.equal(findOfficialMatch(report, [police({ category: 'traffic' })]), null);
    // A 511 road event can't speak to a crime report.
    assert.equal(findOfficialMatch(report, [police({ source_type: '511_alberta_traffic' })]), null);
  });

  it('accepts a police release pinned to the same community', () => {
    const m = findOfficialMatch(report, [police({ ...FAR })]);
    assert.ok(m);
    assert.equal(m.distance_m, null);
    assert.match(officialMatchLine(m), /in the same community/);
  });

  it('does not match by community for 311 rows, which are geocoded', () => {
    assert.equal(findOfficialMatch(report, [police({ ...FAR, source_type: 'calgary_open_data' })]), null);
  });

  it('prefers the closest record', () => {
    const m = findOfficialMatch(report, [police({ id: 'far', ...FAR }), police({ id: 'near' })]);
    assert.equal(m?.id, 'near');
  });

  it('treats a weather alert as city-wide', () => {
    const storm = { ...report, category: 'weather' as const };
    const m = findOfficialMatch(storm, [police({ category: 'weather', source_type: 'env_canada_weather', lat: 51.0447, lng: -114.0719 })]);
    assert.ok(m);
  });
});

describe('neighbourCorroborators', () => {
  it('counts distinct other accounts nearby, same kind, same day', () => {
    const others = [
      { ...report, id: 'a', authorUid: 'u2', ...NEAR },
      { ...report, id: 'b', authorUid: 'u2', ...NEAR }, // same person twice
      { ...report, id: 'c', authorUid: 'u3', ...NEAR, timestamp: report.timestamp + 3 * H },
      { ...report, id: 'd', authorUid: 'u1', ...NEAR }, // the reporter themself
      { ...report, id: 'e', authorUid: 'u4', ...FAR },
      { ...report, id: 'f', authorUid: 'u5', ...NEAR, category: 'traffic' as const },
    ];
    assert.equal(neighbourCorroborators(report, [report, ...others]), 2);
  });
});

describe('decideVerification', () => {
  const match = findOfficialMatch(report, [police()]);

  it('an official record alone makes it "Several reports", not confirmed', () => {
    assert.equal(decideVerification({ report, officialMatch: match, neighbours: 0, feedback: [] }, NOW).verified_status, 'multiple_reports');
  });

  it('one tap makes it "Several reports"; two make it confirmed', () => {
    assert.equal(decideVerification({ report, officialMatch: null, neighbours: 0, feedback: [tap('a')] }, NOW).verified_status, 'multiple_reports');
    assert.equal(decideVerification({ report, officialMatch: null, neighbours: 0, feedback: [tap('a'), tap('b', 'still_happening')] }, NOW).verified_status, 'community_confirmed');
  });

  it('an official record plus one neighbour confirms it', () => {
    const r = decideVerification({ report, officialMatch: match, neighbours: 1, feedback: [] }, NOW);
    assert.equal(r.verified_status, 'community_confirmed');
    assert.equal(r.report_count, 2);
  });

  it('taps on a disputed report do not raise it', () => {
    const r = decideVerification({ report, officialMatch: null, neighbours: 0, feedback: [tap('a'), tap('b'), tap('c', 'resolved')] }, NOW);
    assert.equal(r.verified_status, 'unverified');
    assert.equal(r.feedback_corroborations, 2);
    assert.equal(r.feedback_disputed, true);
  });

  it('never lowers a status and never touches one held for review', () => {
    const confirmed = { ...report, verified_status: 'community_confirmed' as const };
    assert.equal(decideVerification({ report: confirmed, officialMatch: null, neighbours: 0, feedback: [] }, NOW).verified_status, 'community_confirmed');
    const held = { ...report, verified_status: 'pending_review' as const };
    assert.equal(decideVerification({ report: held, officialMatch: match, neighbours: 3, feedback: [] }, NOW).verified_status, 'pending_review');
  });

  it('nothing lines up: nothing changes, so nothing is written', () => {
    const r = decideVerification({ report, officialMatch: null, neighbours: 0, feedback: [] }, NOW);
    assert.deepEqual(verificationPatch(report, r), {});
  });
});

describe('verificationPatch', () => {
  it('writes only what changed and keeps an earlier, closer match', () => {
    const closer = { id: 'x', title: 'Earlier', source_name: 'Calgary Police Service', distance_m: 50, minutes_apart: 30 };
    const stored = { ...report, verified_status: 'multiple_reports' as const, official_match: closer };
    const r = decideVerification({ report: stored, officialMatch: findOfficialMatch(report, [police()]), neighbours: 0, feedback: [] }, NOW);
    assert.deepEqual(verificationPatch(stored, r), {});
  });
});

describe('officialMatchLine', () => {
  it('reads plainly', () => {
    const m = findOfficialMatch(report, [police()])!;
    assert.equal(officialMatchLine(m), 'Calgary Police Service posted a matching record 330 m away, 2 h later.');
  });
});
