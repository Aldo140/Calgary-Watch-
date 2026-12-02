import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedSummary, replyNeedsYou } from '../scripts/ops/jobs/health';
import type { PartnerLead } from '../src/types/ops';

const reply = (over: Partial<NonNullable<PartnerLead['lastReply']>> = {}) => ({ at: 1, from: 'a@b.ca', subject: 'Re', text: 'Yes!', classification: 'interested' as const, suggestedSubject: '', suggestedBody: '', approved: false, sent: false, ...over });
const lead = (over: Partial<PartnerLead>) => ({ status: 'replied', doNotContact: false, lastReply: reply(), ...over }) as PartnerLead;

test('a reply answered by hand or with no reply on file is not "waiting"', () => {
  assert.equal(replyNeedsYou(lead({})), true);
  assert.equal(replyNeedsYou(lead({ lastReply: reply({ sent: true }) })), false, 'I answered myself / answered in Outlook');
  assert.equal(replyNeedsYou(lead({ lastReply: reply({ approved: true }) })), false, 'queued to send');
  assert.equal(replyNeedsYou(lead({ lastReply: null })), false);
  assert.equal(replyNeedsYou(lead({ status: 'contacted' })), false);
});

test('feed warnings read as sentences, not ids', () => {
  const now = 20 * 3_600_000;
  const text = feedSummary(
    ['calgary_311 has no recent successful publication', 'discovery_ingest reported an error'],
    new Map([['calgary_311', { lastSuccessAt: now - 12 * 3_600_000 }], ['discovery_ingest', { status: 'error', lastSuccessAt: now }]]),
    now,
  );
  assert.match(text, /live crime map is behind: 311 requests \(updated 12 h ago\)/);
  assert.match(text, /events and listings import \(last run failed\)/);
  assert.doesNotMatch(text, /calgary_311|no recent successful publication/);
});
