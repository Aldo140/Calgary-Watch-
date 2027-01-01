/**
 * Per-reader cover art (scripts/digest/posters.tsx): it draws, it ships with
 * exactly the parts the HTML references, and the Monday pins are numbered the
 * way the list below them is.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildDigestSummary, type DigestRecipient } from '../src/lib/digest.js';
import { mondayPoster, posterPins, thursdayPoster, POSTER_CID, POSTER_W } from '../scripts/digest/posters.js';
import { renderDigestHtml, type DigestBranding } from '../scripts/digest/render.js';
import { pngSize, validateImages } from '../scripts/digest/images.js';
import { CID, posterImages } from '../scripts/digest/art.js';
import type { Incident } from '../src/types/index.js';

const NOW = Date.UTC(2026, 7, 19, 15, 0, 0);
const HOUR = 3_600_000;
const HOME = { lat: 51.0447, lng: -114.0719 };
const PROFILE: DigestRecipient = { uid: 'u1', email: 'a@e.com', weeklyDigestOptIn: true, neighborhood: 'Beltline' };
const BRANDING: DigestBranding = { mailingAddress: '1 Test St, Calgary, AB', senderName: 'Calgary Watch', origin: 'https://calgarywatch.ca', supportEmail: 'hello@calgarywatch.ca' };

const incident = (id: string, north: number, east: number, hours: number, category: Incident['category'] = 'crime'): Incident => ({
  id, title: `Report ${id}`, description: '', category, neighborhood: 'Beltline',
  lat: HOME.lat + north / 111_320, lng: HOME.lng + east / (111_320 * Math.cos((HOME.lat * Math.PI) / 180)),
  timestamp: NOW - hours * HOUR, name: 'x', verified_status: 'unverified', report_count: 1,
  visibility: 'public', data_source: 'official', source_name: 'Calgary Police Service',
} as Incident);

const summary = buildDigestSummary({
  incidents: [incident('a', 200, 100, 5), incident('b', -500, 300, 30, 'traffic'), incident('c', 700, -400, 50, 'infrastructure')],
  profile: PROFILE, home: HOME, now: NOW,
});

describe('posters', () => {
  it('keeps the home point and ring on a home-scope summary', () => {
    assert.equal(summary.scope, 'home');
    assert.deepEqual(summary.home, HOME);
    assert.equal(summary.ringMetres, 1_200);
  });

  it('numbers pins in list order', () => {
    const pins = posterPins(summary);
    summary.highlights.forEach((h, i) => assert.equal(pins.get(h.incident.id), i + 1));
  });

  it('draws a Monday cover at 2x with the size it declares', async () => {
    const poster = await mondayPoster(summary);
    assert.ok(poster);
    assert.equal(poster.image.cid, POSTER_CID);
    assert.equal(poster.width, POSTER_W);
    const real = pngSize(poster.image.base64);
    assert.ok(real);
    assert.equal(real.width, POSTER_W * 2);
    assert.equal(real.height, poster.height * 2);
    assert.match(poster.alt, /3 reports/);
  });

  it('the Monday email with a cover ships exactly the art it shows', async () => {
    const poster = await mondayPoster(summary);
    const html = renderDigestHtml({ summary, unsubscribeUrl: 'https://calgarywatch.ca/u', branding: BRANDING, poster });
    assert.ok(html.includes(`cid:${POSTER_CID}`));
    assert.ok(!html.includes(`cid:${CID.logo}`));
    const problems = validateImages(html, posterImages(poster));
    assert.deepEqual(problems, [], problems.map((p) => `${p.kind}: ${p.detail}`).join('; '));
  });

  it('draws a quiet week and a city week', async () => {
    const quiet = buildDigestSummary({ incidents: [], profile: PROFILE, home: HOME, now: NOW });
    assert.ok(await mondayPoster(quiet));
    const city = buildDigestSummary({ incidents: [incident('a', 200, 100, 5)], profile: { uid: 'c', email: 'c@e.com', weeklyDigestOptIn: true }, now: NOW });
    assert.ok(await mondayPoster(city));
  });

  it('draws a Thursday cover without a photo as PNG', async () => {
    const poster = await thursdayPoster({
      hero: { key: 'j', entityId: 'j', kind: 'event', title: 'Late-night jazz', summary: '', path: '/events/j', start: '2026-08-22T03:00:00Z', end: '2026-08-22T05:00:00Z', free: false, interests: ['music'], matched: ['music'], distanceM: 900 },
      label: 'CW pick of the week', title: 'What’s on near Beltline', sub: 'The next ten days', count: 3, countLabel: 'picks for you', at: NOW,
    });
    assert.ok(poster);
    assert.equal(poster.image.contentType, 'image/png');
    assert.match(poster.alt, /Late-night jazz/);
  });

  it('posterImages without a cover is the plain letterhead', () => {
    assert.deepEqual(posterImages(null).map((i) => i.cid), [CID.logo, CID.skyline]);
  });
});
