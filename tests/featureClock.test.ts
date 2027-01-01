import test from 'node:test';
import assert from 'node:assert/strict';
import { CALGARY_PUB, CLUB_GRUPETTO } from '../src/content/features';
import { activePerk, featureNudge, nudgeWhen, scheduleNudge } from '../src/lib/featureClock';

const at = (iso: string) => Date.parse(iso);

test('pub deal is live in the afternoon and ends at 1 am', () => {
  const now = at('2027-01-06T20:48:00-06:00'); // Wednesday 8:48 pm
  const n = scheduleNudge(CALGARY_PUB, now)!;
  assert.equal(n.tone, 'live');
  assert.equal(n.line, 'Wings 50% off');
  assert.equal(nudgeWhen(n, now), 'ends in 4h 12m');
});

test('after midnight the previous day\'s deal is still on', () => {
  const now = at('2027-01-07T00:30:00-06:00'); // Thursday 12:30 am
  const n = scheduleNudge(CALGARY_PUB, now)!;
  assert.equal(n.line, 'Wings 50% off');
  assert.equal(nudgeWhen(n, now), 'ends in 30 min');
});

test('before opening it says when today\'s deal starts', () => {
  const now = at('2027-01-07T10:00:00-06:00'); // Thursday 10 am
  const n = scheduleNudge(CALGARY_PUB, now)!;
  assert.equal(n.tone, 'soon');
  assert.equal(n.line, 'Tacos $3.75 each');
  assert.equal(nudgeWhen(n, now), 'starts in 3h');
});

test('next class skips Sunday', () => {
  const now = at('2027-01-09T18:00:00-06:00'); // Saturday 6 pm, after the last class
  const n = scheduleNudge(CLUB_GRUPETTO, now)!;
  assert.equal(n.label, 'Next class');
  assert.match(n.line, /^7:30 am/);
  assert.equal(nudgeWhen(n, now), 'starts Mon 7:30 am');
});

test('next class later today', () => {
  const now = at('2027-01-05T15:20:00-06:00'); // Tuesday 3:20 pm
  const n = scheduleNudge(CLUB_GRUPETTO, now)!;
  assert.match(n.line, /^5:30 pm/);
  assert.equal(nudgeWhen(n, now), 'starts in 2h 10m');
});

test('draft perks stay hidden unless previewed', () => {
  const now = at('2027-01-05T12:00:00-06:00');
  assert.equal(activePerk(CALGARY_PUB, now), undefined);
  assert.ok(activePerk(CALGARY_PUB, now, true));
  assert.notEqual(featureNudge(CALGARY_PUB, now)?.tone, 'perk');
});

test('perk countdown reads in days', () => {
  const now = at('2027-01-20T12:00:00-06:00');
  const n = { tone: 'perk' as const, label: '', line: '', at: at('2027-02-01T00:00:00-06:00'), verb: 'left' as const };
  assert.equal(nudgeWhen(n, now), '12 days left');
});

test('no class on a closed holiday', () => {
  const now = at('2026-12-31T21:30:00-06:00'); // Thursday night, Jan 1 is a holiday
  const n = scheduleNudge(CLUB_GRUPETTO, now)!;
  assert.equal(nudgeWhen(n, now), 'starts Sat 7:30 am');
});
