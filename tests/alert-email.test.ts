/**
 * The instant-alert email and push payload.
 *
 * Both are rendered from the same incident list and shown to a moderator in the
 * admin preview before anything is sent, so their shape is worth locking:
 * a sane subject, a working unsubscribe path, HTML-escaped report titles, and a
 * push body that never dumps raw internals.
 *
 * Run with: npm test
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Incident } from '../src/types/index.ts';
import type { AlertPreferences } from '../src/lib/alerts.ts';
import {
  alertOutgoingEmail, hourWords, pickNearby, pinIsExact, renderAlertEmail, walkWords, wasHeld, type AlertRenderContext,
} from '../scripts/alerts/render.ts';
import { renderAlertPreviews } from '../scripts/alerts/previews.ts';
import { validateImages } from '../scripts/digest/images.ts';
import * as paper from '../scripts/digest/paper/index.ts';
import { alertPushContent } from '../src/lib/alerts.ts';

const NOW = 1_700_000_000_000;
const ORIGIN = 'https://calgarywatch.ca';

function inc(over: Partial<Incident> & { id: string }): Incident {
  return {
    title: 'Break-in on 5 St',
    description: '',
    category: 'crime',
    neighborhood: 'Beltline',
    lat: 51.04,
    lng: -114.07,
    timestamp: NOW - 5 * 60_000,
    name: 'Ana',
    verified_status: 'unverified',
    report_count: 1,
    data_source: 'community',
    ...over,
  } as Incident;
}

const BRANDING = { senderName: 'Calgary Watch', mailingAddress: 'Sample address, Calgary, AB', supportEmail: 'hello@calgarywatch.ca', origin: ORIGIN };
const TZ = 'America/Edmonton';
const PREFS: AlertPreferences = {
  zones: [{ id: 'home', label: 'Home', neighborhood: 'Beltline', radiusM: 0 }],
  quietHours: { startHour: 22, endHour: 7 },
  categories: [],
  emergencyAlways: true,
  timezone: TZ,
};
const HOME = { lat: 51.0379, lng: -114.0790 };
/** 2027-01-02 07:00 in Calgary (UTC-6). */
const MORNING = Date.UTC(2027, 0, 2, 13, 0);
/** 2027-01-02 02:14 in Calgary: inside 10 pm to 7 am. */
const NIGHT = Date.UTC(2027, 0, 2, 8, 14);

const full = (alerts: Incident[], now = NOW, ctx: AlertRenderContext = {}) =>
  renderAlertEmail(alerts, now, ORIGIN, { branding: BRANDING, prefs: PREFS, ...ctx });

describe('renderAlertEmail: subject and headers', () => {
  it('leads the subject with place and time, then the report title', () => {
    const out = full([inc({ id: 'a' })]);
    assert.match(out.subject, /^Beltline, \d{1,2}:\d{2} (am|pm): Break-in on 5 St$/);
  });

  it('counts a multi-report alert in the subject', () => {
    const out = full([inc({ id: 'a' }), inc({ id: 'b', title: 'Grass fire' }), inc({ id: 'c', title: 'Flooding' })]);
    assert.match(out.subject, /^3 reports near you, Beltline, .+: Break-in on 5 St$/);
  });

  it('marks emergencies, held and resolved alerts in the subject', () => {
    assert.match(full([inc({ id: 'e', category: 'emergency', neighborhood: 'Calgary' })]).subject, /^Emergency, Calgary, /);
    assert.match(full([inc({ id: 'h', timestamp: NIGHT })], MORNING).subject, /^Held overnight, Beltline, 2:14 am: /);
    assert.match(full([inc({ id: 'r', timestamp: NIGHT, feedback_resolved: true })], MORNING).subject, /^Resolved overnight, Beltline, 2:14 am: /);
  });

  it('strips newlines from a subject so a report title cannot split headers', () => {
    const out = full([inc({ id: 'a', title: 'Line one\r\nBcc: evil@example.com' })]);
    assert.ok(!out.subject.includes('\n') && !out.subject.includes('\r'));
    assert.match(out.subject, /Line one Bcc: evil@example.com/);
  });

  it('caps a very long subject', () => {
    const out = full([inc({ id: 'a', title: 'x'.repeat(400) })]);
    assert.ok(out.subject.length <= 150);
  });

  it('puts the place or distance and the 911 line in the preheader', () => {
    const out = full([inc({ id: 'a', feedback_corroborations: 3 })], NOW, { home: HOME });
    assert.match(out.preheader, /from home, reported 5 minutes ago\. 3 neighbours saw it too\. In danger right now\? Call 911\.$/);
    assert.ok(out.html.includes(out.preheader));
  });
});

describe('renderAlertEmail: markup rules', () => {
  const out = full([inc({ id: 'a', title: 'A & B <script>' })], NOW, { home: HOME, recipient: 'reader@example.com' });

  it('HTML-escapes the report title in the body but not the plain-text part', () => {
    assert.ok(out.html.includes('A &amp; B &lt;script&gt;'));
    assert.ok(!out.html.includes('<script>'));
    assert.ok(out.text.includes('A & B <script>'));
  });

  it('carries a settings deep link for List-Unsubscribe and the footer', () => {
    assert.equal(out.unsubscribeUrl, 'https://calgarywatch.ca/map?settings=alerts');
    assert.ok(out.html.includes(out.unsubscribeUrl));
    assert.ok(out.text.includes(out.unsubscribeUrl));
    assert.ok(out.html.includes('Turn alerts off'));
  });

  it('keeps the CASL sender block when branding is passed', () => {
    assert.ok(out.html.includes('Sample address, Calgary, AB'));
    assert.ok(out.text.includes('Sample address, Calgary, AB'));
    assert.ok(out.html.includes('hello@calgarywatch.ca'));
  });

  it('is one stop-press document: en-CA, one h1, title = subject, tel:911, reports disclaimer', () => {
    assert.ok(out.html.includes('<html lang="en-CA"'));
    assert.equal((out.html.match(/<h1\b/g) ?? []).length, 1);
    assert.ok(out.html.includes(`<title>${out.subject.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</title>`));
    assert.ok(out.html.includes('href="tel:911"'));
    assert.ok(out.html.includes('These are reports, not police confirmations.'));
    assert.ok(out.html.includes('Stop press'));
  });

  it('follows the hard design rules: no tracked uppercase, no remote images, no hairlines', () => {
    assert.ok(!/text-transform:\s*uppercase/i.test(out.html));
    assert.ok(!/<img[^>]+src="https?:/i.test(out.html));
    assert.ok(!/height:1px;background/i.test(out.html));
    assert.ok(!/<table(?![^>]*role="presentation")/i.test(out.html), 'every layout table is presentational');
  });

  it('ships its art as cid parts that match the HTML exactly, under the clip budget', () => {
    assert.deepEqual(validateImages(out.html, out.inline), []);
    assert.ok(out.inline.some((i) => i.cid.includes('stop-emblem-white')));
    assert.ok(paper.htmlBytes(out.html) < paper.GMAIL_CLIP_BYTES);
  });

  it('writes dark rules three ways for the band', () => {
    assert.ok(out.html.includes('.cw-al-red{background:#B3302A'));
    assert.ok(out.html.includes('[data-ogsb] .cw-al-red'));
  });

  it('plain text: headline first, what to do second, 72-column lines', () => {
    const [first, ...rest] = out.text.split('\n\n')[0].split('\n');
    assert.equal(first, 'A & B <script>');
    assert.match(rest.join(' '), /^Give the area room.*In danger right now\? Call 911\.$/);
    assert.deepEqual(paper.longTextLines(out.text), []);
  });

  it('still renders without branding (admin preview), with no legal block', () => {
    const bare = renderAlertEmail([inc({ id: 'a' })], NOW, ORIGIN);
    assert.ok(bare.html.includes('Turn alerts off'));
    assert.ok(!bare.html.includes('Sample address'));
  });
});

describe('renderAlertEmail: honest facts', () => {
  it('prints a distance only with a real home point and a real pin', () => {
    assert.ok(!full([inc({ id: 'a' })]).html.includes('from home'), 'no geocoded home, no distance');
    assert.ok(full([inc({ id: 'a' })], NOW, { home: HOME }).html.includes('from home'));
    assert.ok(!full([inc({ id: 'a', location_precision: 'neighborhood' })], NOW, { home: HOME }).html.includes('from home'));
    const feed = inc({ id: 'f', data_source: 'official', source_type: 'calgary_open_data', source_name: 'City of Calgary 311' });
    assert.ok(!full([feed], NOW, { home: HOME }).html.includes('from home'), '311 rows are pinned at a centroid');
  });

  it('never gives an emergency a distance, and quotes official wording verbatim', () => {
    const e = inc({
      id: 'e', category: 'emergency', neighborhood: 'Calgary', data_source: 'official', source_type: 'alberta_emergency_alert',
      source_name: 'Alberta Emergency Alert', source_url: 'https://www.alberta.ca/alert', description: 'When thunder roars, go indoors.',
    });
    const out = full([e], NOW, { home: HOME });
    assert.equal(out.variant, 'emergency');
    assert.ok(!out.html.includes('from home'));
    assert.ok(out.html.includes('<blockquote cite="https://www.alberta.ca/alert"'));
    assert.ok(out.html.includes('When thunder roars, go indoors.'));
    assert.ok(out.html.includes('Alberta Emergency Alert, issued'));
    assert.ok(out.html.includes('Emergencies always reach you'));
    assert.ok(out.inline.some((i) => i.cid.includes('stop-siren')));
  });

  it('does not quote a neighbour’s emergency post as an official alert', () => {
    const out = full([inc({ id: 'e', category: 'emergency', description: 'I saw smoke' })]);
    assert.ok(!out.html.includes('word for word'));
  });

  it('hides zero counts and never calls an official match a verification', () => {
    const none = full([inc({ id: 'a', feedback_corroborations: 0, repeat_count: 1 })]);
    assert.ok(!none.html.includes('saw it too'));
    assert.ok(!none.html.includes('reports at this spot'));
    const matched = full([inc({ id: 'b', feedback_corroborations: 2, official_match: { id: 'o', title: 't', source_name: 'City of Calgary', distance_m: 30, minutes_apart: 4 } })]);
    assert.ok(matched.html.includes('2 saw it too'));
    assert.ok(matched.html.includes('City of Calgary record lines up'));
    assert.ok(!/verified/i.test(matched.html));
  });

  it('says why: the home area, the topic when the reader chose topics, and quiet hours', () => {
    const out = full([inc({ id: 'a' })], NOW, { prefs: { ...PREFS, categories: ['crime'] } });
    assert.ok(out.html.includes('the area you set as home, in a topic you chose.'));
    assert.ok(out.html.includes('Police and crime'));
    assert.ok(out.html.includes('Quiet 10 pm to 7 am'));
  });

  it('lists the rest of a multi-report alert under "Also in this alert"', () => {
    const out = full([inc({ id: 'a' }), inc({ id: 'b', title: 'Grass fire', category: 'traffic' })]);
    assert.ok(out.html.includes('Also in this alert'));
    assert.ok(out.html.includes('map?i=b'));
    assert.ok(out.text.includes('Grass fire'));
  });
});

describe('held by quiet hours', () => {
  it('is held when it came in inside the window and goes out after it', () => {
    assert.equal(wasHeld(inc({ id: 'a', timestamp: NIGHT }), PREFS, MORNING), true);
    assert.equal(wasHeld(inc({ id: 'a', timestamp: MORNING }), PREFS, MORNING + 30 * 60_000), false, 'came in after quiet hours');
  });

  it('is never claimed without the reader’s timezone, and emergencies are never held', () => {
    assert.equal(wasHeld(inc({ id: 'a', timestamp: NIGHT }), { ...PREFS, timezone: undefined }, MORNING), false);
    assert.equal(wasHeld(inc({ id: 'a', timestamp: NIGHT, category: 'emergency' }), PREFS, MORNING), false);
  });

  it('renders the held card, and a navy "Resolved overnight" band when it is over', () => {
    const held = full([inc({ id: 'a', timestamp: NIGHT })], MORNING);
    assert.equal(held.variant, 'held');
    assert.ok(held.html.includes('We held this until 7 am, as you asked.'));
    assert.ok(held.html.includes('Came in 2:14 am'));
    assert.ok(held.html.includes('Only emergencies break your quiet hours.'));
    const done = full([inc({ id: 'a', timestamp: NIGHT, feedback_resolved: true })], MORNING);
    assert.equal(done.variant, 'held-resolved');
    assert.ok(done.html.includes('cw-band cw-al-navy'));
    assert.ok(done.html.includes('Resolved overnight'));
    assert.ok(done.html.includes('Nothing to do.'));
  });
});

describe('helpers', () => {
  it('pinIsExact trusts neighbours’ pins and point feeds only', () => {
    assert.equal(pinIsExact(inc({ id: 'a' })), true);
    assert.equal(pinIsExact(inc({ id: 'a', location_precision: 'neighborhood' })), false);
    assert.equal(pinIsExact(inc({ id: 'a', category: 'emergency' })), false);
    assert.equal(pinIsExact(inc({ id: 'a', data_source: 'official', source_type: '511_alberta_traffic' })), true);
    assert.equal(pinIsExact(inc({ id: 'a', data_source: 'official', source_type: 'calgary_open_data' })), false);
  });

  it('pickNearby keeps in-zone community reports from the window, not already alerted, at most 3, nearest first', () => {
    const alerts = [inc({ id: 'a' })];
    const incidents = [
      inc({ id: 'a' }),
      inc({ id: 'far', lat: 51.05, lng: -114.05 }),
      inc({ id: 'near', lat: 51.038, lng: -114.079 }),
      inc({ id: 'old', timestamp: NOW - 7 * 3600_000 }),
      inc({ id: 'elsewhere', neighborhood: 'Bowness' }),
      inc({ id: 'feed', data_source: 'official', source_type: 'calgary_open_data' }),
      inc({ id: 'e', category: 'emergency' }),
      inc({ id: 'n3', lat: 51.04, lng: -114.08 }),
      inc({ id: 'n4', lat: 51.041, lng: -114.081 }),
    ];
    const got = pickNearby({ incidents, alerts, prefs: PREFS, now: NOW, home: HOME }).map((i) => i.id);
    assert.equal(got.length, 3);
    assert.equal(got[0], 'near');
    for (const bad of ['a', 'old', 'elsewhere', 'feed', 'e']) assert.ok(!got.includes(bad), bad);
  });

  it('hourWords and walkWords read naturally', () => {
    assert.equal(hourWords(22), '10 pm');
    assert.equal(hourWords(0), 'midnight');
    assert.equal(hourWords(7), '7 am');
    assert.equal(walkWords(400), 'About a 5-minute walk.');
    assert.equal(walkWords(640), 'About an 8-minute walk.');
  });
});

describe('alertOutgoingEmail', () => {
  it('refuses without CASL branding', () => {
    assert.throws(() => alertOutgoingEmail('r@example.com', [inc({ id: 'a' })], NOW, ORIGIN, { branding: { ...BRANDING, mailingAddress: '' } }), /CASL/);
  });

  it('returns a message with inline art, the text part and the unsubscribe URL', () => {
    const msg = alertOutgoingEmail('r@example.com', [inc({ id: 'a' })], NOW, ORIGIN, { branding: BRANDING, prefs: PREFS });
    assert.equal(msg.to, 'r@example.com');
    assert.equal(msg.unsubscribeUrl, 'https://calgarywatch.ca/map?settings=alerts');
    assert.ok(msg.inline && msg.inline.length >= 3);
    assert.ok(msg.text.length > 0);
  });
});

describe('alert previews (sample data)', () => {
  it('renders every variant under the clip budget with clean text parts', () => {
    const pages = renderAlertPreviews();
    assert.deepEqual(pages.map((p) => p.rendered.variant).sort(), ['emergency', 'held', 'held-resolved', 'home', 'home']);
    for (const p of pages) {
      assert.ok(p.bytes < paper.GMAIL_CLIP_BYTES, p.file);
      assert.ok(!p.html.includes('src="cid:'), `${p.file} inlines its art`);
      assert.deepEqual(paper.longTextLines(p.text), [], p.file);
    }
  });
});

describe('alertPushContent', () => {
  it('names one report in the title and puts its title in the body', () => {
    const { title, body } = alertPushContent([inc({ id: 'a' })]);
    assert.equal(title, 'Report near you');
    assert.equal(body, 'Break-in on 5 St');
  });

  it('counts multiple reports and rolls the rest into +N more', () => {
    const { title, body } = alertPushContent([
      inc({ id: 'a' }),
      inc({ id: 'b', title: 'Grass fire' }),
      inc({ id: 'c', title: 'Flooding' }),
    ]);
    assert.equal(title, '3 reports near you');
    assert.equal(body, 'Break-in on 5 St +2 more');
  });
});
