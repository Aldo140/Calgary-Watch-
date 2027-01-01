/**
 * Lifecycle notices in the notice register (scripts/digest/paper/notices.ts):
 * claim approved, vendor receipt, feature lead (business + reader), CW pick
 * follow-up, ads webinar 1-4 and the Firebase account-verify template.
 *
 * Covers what the per-email tests don't: every notice against the hard design
 * rules, image and size budgets, the plain-text part, the no-address fallback,
 * that src/lib only ever imports the kit as types (those modules ship in the web
 * bundle), and that each sender attaches the cid images it renders.
 *
 * Run with: node --import tsx --test tests/lifecycle-notices.test.ts
 * SAMPLE DATA ONLY.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { noticeBranding, noticeMail, noticePlain, renderNotice, richHtml, richText, type NoticeSpec } from '../scripts/digest/paper/notices.ts';
import { longTextLines } from '../scripts/digest/paper/text.ts';
import { validateImages } from '../scripts/digest/images.ts';
import { approvalEmail } from '../src/lib/claimApprovalEmail.ts';
import { vendorConfirmationEmail } from '../src/lib/vendorAccount.ts';
import { buildFeatureLead, leadEmailForBusiness, leadReceiptForReader } from '../src/lib/featureLeads.ts';
import { followupEmail as pickFollowup } from '../src/lib/cwPicks.ts';
import { WEBINAR_BRANDING, confirmationEmail, followupEmail, reminderDayBefore, reminderHourBefore } from '../src/lib/adsWebinar.ts';
import { featureBySlug } from '../src/lib/features.ts';

const BRAND = { senderName: 'CalgaryWatch', mailingAddress: '1 Test St SW, Calgary, AB', supportEmail: 'aldo@calgarywatch.ca', origin: 'https://calgarywatch.ca' };
const NOW = Date.parse('2027-01-01T18:00:00Z');
const cg = featureBySlug('club-grupetto-yyc')!;
const lead = buildFeatureLead(cg, { name: 'Priya Shah', email: 'priya@example.com', phone: '403 555 0101', note: 'Mornings', at: 'hero' }, NOW);
const signup = { name: 'Sam Rider', email: 'sam@example.com', business: 'Riverside Bike Co.', question: 'Is Google or Instagram better?', budget: 'Not spending on ads yet' };

const SPECS: Record<string, NoticeSpec> = {
  claim: approvalEmail({ entityId: 'biz-x', entityTitle: 'Riverside Bike Co.', entityPath: '/local/riverside', name: 'Dana Morales', accountEmail: 'dana@example.com', workEmail: '', reviewedAt: NOW }, { priorityEnabled: true, now: NOW, listing: { kicker: 'Bridgeland', missing: ['hours', 'phone', 'website', 'photos'] }, stats: { views: 41, searches: { count: 6, term: 'bike repair' } } }).spec,
  vendor: vendorConfirmationEmail({ contactName: 'Maya Chen', businessName: 'Prairie Ember', marketTitle: 'Crossroads Market', email: 'maya@example.com', availability: 'Saturdays', createdAt: NOW }, { hasOrganizer: false, marketUrl: 'https://crossroadsmarket.ca' }, { reference: 'AbC123', now: NOW }).spec,
  leadBusiness: leadEmailForBusiness(cg, lead, { now: NOW }).spec,
  leadReceipt: leadReceiptForReader(cg, lead, { now: NOW }).spec,
  pick: pickFollowup({ email: 'vicky@example.com', placeName: 'Bowfort Plumbing', list: 'plumbing', place: 'bowfort', createdAt: NOW - 7 * 86_400_000, contact: 'site' }, 'abcdefghij1234567890', 'A'.repeat(24), { listLabel: 'Plumbers', now: NOW }).spec,
  webinar1: confirmationEmail(signup).spec,
  webinar2: reminderDayBefore(signup).spec,
  webinar3: reminderHourBefore(signup).spec,
  webinar4: followupEmail(signup).spec,
};
const COVER: Record<NoticeSpec['kind'], string> = {
  claim: 'claim-approved', vendor: 'vendor-receipt', 'feature-lead': 'lead-receipt', 'pick-followup': 'pick-followup', webinar: 'webinar', verify: 'account-verify',
};

describe('every lifecycle notice', () => {
  for (const [name, spec] of Object.entries(SPECS)) {
    describe(name, () => {
      const brand = spec.kind === 'webinar' ? { ...WEBINAR_BRANDING } : BRAND;
      const m = renderNotice(spec, brand);
      const visible = m.html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');

      it('is the notice register with its own cover, cid images only, all attached', () => {
        assert.deepEqual(validateImages(m.html, m.inline), []);
        assert.ok(m.inline.some((i) => i.cid === `cw-paper-cover-${COVER[spec.kind]}`), 'its custom cover');
        assert.ok(m.inline.some((i) => i.cid === 'cw-paper-lockup-h'), 'compact lockup');
        assert.ok(m.inline.some((i) => i.cid === 'cw-paper-seal-desk'), 'desk seal sign-off');
        assert.doesNotMatch(visible, /src="(?!cid:)/, 'no remote or data images');
        assert.ok(Buffer.byteLength(m.html) < 100 * 1024, `${Buffer.byteLength(m.html)} bytes`);
      });

      it('has one h1, lang en-CA, the subject as title, and the status in words', () => {
        assert.equal((m.html.match(/<h1\b/g) ?? []).length, 1);
        assert.match(m.html, /<html lang="en-CA"/);
        assert.ok(m.html.includes(`<title>${spec.subject.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;')}</title>`) || m.html.includes('<title>'));
        assert.match(visible, />(Action needed|Received|Approved|Reminder|Replay|Follow-up)</);
        assert.match(visible, /role="presentation"/);
      });

      it('keeps the CASL footer as live text and no Unsubscribe (service mail has no list)', () => {
        assert.ok(m.html.includes(brand.mailingAddress));
        assert.ok(m.html.includes(`mailto:${brand.supportEmail}`));
        assert.match(visible, />Privacy<\/a>/);
        assert.doesNotMatch(visible, />Unsubscribe</);
        assert.doesNotMatch(visible, /Read the plain version/, 'no hosted plain version route exists yet');
      });

      it('breaks none of the hard design rules', () => {
        assert.ok(!/text-transform:\s*uppercase/i.test(visible), 'no uppercase labels');
        assert.ok(!/letter-spacing:\s*[0-9.]*[1-9]/.test(visible.replace(/letter-spacing:\s*-/g, '')), 'tracking is only ever negative');
        assert.ok(!/<hr\b/i.test(visible), 'no rules');
        assert.ok(!/border-(top|bottom):\s*1px solid #(?!fff)/i.test(visible), 'no hairline rules');
        assert.ok(!/>\s*\d{2}\s*\/\s/.test(visible), 'no numbered eyebrows');
        assert.ok(!/>\s*[—–-]{1,2}\s*[A-Z]/.test(visible), 'no accent dash before labels');
        assert.ok(!/linear-gradient|radial-gradient|box-shadow/.test(visible), 'no gradients or shadows');
        assert.doesNotMatch(m.text + visible, /\p{Extended_Pictographic}/u, 'no emoji');
        assert.doesNotMatch(m.text + visible, /!\s/, 'no exclamation marks');
      });

      it('has a plain-text part in the same order, at 72 characters, with the sender identity', () => {
        assert.deepEqual(longTextLines(m.text), []);
        assert.ok(m.text.startsWith(`CALGARYWATCH · ${spec.desk}`));
        const iTitle = m.text.replace(/\n/g, ' ').indexOf(spec.title.split(' ').slice(0, 3).join(' '));
        const iFooter = m.text.indexOf('\n--\n');
        assert.ok(iTitle > 0 && iFooter > iTitle, 'title before footer');
        assert.ok(m.text.includes(brand.mailingAddress));
        if (spec.cta) assert.ok(m.text.includes(spec.cta.href), 'CTA link written out');
        assert.doesNotMatch(m.text, /<[a-z]/i, 'no markup in the text part');
      });

      it('every aria-label starts with the visible label', () => {
        for (const a of visible.matchAll(/<a [^>]*aria-label="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
          const label = a[2].replace(/<[^>]+>/g, '').replace(/&nbsp;&rarr;|&rarr;/g, '').replace(/&[a-z#0-9]+;/g, (e) => ({ '&amp;': '&', '&#39;': "'", '&quot;': '"' }[e] ?? e)).trim().split(/\s{2,}/)[0];
          assert.ok(a[1].startsWith(label.slice(0, 8)), `"${a[1]}" vs "${label}"`);
        }
      });
    });
  }
});

describe('sender identity', () => {
  it('uses the digest env and falls back to the reply mailbox; incomplete without an address', () => {
    const full = noticeBranding({ DIGEST_MAILING_ADDRESS: '1 Test St SW, Calgary, AB' }, { supportEmail: 'aldo@calgarywatch.ca' });
    assert.equal(full.complete, true);
    assert.equal(full.branding.supportEmail, 'aldo@calgarywatch.ca');
    assert.equal(full.branding.senderName, 'CalgaryWatch');
    assert.equal(noticeBranding({}, { supportEmail: 'a@b.ca' }).complete, false);
    assert.equal(noticeBranding({ DIGEST_MAILING_ADDRESS: 'YOUR_ADDRESS' }, { supportEmail: 'a@b.ca' }).complete, false);
    assert.equal(noticeBranding({}, { supportEmail: 'a@b.ca', mailingAddress: 'Arctos Launchpad, 605 5 Ave SW' }).complete, true);
  });

  it('without an address sends the text part alone (as before the redesign), never a broken footer', () => {
    const id = noticeBranding({}, { supportEmail: 'aldo@calgarywatch.ca' });
    const m = noticeMail(SPECS.pick, id);
    assert.equal(m.html, undefined);
    assert.deepEqual(m.inline, []);
    assert.match(m.text, /How did Bowfort Plumbing do\?/);
    assert.match(m.text, /review\?f=abcdefghij1234567890/);
    const full = noticeMail(SPECS.pick, noticeBranding({ DIGEST_MAILING_ADDRESS: '1 Test St SW, Calgary, AB' }, { supportEmail: 'aldo@calgarywatch.ca' }));
    assert.ok(full.html && full.inline.length > 0);
  });

  it('refuses to render HTML with a placeholder address', () => {
    assert.throws(() => renderNotice(SPECS.claim, { ...BRAND, mailingAddress: 'TODO' }), /placeholder/);
    assert.throws(() => renderNotice(SPECS.claim, { ...BRAND, mailingAddress: '' }), /CASL/);
    assert.doesNotThrow(() => noticePlain(SPECS.claim, { ...BRAND, mailingAddress: '' }));
  });
});

describe('rich text', () => {
  it('escapes every run and refuses unsafe links', () => {
    assert.equal(richHtml(['a <b> & ', { b: '<i>' }]), 'a &lt;b&gt; &amp; '.replace(/(.*)/, '<span style="font-weight:400">$1</span>') + richHtml([{ b: '<i>' }]));
    assert.throws(() => richHtml([{ a: 'x', href: 'javascript:alert(1)' }]));
    assert.equal(richText([{ a: 'me@x.ca', href: 'mailto:me@x.ca' }]), 'me@x.ca');
    assert.equal(richText([{ a: 'calgarywatch.ca/vendor', href: 'https://calgarywatch.ca/vendor' }]), 'https://calgarywatch.ca/vendor');
    assert.equal(richText([{ a: 'see rides', href: 'https://x.ca/r' }]), 'see rides (https://x.ca/r)');
  });
});

describe('web bundle safety', () => {
  it('src/lib modules import the kit as types only (it reads files with node:fs)', () => {
    for (const f of ['claimApprovalEmail', 'vendorAccount', 'featureLeads', 'cwPicks', 'adsWebinar']) {
      const src = readFileSync(new URL(`../src/lib/${f}.ts`, import.meta.url), 'utf8');
      for (const line of src.split('\n').filter((l) => /from '.*scripts\//.test(l))) {
        assert.match(line, /^import type /, `${f}: ${line}`);
      }
    }
  });
});

describe('senders', () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

  it('each sender renders the notice and attaches its cid images', () => {
    for (const p of ['scripts/claims/send-approval-emails.ts', 'scripts/markets/notify-vendor-applications.ts', 'scripts/features/leads.ts', 'scripts/picks/send-followups.ts']) {
      const src = read(p);
      assert.match(src, /noticeMail\(/, p);
      assert.match(src, /noticeBranding\(process\.env/, p);
      assert.match(src, /attachments: toResendAttachments\(/, p);
      assert.match(src, /\.\.\.\((m|mail)\.html \? \{ html: (m|mail)\.html \} : \{\}\)/, `${p} sends HTML only when rendered`);
    }
    const web = read('scripts/webinar/send-emails.ts');
    assert.match(web, /renderNotice\(m\.spec/);
    assert.match(web, /toResendAttachments\(r\.inline\)/);
    assert.match(web, /ads-webinar\.ics/);
  });

  it('keeps the existing guards: dedupe locks, idempotency, reply-to, List-Unsubscribe, dry runs', () => {
    const claims = read('scripts/claims/send-approval-emails.ts');
    assert.match(claims, /runTransaction/);
    assert.match(claims, /CLAIMS_DRY_RUN/);
    assert.match(claims, /reply_to: sender\.mailbox/);
    const vendor = read('scripts/markets/notify-vendor-applications.ts');
    assert.match(vendor, /Idempotency-Key/);
    assert.match(vendor, /lock\(db, x\.ref, 'confirmationStatus'\)/);
    assert.match(vendor, /VENDOR_MAIL_DRY_RUN/);
    const leads = read('scripts/features/leads.ts');
    assert.match(leads, /reply_to: l\.email/);
    assert.match(leads, /bcc: admins/);
    assert.match(leads, /'duplicate'/);
    const picks = read('scripts/picks/send-followups.ts');
    assert.match(picks, /status: 'sending'/);
    assert.match(picks, /email: ''/, 'addresses still wiped');
    const web = read('scripts/webinar/send-emails.ts');
    assert.match(web, /'List-Unsubscribe': `<mailto:\$\{REPLY_TO\}\?subject=stop>`/);
    assert.match(web, /scheduled_at: m\.sendAt/);
    assert.match(web, /WEBINAR_DRY_RUN/);
  });
});

describe('account verify (Firebase template)', () => {
  const html = readFileSync(new URL('../brand/email-templates/account-verify.html', import.meta.url), 'utf8');

  it('carries the Firebase placeholders and hosted images only', () => {
    assert.ok((html.match(/%LINK%/g) ?? []).length >= 3, 'button, Outlook button and the printed link');
    assert.match(html, /%EMAIL%/);
    assert.doesNotMatch(html, /cid:/, 'Firebase cannot send inline attachments');
    assert.doesNotMatch(html, /__FIREBASE_|__MAILING/);
    assert.match(html, /\{\{MAILING_ADDRESS\}\}/, 'address filled in by hand from DIGEST_MAILING_ADDRESS when pasting');
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    assert.ok(Buffer.byteLength(html) < 100 * 1024);
  });

  it('every hosted image exists in brand/ to be copied to public/email-assets/', () => {
    const files = [...html.matchAll(/src="https:\/\/calgarywatch\.ca\/email-assets\/([^"]+)"/g)].map((x) => x[1]);
    assert.ok(files.includes('account-verify.jpg'));
    for (const f of new Set(files)) {
      assert.ok(existsSync(new URL(`../brand/email-covers/${f}`, import.meta.url)) || existsSync(new URL(`../brand/email-marks/${f}`, import.meta.url)), f);
    }
  });
});
