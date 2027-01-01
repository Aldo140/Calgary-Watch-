/**
 * Claim approval email: sent once per approved claim, only for claims approved
 * after the feature shipped, and it only describes what's actually built.
 *
 * Run with: npm test
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { APPROVAL_EMAILS_SINCE, approvalEmail, approvalRecipients, missingListingFields, needsApprovalEmail } from '../src/lib/claimApprovalEmail.ts';
import { guaranteeProblems } from '../scripts/ops/lib/claimFacts.ts';
import { renderNotice } from '../scripts/digest/paper/notices.ts';
import { validateImages } from '../scripts/digest/images.ts';

const BRAND = { senderName: 'CalgaryWatch', mailingAddress: '1 Main St, Calgary AB', supportEmail: 'aldo@calgarywatch.ca', origin: 'https://calgarywatch.ca' };
const mail = (...a: Parameters<typeof approvalEmail>) => { const m = approvalEmail(...a); return { ...m, ...renderNotice(m.spec, BRAND) }; };

const claim = {
  uid: 'u1', entityId: 'biz-sample', entityTitle: 'Sample Bakery', entityPath: '/local/sample-bakery',
  name: 'Jordan Lee', workEmail: 'jordan@samplebakery.ca', accountEmail: 'jordan@gmail.com',
  status: 'approved', reviewedAt: APPROVAL_EMAILS_SINCE + 60_000,
};

describe('claim approval email', () => {
  it('is due only for approved claims reviewed after the cutoff and not yet emailed', () => {
    assert.equal(needsApprovalEmail(claim), true);
    assert.equal(needsApprovalEmail({ ...claim, status: 'pending' }), false);
    assert.equal(needsApprovalEmail({ ...claim, status: 'rejected' }), false);
    assert.equal(needsApprovalEmail({ ...claim, reviewedAt: APPROVAL_EMAILS_SINCE - 1 }), false);
    assert.equal(needsApprovalEmail({ ...claim, reviewedAt: null }), false);
    for (const s of ['sending', 'sent', 'failed', 'skipped'] as const) assert.equal(needsApprovalEmail({ ...claim, approvalEmailStatus: s }), false);
  });

  it('goes to the account email and a different work email, once each', () => {
    assert.deepEqual(approvalRecipients(claim), ['jordan@gmail.com', 'jordan@samplebakery.ca']);
    assert.deepEqual(approvalRecipients({ accountEmail: 'A@x.ca', workEmail: 'a@x.ca' }), ['A@x.ca']);
    assert.deepEqual(approvalRecipients({ accountEmail: 'a@x.ca', workEmail: 'not an email' }), ['a@x.ca']);
  });

  it('names the listing and links the listing, dashboard and claim page', () => {
    const m = mail(claim, {});
    assert.equal(m.subject, 'Sample Bakery is now verified on CalgaryWatch');
    assert.match(m.text, /Great news, Jordan\./);
    assert.match(m.text, /^CALGARYWATCH · For businesses/);
    for (const url of ['https://calgarywatch.ca/local/sample-bakery', 'https://calgarywatch.ca/plans', 'https://calgarywatch.ca/claim/biz-sample']) {
      assert.ok(m.text.includes(url), url);
      assert.ok(m.html.includes(url), url);
    }
    assert.match(m.text, /Verified · Confirmed by the organization/);
    assert.match(m.text, /business account/);
    assert.match(m.text, /1 Main St, Calgary AB/);
  });

  it('mentions the ranking weight only while it is switched on, and never promises placement', () => {
    const on = mail(claim, { priorityEnabled: true });
    const off = mail(claim, { priorityEnabled: false });
    assert.match(on.text, /more weight/);
    assert.doesNotMatch(off.text, /weight|priorit/);
    assert.deepEqual(guaranteeProblems(on.text), []);
    assert.doesNotMatch(on.text, /guarantee|top rank|always (shown|appear)|featured everywhere/i);
  });

  it('escapes the listing title in the HTML', () => {
    const m = mail({ ...claim, entityTitle: 'Tom & Jerry <Cafe>' }, {});
    assert.ok(m.html.includes('Tom &amp; Jerry &lt;Cafe&gt;'));
    assert.ok(!m.html.includes('<Cafe>'));
  });

  it('is the notice-register paper email: cover, approval seal, cid images only, one h1', () => {
    const m = mail({ ...claim, reviewedAt: Date.parse('2027-01-01T16:42:00Z') }, { now: Date.parse('2027-01-01T18:00:00Z') });
    assert.deepEqual(validateImages(m.html, m.inline), []);
    const cids = m.inline.map((i) => i.cid);
    assert.ok(cids.includes('cw-paper-cover-claim-approved'));
    assert.ok(cids.includes('cw-paper-seal-approved'));
    assert.equal((m.html.match(/<h1\b/g) ?? []).length, 1);
    assert.match(m.html, /Friday, January 1 · 10:42 am/);
    assert.match(m.html, />Approved</);
    assert.ok(Buffer.byteLength(m.html) < 100 * 1024);
    assert.doesNotMatch(m.html, /src="https?:/);
  });

  it('shows the owner preview only from real listing fields, and stats only at 5 or more', () => {
    const bare = mail(claim, { listing: { kicker: 'Beltline', missing: ['hours', 'photos'] } });
    assert.match(bare.html, /Add hours/);
    assert.match(bare.html, /Send photos/);
    assert.doesNotMatch(bare.html, /Add phone|Add website/);
    assert.match(bare.html, /One row is empty/);
    assert.doesNotMatch(bare.html, /last 30 days/);
    const full = mail(claim, { listing: { missing: [] } });
    assert.doesNotMatch(full.html, /Only you can see this part/);
    const low = mail(claim, { stats: { views: 4, searches: { count: 2, term: 'bread' } } });
    assert.doesNotMatch(low.html, /last 30 days/);
    const some = mail(claim, { stats: { views: 41, searches: { count: 3, term: 'bread' } } });
    assert.match(some.html, />41</);
    assert.doesNotMatch(some.html, /bread/);
    assert.equal(missingListingFields({ phone: '403', website: '', hours: undefined, images: [] }).join(), 'hours,website,photos');
    assert.deepEqual(missingListingFields(undefined), []);
  });

  it('never prints the full surname in the panel', () => {
    const m = mail(claim, {});
    assert.match(m.html, /Jordan L\./);
    assert.doesNotMatch(m.html, /Jordan Lee/);
  });

  it('runs hourly with the other admin queues and can send a sample', () => {
    const wf = readFileSync(new URL('../.github/workflows/discovery-actions.yml', import.meta.url), 'utf8');
    assert.match(wf, /scripts\/claims\/send-approval-emails\.ts/);
    assert.match(wf, /CLAIM_EMAIL_SAMPLE_TO/);
  });
});
