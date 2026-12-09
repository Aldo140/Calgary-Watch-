import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WEBINAR, buildSignup, confirmationEmail, followupEmail, icsFile, livePhase, normalizeWebsite, reminderDayBefore, reminderHourBefore, signupProblem,
} from '../src/lib/adsWebinar';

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
  for (const m of [confirmationEmail(s), reminderDayBefore(s), reminderHourBefore(s), followupEmail(s)]) {
    assert.match(m.text, /Hi Ana,/);
    assert.match(m.text, /Reply "stop"/);
    assert.match(m.text, /605 5 Ave SW/);
    assert.doesNotMatch(m.text, /guarantee/i);
    assert.match(m.html, /calgarywatch\.ca\/ads-webinar/);
  }
  assert.match(followupEmail(s).text, /Ads Launch/);
  assert.match(followupEmail(s).text, /Online Assistant plan/);
  assert.match(followupEmail({ ...s, budget: '$300 to $1,000 a month' }).text, /Tune-up/);
});

test('calendar file and live page timing', () => {
  assert.match(icsFile(), /DTSTART:20261218T180000Z/);
  const start = Date.parse(WEBINAR.start);
  assert.equal(livePhase(start - 60 * 60_000), 'early');
  assert.equal(livePhase(start - 10 * 60_000), 'open');
  assert.equal(livePhase(Date.parse(WEBINAR.end) + 3 * 3_600_000), 'ended');
});
