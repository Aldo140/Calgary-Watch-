/**
 * Vendor accounts: the saved profile's validation (mirrors firestore.rules),
 * the market-fit filter behind /vendor, and the gates on the application emails.
 *
 * Run with: npm test
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import type { Market, MarketOccurrence } from '../src/types/discovery.ts';
import { renderNotice } from '../scripts/digest/paper/notices.ts';
import { validateImages } from '../scripts/digest/images.ts';

const BRAND = { senderName: 'CalgaryWatch', mailingAddress: '1 Main St, Calgary AB', supportEmail: 'aldo@calgarywatch.ca', origin: 'https://calgarywatch.ca' };
import {
  PROFILE_FIELDS, PROFILE_LIMITS, VENDOR_MAIL_START, calgaryDay, cleanProfile, draftFromProfile, marketDaysFor, marketsWithoutDays,
  needsAdminAlert, needsConfirmation, presetRange, suitsCategory, vendorAdminAlertEmail, vendorConfirmationEmail, vendorProfileProblem,
  type MarketFitFilter, type VendorProfile,
} from '../src/lib/vendorAccount.ts';

const profile: VendorProfile = {
  businessName: 'Prairie Heat Sauce Co.', category: 'Prepared food', description: 'Small-batch hot sauce made in Calgary', website: 'https://prairieheat.ca',
  instagram: 'prairieheat', contactName: 'Sam Example', email: 'sam@prairieheat.ca', phone: '403-555-0100', updatedAt: 1,
};

describe('vendor profile validation', () => {
  it('accepts a complete profile', () => assert.equal(vendorProfileProblem(profile), ''));

  it('needs a business name and keeps every limit', () => {
    assert.match(vendorProfileProblem({ ...profile, businessName: ' ' }), /business name/);
    assert.match(vendorProfileProblem({ ...profile, description: 'x'.repeat(PROFILE_LIMITS.description + 1) }), /under 1200/);
    assert.match(vendorProfileProblem({ ...profile, phone: '1'.repeat(41) }), /phone/);
  });

  it('rejects unknown fields, missing fields, bad categories and bad emails', () => {
    assert.match(vendorProfileProblem({ ...profile, role: 'admin' } as unknown as VendorProfile), /field we don’t keep/);
    const { phone: _, ...noPhone } = profile;
    assert.match(vendorProfileProblem(noPhone), /missing a field/);
    assert.match(vendorProfileProblem({ ...profile, updatedAt: 'now' as unknown as number }), /date/);
    assert.match(vendorProfileProblem({ ...profile, category: 'Fireworks' }), /list/);
    assert.match(vendorProfileProblem({ ...profile, email: 'sam' }), /email/);
    assert.equal(vendorProfileProblem({ ...profile, category: '', email: '', website: '' }), '');
  });

  it('cleans what the form held: trims, caps, drops the @, lower-cases the email, forgets unknown categories', () => {
    const c = cleanProfile({ ...profile, businessName: `  ${'B'.repeat(200)} `, instagram: '@prairieheat', email: ' Sam@PrairieHeat.CA ', category: 'Fireworks' }, 42);
    assert.equal(c.businessName.length, 120);
    assert.equal(c.instagram, 'prairieheat');
    assert.equal(c.email, 'sam@prairieheat.ca');
    assert.equal(c.category, '');
    assert.equal(c.updatedAt, 42);
    assert.deepEqual(Object.keys(c).sort(), [...PROFILE_FIELDS].sort());
  });

  it('prefills an application but always asks dates and consent fresh', () => {
    const d = draftFromProfile(profile);
    assert.equal(d.businessName, profile.businessName);
    assert.equal(d.availability, '');
    assert.equal(d.agree, false);
    assert.equal(draftFromProfile(null, { name: 'Ana', email: 'ana@x.ca' }).contactName, 'Ana');
  });

  it('firestore.rules keeps profiles private and checks the same fields', () => {
    const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
    const block = rules.slice(rules.indexOf('match /vendor_profiles/'), rules.indexOf('match /vendor_messages/'));
    assert.match(block, /allow read: if isOwner\(uid\) \|\| isAdmin\(\)/);
    assert.match(block, /allow create, update: if isOwner\(uid\)/);
    for (const f of PROFILE_FIELDS) assert.ok(block.includes(`'${f}'`), f);
    for (const [k, n] of Object.entries(PROFILE_LIMITS)) assert.ok(block.includes(`${k}.size() <= ${n}`), k);
  });
});

const market = (id: string, tags: string[], extra: Partial<Market> = {}): Market => ({
  kind: 'market', id, slug: id, title: id, summary: '', description: '', categories: ['market'], tags, sources: [], status: 'published', verification: 'source-checked',
  updatedAt: '2026-12-01', address: 'Calgary', organizer: '', amenities: [], vendorIds: [], images: [], ...extra,
});
const occ = (marketId: string, start: string, end: string, cancelled = false): MarketOccurrence => ({
  id: `${marketId}-${start}`, marketId, start, end, timezone: 'America/Edmonton', cancelled, source: { name: 't', url: 'https://x.ca', kind: 'official' },
});

describe('market fit filter', () => {
  const now = new Date('2027-01-06T17:00:00Z'); // Wed Jan 6, 11 a.m. in Calgary (UTC-6 all year)
  const farmers = market('farmers', ['farmers market', 'weekly']);
  const makers = market('makers', ['makers', 'seasonal']);
  const hall = market('hall', ['public market', 'year-round', 'food hall']);
  const occs = [
    occ('farmers', '2027-01-06T08:00:00-06:00', '2027-01-06T09:00:00-06:00'), // already over today
    occ('farmers', '2027-01-09T09:00:00-06:00', '2027-01-09T14:00:00-06:00'), // Sat
    occ('makers', '2027-01-09T10:00:00-06:00', '2027-01-09T16:00:00-06:00'), // Sat
    occ('hall', '2027-01-13T09:00:00-06:00', '2027-01-13T17:00:00-06:00'), // Wed
    occ('makers', '2027-01-16T10:00:00-06:00', '2027-01-16T16:00:00-06:00', true), // cancelled
    occ('farmers', '2027-01-31T23:30:00-06:00', '2027-02-01T02:00:00-06:00'), // Sun night, still Jan 31 in Calgary
    occ('hall', '2027-02-06T09:00:00-06:00', '2027-02-06T17:00:00-06:00'), // Sat next month
  ];
  const all = [farmers, makers, hall];
  const base: MarketFitFilter = { from: '2027-01-06', to: '2027-03-31', days: [], type: '', indoorOnly: false, category: '' };

  it('uses Calgary days, not UTC', () => {
    assert.equal(calgaryDay('2027-02-01T05:30:00Z'), '2027-01-31');
    assert.equal(calgaryDay('2027-02-01T06:30:00Z'), '2027-02-01');
  });

  it('presets: weekends this month and next, rolling windows', () => {
    assert.deepEqual(presetRange('weekends-this-month', now), { from: '2027-01-06', to: '2027-01-31', days: [0, 6] });
    assert.deepEqual(presetRange('weekends-next-month', now), { from: '2027-02-01', to: '2027-02-28', days: [0, 6] });
    assert.deepEqual(presetRange('next-30', now), { from: '2027-01-06', to: '2027-02-04', days: [] });
  });

  it('skips past and cancelled days and keeps to the window', () => {
    const rows = marketDaysFor(all, occs, { ...base, ...presetRange('weekends-this-month', now) }, now);
    assert.deepEqual(rows.map((r) => `${r.market.id}@${r.day}`), ['farmers@2027-01-09', 'makers@2027-01-09', 'farmers@2027-01-31']);
  });

  it('filters by weekday, market type and indoors', () => {
    assert.deepEqual(marketDaysFor(all, occs, { ...base, days: [3] }, now).map((r) => r.market.id), ['hall']);
    assert.deepEqual(marketDaysFor(all, occs, { ...base, type: 'makers' }, now).map((r) => r.day), ['2027-01-09']);
    assert.deepEqual(marketDaysFor(all, occs, { ...base, indoorOnly: true }, now).map((r) => r.day), ['2027-01-13', '2027-02-06']);
  });

  it('puts markets that suit the vendor first on the same day, as a hint only', () => {
    const rows = marketDaysFor(all, occs, { ...base, to: '2027-01-09', category: 'Crafts and makers' }, now);
    assert.deepEqual(rows.map((r) => [r.market.id, r.suits]), [['makers', true], ['farmers', false]]);
    assert.equal(suitsCategory(farmers, 'Produce'), true);
    assert.equal(suitsCategory(makers, 'Produce'), false);
    assert.equal(suitsCategory(farmers, 'Services'), false);
  });

  it('lists markets with no dates in the window so vendors can still apply', () => {
    const f = { ...base, from: '2027-01-10', to: '2027-01-20' };
    const rows = marketDaysFor(all, occs, f, now);
    assert.deepEqual(marketsWithoutDays(all, rows, f).map((m) => m.id), ['farmers', 'makers']);
  });
});

describe('application emails', () => {
  const now = VENDOR_MAIL_START + 3 * 86_400_000;
  it('never mails applications from before vendor accounts, or stale ones, or twice', () => {
    assert.equal(needsConfirmation({ createdAt: VENDOR_MAIL_START - 1 }, now), false);
    assert.equal(needsAdminAlert({ createdAt: Date.parse('2026-12-10T18:00:00Z') }, now), false);
    assert.equal(needsConfirmation({ createdAt: VENDOR_MAIL_START }, now), true);
    assert.equal(needsConfirmation({ createdAt: now - 15 * 86_400_000 }, now), false);
    assert.equal(needsConfirmation({ createdAt: now - 60_000, confirmationSentAt: now }, now), false);
    assert.equal(needsConfirmation({ createdAt: now - 60_000, confirmationStatus: 'sending' }, now), false);
    assert.equal(needsAdminAlert({ createdAt: now - 60_000, adminAlertStatus: 'sent' }, now), false);
    assert.equal(needsAdminAlert({ createdAt: now - 60_000 }, now), true);
  });

  it('confirmation is honest about who reviews it, links the desk, no emojis', () => {
    const a = { contactName: 'Sam Example', businessName: 'Prairie Heat', marketTitle: 'Crossroads Market', email: 'sam@x.ca', availability: 'Saturdays in March', createdAt: now };
    const flat = (m: ReturnType<typeof renderNotice>) => ({ ...m, text: m.text.replace(/[ \n]+/g, ' ') });
    const claimed = flat(renderNotice(vendorConfirmationEmail(a, { hasOrganizer: true }, { reference: 'AbC123xyz' }).spec, BRAND));
    const orphan = flat(renderNotice(vendorConfirmationEmail(a, { hasOrganizer: false, marketUrl: 'https://crossroadsmarket.ca' }).spec, BRAND));
    assert.match(claimed.text, /Received: We’ve got your application for Crossroads Market\./);
    assert.match(claimed.text, /Thanks, Sam\./);
    assert.match(claimed.text, /organizer reviews applications on CalgaryWatch/);
    assert.match(claimed.text, /Now, with the organizer/);
    assert.match(orphan.text, /doesn’t run their CalgaryWatch page yet/);
    assert.match(orphan.text, /https:\/\/crossroadsmarket\.ca/);
    assert.match(orphan.html, /href="https:\/\/crossroadsmarket\.ca"/);
    assert.match(orphan.text, /Now, we pass it on/);
    assert.match(claimed.html, /IBM Plex Mono[^>]*>AbC123xyz</);
    assert.match(claimed.text, /Reference: AbC123xyz/);
    assert.doesNotMatch(orphan.text, /Reference/);
    assert.match(claimed.text, /Your dates: Saturdays in March/);
    for (const m of [claimed, orphan]) {
      assert.match(m.text, /calgarywatch\.ca\/vendor/);
      assert.match(m.html, /href="https:\/\/calgarywatch\.ca\/vendor"/);
      assert.doesNotMatch(m.text, /\p{Extended_Pictographic}/u);
      assert.deepEqual(validateImages(m.html, m.inline), []);
      assert.ok(m.inline.some((i) => i.cid === 'cw-paper-cover-vendor-receipt'));
      assert.match(m.text, /1 Main St, Calgary AB/);
    }
  });

  it('escapes what the vendor typed', () => {
    const a = { contactName: '<Sam>', businessName: 'Heat & <b>Co</b>', marketTitle: 'Crossroads', availability: '<script>x</script>' };
    const m = renderNotice(vendorConfirmationEmail(a, { hasOrganizer: true }).spec, BRAND);
    assert.ok(!m.html.includes('<b>Co</b>'));
    assert.ok(!m.html.includes('<script>'));
    assert.ok(m.html.includes('Heat &amp; &lt;b&gt;Co&lt;/b&gt;'));
  });

  it('admin alert calls out markets nobody runs and escapes HTML', () => {
    const row = { marketTitle: 'Crossroads Market', businessName: '<b>Heat</b>', category: 'Prepared food', description: 'Sauce', contactName: 'Sam', email: 'sam@x.ca', phone: '', website: '', instagram: '', availability: 'Saturdays', createdAt: now };
    const mail = vendorAdminAlertEmail([{ ...row, hasOrganizer: false }, { ...row, marketTitle: 'Hillhurst', hasOrganizer: true }]);
    assert.match(mail.subject, /2 new vendor applications \(1 with no organizer\)/);
    assert.match(mail.text, /NO ORGANIZER/);
    assert.ok(!mail.html.includes('<b>Heat</b>'));
  });
});
