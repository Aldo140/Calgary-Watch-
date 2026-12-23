import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURES } from '../src/content/features';
import { featureBySlug } from '../src/lib/features';
import { FEATURE_LEAD_CONSENT, buildFeatureLead, cleanPhone, featureLeadProblem, leadConsentText, leadEmailForBusiness, leadReceiptForReader } from '../src/lib/featureLeads';

const cg = featureBySlug('club-grupetto-yyc')!;

test('Club Grupetto has a lead form that goes to the club’s own address', () => {
  assert.equal(cg.leads?.to, 'clubgrupettoyyc@gmail.com');
  assert.ok(cg.links.some((l) => l.url === `mailto:${cg.leads!.to}`), 'lead address must be one the club publishes');
});

test('every lead form names a real address and fits the rules', () => {
  for (const f of FEATURES.filter((x) => x.leads)) {
    assert.match(f.leads!.to, /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i, f.slug);
    assert.match(f.slug, /^[a-z0-9-]{2,60}$/);
    const t = leadConsentText(f, f.leads!);
    assert.ok(t.length >= 40 && t.length <= 400, `${f.slug} consent text length ${t.length}`);
    assert.ok(t.includes(f.name), 'consent names the business');
  }
});

test('builds a clean lead with the consent record', () => {
  const l = buildFeatureLead(cg, { name: '  Sam   Rider ', email: 'Sam@Example.COM ', phone: '403 555 0101', note: 'new to it', at: 'hero-order' }, 1_800_000_000_000);
  assert.equal(l.name, 'Sam Rider');
  assert.equal(l.email, 'sam@example.com');
  assert.equal(l.phone, '403 555 0101');
  assert.equal(l.consent, FEATURE_LEAD_CONSENT);
  assert.equal(l.status, 'new');
  assert.ok(l.consentText.includes('Club Grupetto YYC'));
  assert.equal(featureLeadProblem(l, { phone: '403 555 0101' }, true), '');
});

test('needs a name, a good email, a real phone if given, and the box ticked', () => {
  const base = { name: 'Sam', email: 'sam@example.com', phone: '', note: '', at: 'x' };
  assert.match(featureLeadProblem(buildFeatureLead(cg, { ...base, name: 'S' }), base, true), /name/);
  assert.match(featureLeadProblem(buildFeatureLead(cg, { ...base, email: 'nope' }), base, true), /email/);
  assert.match(featureLeadProblem(buildFeatureLead(cg, base), { phone: 'call me' }, true), /phone/);
  assert.match(featureLeadProblem(buildFeatureLead(cg, base), base, false), /box/);
  assert.equal(cleanPhone('12'), '');
  assert.equal(cleanPhone('+1 (403) 555-0101'), '+1 (403) 555-0101');
});

test('business email carries the lead and asks them to reply fast; receipt is not marketing', () => {
  const l = buildFeatureLead(cg, { name: 'Sam Rider', email: 'sam@example.com', phone: '', note: 'mornings', at: 'hero-order' }, Date.parse('2027-01-05T15:00:00Z'));
  const b = leadEmailForBusiness(cg, l);
  assert.match(b.subject, /Free trial request from Sam Rider/);
  assert.match(b.text, /Email: sam@example.com/);
  assert.match(b.text, /Their note: mornings/);
  assert.doesNotMatch(b.text, /Phone:/);
  const r = leadReceiptForReader(cg, l);
  assert.match(r.text, /didn’t add you to any mailing list/);
  assert.doesNotMatch(r.text, /\n\n\n/);
});

test('firestore rules accept exactly the fields the page writes', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  const block = rules.slice(rules.indexOf('match /feature_leads/'), rules.indexOf('match /arctos_applications/'));
  const allowed = block.match(/hasOnlyAllowedFields\(\[([^\]]+)\]/)![1].split(',').map((s) => s.trim().replace(/'/g, ''));
  const l = buildFeatureLead(cg, { name: 'Sam', email: 'sam@example.com', phone: '', note: '', at: 'x' });
  assert.deepEqual(Object.keys(l).sort(), allowed.sort());
  assert.match(block, new RegExp(`consent == '${FEATURE_LEAD_CONSENT}'`));
});
