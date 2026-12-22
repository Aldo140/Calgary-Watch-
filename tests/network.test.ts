import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { NETWORK_CONSENT, NETWORK_PERKS, buildNetworkRequest, networkProblem, normalizeWebsite } from '../src/lib/network';
import { networkAlertText } from '../scripts/network/requests';
import { PRERENDER_ROUTES, ROUTE_SEO } from '../src/lib/seo';

const base = { mode: 'join' as const, name: ' Sam  Lee ', business: 'Bow Bakery', email: 'Sam@Example.CA', website: 'bowbakery.ca', kind: 'Shop or maker', neighbourhood: 'Bridgeland', offer: 'Gift boxes', need: 'A florist for events', perk: '10% off', givesBack: true, via: 'outlook-jan05!' };

describe('CalgaryWatch Network', () => {
  it('is an indexed, prerendered route', () => {
    assert.ok(ROUTE_SEO['/network']?.index);
    assert.ok(PRERENDER_ROUTES.includes('/network'));
  });

  it('builds a request that matches the rules', () => {
    const r = buildNetworkRequest(base, 123);
    assert.equal(r.name, 'Sam Lee');
    assert.equal(r.email, 'sam@example.ca');
    assert.equal(r.website, 'https://bowbakery.ca');
    assert.equal(r.via, 'outlook-jan05');
    assert.equal(r.consent, NETWORK_CONSENT);
    assert.equal(r.status, 'new');
    assert.equal(r.createdAt, 123);
    const rules = readFileSync('firestore.rules', 'utf8');
    const block = rules.slice(rules.indexOf('match /network_requests/'));
    for (const k of Object.keys(r)) assert.ok(block.slice(0, 600).includes(`'${k}'`), `rules allow ${k}`);
    assert.equal(buildNetworkRequest({ ...base, kind: 'Spaceships' }).kind, 'Other');
    assert.equal(buildNetworkRequest({ ...base, mode: 'nope' as never }).mode, 'join');
  });

  it('validates the form', () => {
    assert.equal(networkProblem(buildNetworkRequest(base)), '');
    assert.match(networkProblem(buildNetworkRequest({ ...base, email: 'nope' })), /email/);
    assert.match(networkProblem(buildNetworkRequest({ ...base, mode: 'intro', need: 'hi' })), /meet/);
    assert.equal(normalizeWebsite('localhost'), '');
  });

  it('never ships invented perks', () => {
    for (const p of NETWORK_PERKS) assert.ok(p.url.startsWith('https://') && p.perk && p.business);
  });

  it('alerts admins with the match step', () => {
    const t = networkAlertText({ ...buildNetworkRequest({ ...base, mode: 'intro' }, Date.UTC(2027, 0, 5, 16)) });
    assert.match(t, /Intro request/);
    assert.match(t, /Ask both sides before connecting/);
  });
});

import { GIVE_ORGS, GIVE_HOSTS } from '../src/content/give';
describe('Calgary Gives', () => {
  it('is an indexed, prerendered route', () => {
    assert.ok(ROUTE_SEO['/give']?.index);
    assert.ok(PRERENDER_ROUTES.includes('/give'));
  });
  it('every charity is sourced from its own https page with a way to give', () => {
    for (const o of GIVE_ORGS) {
      assert.ok(o.source.length && o.source.every((s) => s.url.startsWith('https://')), o.slug);
      assert.ok(o.donateUrl.startsWith('https://'), o.slug);
      assert.ok(o.needs.length > 0, o.slug);
      if (o.note) assert.match(o.note.until, /^\d{4}-\d{2}-\d{2}$/);
    }
    for (const h of GIVE_HOSTS) assert.ok(h.url.startsWith('https://') && /^\d{4}-\d{2}-\d{2}$/.test(h.until));
  });
});
