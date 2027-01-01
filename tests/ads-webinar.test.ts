import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WEBINAR, buildSignup, confirmationEmail, followupEmail, icsFile, livePhase, normalizeWebsite, reminderDayBefore, reminderHourBefore, signupProblem,
  WEBINAR_BRANDING,
} from '../src/lib/adsWebinar';
import { renderNotice } from '../scripts/digest/paper/notices.ts';
import { validateImages } from '../scripts/digest/images.ts';

const flat = (t: string) => t.replace(/[ \n]+/g, ' ');
const render = (m: { spec: Parameters<typeof renderNotice>[0] }) => renderNotice(m.spec, { ...WEBINAR_BRANDING });

test('website is normalised or dropped', () => {
  assert.equal(normalizeWebsite('mysite.ca'), 'https://mysite.ca');
  assert.equal(normalizeWebsite('http://www.x.com/'), 'http://www.x.com');
  assert.equal(normalizeWebsite('none'), '');
  assert.equal(normalizeWebsite(''), '');
});

test('sign-up document matches the rule shape', () => {
  const s = buildSignup({ name: '  Ana  Lee ', business: 'Ana Bakes', email: 'ANA@Example.com', website: 'anabakes.ca', industry: 'Bogus', budget: 'Under $300 a month', adUse: ['TikTok', 'Hacked'], question: 'x'.repeat(900), marketingOptIn: true, via: 'outlook dec03!' }, 5);
  assert.deepEqual(Object.keys(s).sort(), ['adUse', 'budget', 'business', 'consent', 'createdAt', 'email', 'event', 'industry', 'marketingOptIn', 'name', 'question', 'status', 'via', 'website'].sort());
  assert.equal(s.name, 'Ana Lee');
  assert.equal(s.email, 'ana@example.com');
  assert.equal(s.industry, 'Other');
  assert.deepEqual(s.adUse, ['TikTok']);
  assert.equal(s.question.length, 500);
  assert.equal(s.via, 'outlookdec03');
  assert.equal(s.status, 'new');
  assert.equal(buildSignup({ ...s, adUse: [] }).adUse[0], 'None yet');
});

test('form problems', () => {
  assert.match(signupProblem({ name: '', business: 'B', email: 'a@b.co' }), /name/);
  assert.match(signupProblem({ name: 'Al', business: 'Biz', email: 'nope' }), /email/);
  assert.equal(signupProblem({ name: 'Al', business: 'Biz', email: 'a@b.co' }), '');
});

test('emails are scheduled at the right moments and never promise results', () => {
  const s = { name: 'Ana Lee', email: 'a@b.co', business: 'Ana Bakes', question: '', budget: 'Not spending on ads yet' };
  const start = Date.parse(WEBINAR.start);
  assert.equal(confirmationEmail(s).sendAt, undefined);
  assert.equal(Date.parse(reminderDayBefore(s).sendAt!), start - 86_400_000);
  assert.equal(Date.parse(reminderHourBefore(s).sendAt!), start - 3_600_000);
  assert.ok(Date.parse(followupEmail(s).sendAt!) > Date.parse(WEBINAR.end));
  for (const e of [confirmationEmail(s), reminderDayBefore(s), reminderHourBefore(s), followupEmail(s)]) {
    const m = render(e);
    assert.equal(e.to, 'a@b.co');
    assert.match(flat(m.text), /Reply "stop"/);
    assert.match(m.text, /605 5 Ave SW/);
    assert.doesNotMatch(m.text, /guarantee/i);
    assert.match(m.html, /calgarywatch\.ca\/ads-webinar/);
    assert.deepEqual(validateImages(m.html, m.inline), []);
    assert.ok(m.inline.some((i) => i.cid === 'cw-paper-cover-webinar'));
    assert.equal((m.html.match(/<h1\b/g) ?? []).length, 1);
    assert.ok(Buffer.byteLength(m.html) < 100 * 1024);
  }
  const f = flat(render(followupEmail(s)).text);
  assert.match(f, /Ads Launch/);
  assert.match(f, /Online Assistant plan/);
  assert.match(f, /Follow-up: We didn’t record it/);
  assert.doesNotMatch(f, /Replay/, 'no recording exists, so never a Replay chip');
  assert.match(flat(render(followupEmail({ ...s, budget: '$300 to $1,000 a month' })).text), /Tune-up/);
  assert.match(flat(render(confirmationEmail(s)).text), /Thanks for signing up for Ana Bakes, Ana\./);
});

test('the confirmation carries the calendar ticket, Google link and the .ics; reminders reuse the ticket', () => {
  const s = { name: 'Ana Lee', email: 'a@b.co', business: 'Ana Bakes', question: 'Is $10 a day <enough>?', budget: 'Not sure yet' };
  const c = confirmationEmail(s);
  assert.equal(c.ics, true);
  const html = render(c).html;
  assert.match(html, />Fri</);
  assert.match(html, />18</);
  assert.match(html, />Dec</);
  assert.match(html, /calendar\.google\.com/);
  assert.match(html, /You asked/);
  assert.ok(html.includes('&lt;enough&gt;') && !html.includes('<enough>'));
  assert.match(render(reminderHourBefore(s)).html, /The room opens at 11:45\./);
  assert.doesNotMatch(render(reminderDayBefore(s)).html, /calendar\.google\.com/);
  assert.equal(reminderDayBefore(s).ics, undefined);
  assert.doesNotMatch(render(confirmationEmail({ ...s, question: '' })).html, /You asked/);
});

test('calendar file and live page timing', () => {
  assert.match(icsFile(), /DTSTART:20261218T180000Z/);
  const start = Date.parse(WEBINAR.start);
  assert.equal(livePhase(start - 60 * 60_000), 'early');
  assert.equal(livePhase(start - 10 * 60_000), 'open');
  assert.equal(livePhase(Date.parse(WEBINAR.end) + 3 * 3_600_000), 'ended');
});
