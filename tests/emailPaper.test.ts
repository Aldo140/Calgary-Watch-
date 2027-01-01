/**
 * The paper kit (scripts/digest/paper): escaping, cid-only images that pass
 * validateImages, the register chooser, dark mode, the hard design rules, the
 * art budget and the Gmail clip budget.
 */

import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import * as paper from '../scripts/digest/paper/index.js';
import { validateImages, pngSize } from '../scripts/digest/images.js';
import { assertBrandingComplete } from '../scripts/digest/render.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://calgarywatch.ca';
const BRAND: paper.Branding = { senderName: 'Calgary Watch', mailingAddress: '1 Test St SW, Calgary, AB', supportEmail: 'hello@calgarywatch.ca', origin: ORIGIN };
const EVIL = `<script>alert("x")</script>&'"`;

/** A sample email per register, composed like the senders will. */
function sample(register: paper.Register, title = 'Sample'): string {
  const rows: string[] = [];
  if (register === 'notice') {
    rows.push(paper.masthead({ register: 'notice', desk: 'Your account', date: 'Friday, January 1' }));
    rows.push(paper.sectionRow({ register, inner: paper.noticeCard({ status: 'action', cover: 'account-verify', title, pairs: [['Email', paper.maskEmail('pat@example.com')]], cta: { label: 'Confirm my email', href: `${ORIGIN}/verify` } }) }));
  } else if (register === 'stoppress') {
    rows.push(paper.stopPressBand({ ago: paper.raw(`12 minutes ago · ${paper.distance(400).html} from home`), headline: title, safety: 'In danger right now? Call 911.' }));
  } else if (register === 'events') {
    rows.push(paper.masthead({ register: 'events', date: 'Thursday, January 7', place: 'Beltline', chip: 'Thursday picks' }));
    rows.push(paper.cover({ register: 'events', cover: 'thursday', headline: title, highlight: title.split(' ')[0] }));
    rows.push(paper.sectionRow({ register, inner: paper.ticketHero({ title: 'Show', venue: 'Hall', stamp: true, stub: { day: 'Saturday', when: 'January 9, 7:30 pm' }, rsvpHref: `${ORIGIN}/e/1?rsvp=1` }) }));
  } else {
    rows.push(paper.masthead({ register, date: 'Monday, January 11', edition: 'Beltline edition', chip: 'The Monday brief', tabs: register === 'both' ? [{ label: 'Near home', href: '#near-home', shape: 'record' }] : undefined }));
    rows.push(paper.headline({ register, text: title, highlight: title.split(' ')[0], byline: { line1: 'By your neighbours at CalgaryWatch' } }));
    rows.push(paper.cover({ register, cover: paper.coverFor(register === 'both' ? 'combined' : 'digest', { month: 0 })!, caption: { lead: 'Sunset tonight 4:53 pm.' } }));
    rows.push(paper.sectionRow({ register, inner: paper.reportList([{ category: 'crime', title: 'Bike taken', href: `${ORIGIN}/map`, meta: 'came in Sat', metres: 400 }]) }));
    if (register === 'both') rows.push(paper.fold({}));
  }
  rows.push(paper.signoff({ register, head: 'See you next Monday.' }));
  rows.push(paper.footer({ register, branding: BRAND, why: 'Why you get this.', links: paper.footerLinks({ origin: ORIGIN, unsubscribeUrl: `${ORIGIN}/unsubscribe?list=monday`, plainUrl: `${ORIGIN}/email/plain?id=1` }) }));
  return paper.paperDocument({ title, preheader: 'Preview line', register, body: rows });
}

describe('paper kit: register chooser', () => {
  it('picks the register from the email kind first', () => {
    assert.equal(paper.registerFor('alert'), 'stoppress');
    for (const k of ['verify', 'claim', 'vendor', 'feature-lead', 'webinar', 'pick-followup'] as const) assert.equal(paper.registerFor(k), 'notice');
    assert.equal(paper.registerFor('digest', { safety: true, events: true }), 'safety');
    assert.equal(paper.registerFor('events', { safety: true, events: true }), 'events');
    assert.equal(paper.registerFor('events-welcome'), 'events');
    assert.equal(paper.registerFor('combined'), 'both');
  });
  it('picks the welcome register from the lists', () => {
    assert.equal(paper.registerFor('welcome', { safety: true, events: false }), 'safety');
    assert.equal(paper.registerFor('welcome', { safety: true, events: true }), 'both');
    assert.equal(paper.registerFor('welcome', { safety: false, events: true }), 'events');
    assert.equal(paper.registerFor('welcome'), 'safety');
    assert.equal(paper.registerForLists({ safety: false, events: false }), 'safety');
  });
  it('has a register for every kind and a cover for every kind but alerts', () => {
    for (const kind of paper.EMAIL_KINDS) {
      assert.ok(paper.REGISTERS.includes(paper.registerFor(kind)));
      const c = paper.coverFor(kind, { month: 6 });
      if (kind === 'alert') assert.equal(c, null); else assert.ok(c && c in paper.COVERS, kind);
    }
    assert.equal(paper.coverFor('digest', { month: 0 }), 'envelope-winter');
    assert.equal(paper.coverFor('digest', { month: 6 }), 'envelope-summer');
    assert.equal(paper.coverFor('digest', { month: 0, quiet: true }), 'monday-quiet');
    assert.equal(paper.coverFor('digest', { month: 0, cityEdition: true }), 'monday-city');
    assert.equal(paper.coverFor('welcome', { month: 0, lists: { safety: true, events: true } }), 'your-week');
    assert.equal(paper.coverFor('welcome', { month: 0, lists: { safety: false, events: true } }), 'welcome-events');
  });
});

describe('paper kit: escaping and links', () => {
  it('escapes every plain-text argument', () => {
    const html = [
      paper.headline({ register: 'safety', salutation: EVIL, text: `${EVIL} near home`, highlight: EVIL, deck: EVIL }),
      paper.noticeCard({ status: 'received', title: EVIL, body: EVIL, pairs: [[EVIL, EVIL]], smallPrint: [EVIL] }),
      paper.reportRow({ category: 'crime', title: EVIL, href: '#x', meta: EVIL, community: EVIL }),
      paper.ticketRow({ tone: 'tint', stub: { big: EVIL }, title: EVIL, body: EVIL, meta: EVIL }),
      paper.chip(EVIL), paper.preheader(EVIL),
      paper.footer({ register: 'safety', branding: { ...BRAND, senderName: EVIL }, why: EVIL, links: [{ label: EVIL, href: '#' }], recipient: EVIL }),
    ].join('');
    assert.ok(!html.includes('<script>'), 'raw script tag leaked');
    assert.ok(html.includes('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&#39;&quot;'));
  });
  it('lets only a kit-built raw() fragment through', () => {
    assert.match(paper.t(paper.raw('<b>ok</b>')), /<b>ok<\/b>/);
    assert.equal(paper.t('<b>'), '&lt;b&gt;');
  });
  it('refuses javascript: and data: links', () => {
    assert.throws(() => paper.button({ label: 'Go', href: 'javascript:alert(1)', tone: 'record' }));
    assert.throws(() => paper.textLink('Go', 'data:text/html,x'));
    assert.throws(() => paper.href('//evil.example'));
    assert.doesNotThrow(() => paper.href('https://calgarywatch.ca/map'));
  });
  it('requires aria-labels to start with the visible label', () => {
    assert.throws(() => paper.button({ label: 'Open the map', href: '#', tone: 'stop', ariaLabel: 'Map' }));
    assert.throws(() => paper.footerLink({ label: 'Stop', href: '#', ariaLabel: 'Unsubscribe' }));
  });
  it('speaks distances in words', () => {
    assert.equal(paper.distance(240).html, '<span role="img" aria-label="240 metres">240 m</span>');
    assert.equal(paper.distanceWords(1000), '1 kilometre');
    assert.equal(paper.distanceWords(1440), '1.4 kilometres');
  });
});

describe('paper kit: documents', () => {
  for (const register of paper.REGISTERS) {
    describe(register, () => {
      const html = sample(register, 'Five reports near home');
      const images = paper.paperImages(html);

      it('uses cid images only, and they all pass validateImages', () => {
        assert.deepEqual(validateImages(html, images), []);
        assert.ok(!/src="(?!cid:)/.test(html.replace(/<link [^>]*>/g, '')), 'a non-cid src slipped in');
        assert.ok(!/url\(\s*['"]?https?:[^)]*\.(png|jpe?g|webp|gif)/i.test(html), 'no CSS background images');
      });

      it('has the a11y shell', () => {
        assert.match(html, /^<!DOCTYPE html><html lang="en-CA"/);
        assert.match(html, /<meta name="color-scheme" content="light dark">/);
        assert.match(html, /<title>Five reports near home<\/title>/);
        assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, 'exactly one h1');
        const tables = html.match(/<table\b[^>]*>/g) ?? [];
        for (const tag of tables) assert.match(tag, /role="presentation"/, tag.slice(0, 80));
        for (const tag of html.match(/<img\b[^>]*>/g) ?? []) assert.match(tag, /\salt="/, tag.slice(0, 80));
      });

      it('carries the designed dark mode and the Outlook.com copies', () => {
        assert.match(html, /@media \(prefers-color-scheme:dark\)\{/);
        assert.match(html, /\[data-ogsc\] \.cw-ink/);
        assert.match(html, /\[data-ogsb\] \.cw-card/);
        assert.match(html, /\.cw-img-night\{display:block!important/);
        assert.match(html, /@media \(forced-colors:active\)/);
        assert.match(html, /prefers-reduced-motion/);
      });

      it('keeps the CASL footer and the unsubscribe as live text', () => {
        assert.ok(html.includes('1 Test St SW, Calgary, AB'));
        assert.ok(html.includes('mailto:hello@calgarywatch.ca'));
        assert.match(html, />Unsubscribe<\/a>/);
      });

      it('breaks none of the hard design rules', () => {
        const visible = html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
        assert.ok(!/text-transform:\s*uppercase/i.test(visible), 'no uppercase labels');
        assert.ok(!/letter-spacing:\s*[0-9.]*[1-9]/.test(visible.replace(/letter-spacing:\s*-/g, '')), 'tracking is only ever negative');
        assert.ok(!/<hr\b/i.test(visible), 'no rules');
        assert.ok(!/border-(top|bottom):\s*1px solid #(?!fff)/i.test(visible), 'no hairline rules');
        assert.ok(!/>\s*\d{2}\s*\/\s/.test(visible), 'no numbered eyebrows');
        assert.ok(!/>\s*[—–-]{1,2}\s*[A-Z]/.test(visible), 'no accent dash before labels');
        assert.ok(!/linear-gradient|radial-gradient|box-shadow/.test(visible), 'no gradients or shadows');
      });

      it('fits Gmail\'s clip budget', () => {
        assert.ok(paper.htmlBytes(html) < paper.GMAIL_CLIP_BYTES, `${paper.htmlBytes(html)} bytes`);
      });
    });
  }

  it('stop press has no cover; notices and the record do', () => {
    assert.ok(!sample('stoppress').includes('cw-paper-cover-'));
    assert.ok(sample('notice').includes('cw-paper-cover-account-verify'));
    assert.ok(sample('safety').includes('cw-paper-cover-envelope-winter'));
  });

  it('paperImages returns only what is referenced and refuses unknown cids', () => {
    const html = paper.twin('seal-desk', 104);
    assert.deepEqual(paper.paperImages(html).map((i) => i.cid), ['cw-paper-seal-desk', 'cw-paper-seal-desk-night']);
    assert.throws(() => paper.paperImages('<img src="cid:nope" width="1" height="1" alt="">'));
    const photo = { cid: 'pick-1', filename: 'p.jpg', contentType: 'image/jpeg', base64: 'AA==' };
    assert.deepEqual(paper.paperImages('<img src="cid:pick-1">', [photo, { ...photo, cid: 'unused' }]).map((i) => i.cid), ['pick-1']);
    const resend = paper.toResendAttachments(paper.paperImages(html));
    assert.deepEqual(Object.keys(resend[0]).sort(), ['content', 'content_id', 'content_type', 'filename']);
  });

  it('the footer refuses incomplete or placeholder branding, like render.ts', () => {
    const bad = [{ ...BRAND, mailingAddress: ' ' }, { ...BRAND, senderName: '' }, { ...BRAND, supportEmail: '' }, { ...BRAND, mailingAddress: 'YOUR_ADDRESS' }];
    for (const b of bad) {
      assert.throws(() => assertBrandingComplete(b));
      assert.throws(() => paper.assertPaperBranding(b));
      assert.throws(() => paper.footer({ register: 'safety', branding: b, why: 'x', links: [] }));
    }
    assert.doesNotThrow(() => assertBrandingComplete(BRAND));
    assert.doesNotThrow(() => paper.assertPaperBranding(BRAND));
  });
});

describe('paper kit: art', () => {
  it('every cover is a 1056x704 JPEG under budget, declared at its real size', () => {
    for (const [key, c] of Object.entries(paper.COVERS)) {
      const file = join(root, c.path);
      assert.ok(statSync(file).size <= paper.COVER_BUDGET_BYTES, `${key} is ${statSync(file).size} bytes`);
      assert.ok(statSync(file).size < 120 * 1024);
      const size = paper.jpegSize(readFileSync(file).toString('base64'));
      assert.deepEqual(size, { width: c.width, height: c.height }, key);
      assert.ok(c.alt.length > 20, `${key} needs real alt text`);
    }
  });
  it('every mark is a PNG under budget with the declared size', () => {
    for (const [key, m] of Object.entries(paper.MARKS)) {
      const file = join(root, m.path);
      assert.ok(statSync(file).size <= paper.MARK_BUDGET_BYTES, `${key} is ${statSync(file).size} bytes`);
      assert.deepEqual(pngSize(readFileSync(file).toString('base64')), { width: m.width, height: m.height }, key);
    }
  });
  it('never ships a banned illustration', () => {
    const all = JSON.stringify({ c: paper.COVERS, m: paper.MARKS });
    for (const banned of ['community-v1', 'start-market', 'start-weekend', 'collage', 'city-guide', 'cover-welcome', 'cover-business']) {
      assert.ok(!all.includes(banned), banned);
    }
  });
});

describe('paper kit: tokens', () => {
  it('every colour pair meets AA', () => {
    for (const [fg, bg, min, label] of paper.CONTRAST_PAIRS) {
      const ratio = paper.contrastRatio(fg, bg);
      assert.ok(ratio >= min, `${label}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
    }
  });
  it('gives each register its own shape', () => {
    assert.equal(paper.tokensFor('safety').radiusCard, 14);
    assert.equal(paper.tokensFor('events').radiusCard, 24);
    assert.equal(paper.tokensFor('events').ground, '#F7F2E8');
    assert.equal(paper.tokensFor('safety').ground, '#FAF8F3');
    assert.equal(paper.groundFor('both', 'back'), '#F7F2E8');
  });
});

describe('paper kit: plain text', () => {
  it('wraps at 72 and keeps URLs whole', () => {
    const text = paper.textDocument([
      paper.textMasthead(['The Monday brief', 'Monday, January 11', 'Beltline edition']),
      paper.textItem('Bike taken from the rack at Haultain Park. Crime, 400 metres from home, came in Sat night.'),
      paper.textLinkLine('Map', `${ORIGIN}/map?incident=${'x'.repeat(70)}`),
      paper.textFooter({ why: 'You get this because you turned on the Monday brief.', links: [{ label: 'Unsubscribe', href: `${ORIGIN}/u` }], branding: BRAND }),
    ]);
    assert.deepEqual(paper.longTextLines(text), []);
    assert.match(text, /^CALGARYWATCH · The Monday brief/);
    assert.ok(text.includes('1 Test St SW, Calgary, AB'));
  });
});
