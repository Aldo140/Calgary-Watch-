/**
 * The one-time "new year, new look" hello (scripts/digest/newLook.ts):
 * the gate, the card in each register, the plain-text part, and the
 * sender wiring (Monday brief, combined, Thursday; not welcomes; once a
 * week per reader).
 *
 * Run with: node --import tsx --test tests/new-look.test.ts
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { buildDigestSummary, digestWeekKey, unsubscribeUrl, type DigestRecipient } from '../src/lib/digest.js';
import { buildEventPicks, type EventInterestId } from '../src/lib/eventPicks.js';
import { allUnsubscribeUrl, eventsUnsubscribeUrl } from '../src/lib/eventsDigest.js';
import type { Event } from '../src/types/discovery.js';
import type { Incident } from '../src/types/index.js';
import {
  renderCombinedHtml, renderCombinedText, renderDigestHtml, renderDigestText, renderEventsHtml, renderEventsText,
  renderWelcomeHtml, renderWelcomeText, type DigestBranding,
} from '../scripts/digest/render.js';
import { isNewLookWeek, NEW_LOOK_NOTE, NEW_LOOK_WEEK_KEY, newLookWeekKey } from '../scripts/digest/newLook.js';
import { digestImages } from '../scripts/digest/art.js';
import { validateImages } from '../scripts/digest/images.js';
import { GMAIL_CLIP_BYTES, htmlBytes } from '../scripts/digest/paper/index.js';

const NOW = Date.UTC(2026, 7, 17, 15, 0, 0);
const THURSDAY = Date.UTC(2026, 7, 20, 14, 0, 0);
const HOUR = 3_600_000;
const HOME = { lat: 51.0447, lng: -114.0719 };
const BRANDING: DigestBranding = {
  senderName: 'Calgary Watch', mailingAddress: '4825 Mount Royal Gate SW, Calgary, AB T3E 6K6',
  supportEmail: 'hello@calgarywatch.ca', origin: 'https://calgarywatch.ca',
};
const PROFILE: DigestRecipient = { uid: 'u1', email: 'vicky@example.com', displayName: 'Vicky Penny', neighborhood: 'Beltline', weeklyDigestOptIn: true, weeklyDigestOptInAt: Date.UTC(2026, 6, 2) };
const SAMPLE: Incident[] = [{
  id: 'p1', title: 'Break and enter on the 200 block', description: 'Body', category: 'crime', neighborhood: 'Beltline',
  lat: HOME.lat + 0.002, lng: HOME.lng, timestamp: NOW - 8 * HOUR, name: 'A neighbour', verified_status: 'unverified',
  report_count: 1, visibility: 'public', data_source: 'official', source_name: 'Calgary Police Service',
} as Incident];
const summary = buildDigestSummary({ incidents: SAMPLE, profile: PROFILE, home: HOME, now: NOW });
const unsub = unsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32));
const monday = { summary, displayName: PROFILE.displayName, unsubscribeUrl: unsub, branding: BRANDING, recipient: PROFILE.email, offerThursday: true };

const ev = (id: string, title: string, days: number, hour: number): Event => {
  const start = new Date(THURSDAY + days * 24 * HOUR + (hour - 8) * HOUR).toISOString();
  return {
    kind: 'event', id, slug: id, title, summary: '', description: '', categories: [], tags: [],
    sources: [{ name: 'Organizer', url: 'https://example.org', kind: 'official' }], status: 'published', verification: 'source-feed', updatedAt: '2026-08-18',
    start, end: new Date(Date.parse(start) + 2 * HOUR).toISOString(), timezone: 'America/Edmonton', pricing: 'paid', organizer: 'Organizer', address: 'Calgary',
    venue: 'Ironwood Stage', neighbourhood: 'Inglewood',
  } as Event;
};
const EVENTS = [ev('jazz', 'Late-night jazz at the Ironwood', 1, 21), ev('phil', 'Calgary Phil plays Beethoven 7', 2, 19)];
const picks = (now: number, days: number) => buildEventPicks({ entities: EVENTS, occurrences: [], interests: ['music'], homeArea: 'Beltline', goingIds: new Set(), now: new Date(now), days, limit: 8 });
const thursday = {
  picks: picks(THURSDAY, 10), interests: ['music'] as EventInterestId[], area: 'Beltline', displayName: PROFILE.displayName,
  unsubscribeUrl: eventsUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)), branding: BRANDING, at: THURSDAY, recipient: PROFILE.email,
};
const combined = {
  summary, picks: picks(NOW, 7), interests: ['music'] as EventInterestId[], area: 'Beltline', displayName: PROFILE.displayName, branding: BRANDING, recipient: PROFILE.email,
  unsubscribeAllUrl: allUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)), unsubscribeMondayUrl: unsub,
  unsubscribeEventsUrl: eventsUnsubscribeUrl(BRANDING.origin, 'u1', 'a'.repeat(32)),
};

const HEADING_HTML = /Happy new year\. New year, (<span[^>]*>)?new look\./;

describe('new-look gate', () => {
  it('is the ISO week of Mon Jan 4 and Thu Jan 7 2027, Calgary clock, and not the week after', () => {
    assert.equal(NEW_LOOK_WEEK_KEY, '2027-W01');
    // Monday 09:00 and Thursday 08:00 Calgary (UTC-7 in January).
    assert.equal(digestWeekKey(Date.UTC(2027, 0, 4, 16)), NEW_LOOK_WEEK_KEY);
    assert.equal(digestWeekKey(Date.UTC(2027, 0, 7, 15)), NEW_LOOK_WEEK_KEY);
    assert.equal(isNewLookWeek(digestWeekKey(Date.UTC(2027, 0, 4, 16)), {}), true);
    assert.equal(isNewLookWeek(digestWeekKey(Date.UTC(2027, 0, 11, 16)), {}), false);
    assert.equal(isNewLookWeek('2026-W53', {}), false);
  });

  it('can be moved or turned off, and refuses a malformed override', () => {
    assert.equal(newLookWeekKey({ DIGEST_NEW_LOOK_WEEK: '2027-W02' }), '2027-W02');
    assert.equal(isNewLookWeek('2027-W01', { DIGEST_NEW_LOOK_WEEK: '2027-W02' }), false);
    assert.equal(newLookWeekKey({ DIGEST_NEW_LOOK_WEEK: 'off' }), null);
    assert.equal(isNewLookWeek('2027-W01', { DIGEST_NEW_LOOK_WEEK: 'off' }), false);
    assert.equal(newLookWeekKey({ DIGEST_NEW_LOOK_WEEK: ' ' }), NEW_LOOK_WEEK_KEY);
    assert.throws(() => newLookWeekKey({ DIGEST_NEW_LOOK_WEEK: 'January' }), /DIGEST_NEW_LOOK_WEEK/);
  });

  it('carries the approved copy, with a reply invitation', () => {
    assert.equal(NEW_LOOK_NOTE.heading, 'Happy new year. New year, new look.');
    assert.match(NEW_LOOK_NOTE.body, /^Hey there\./);
    assert.match(NEW_LOOK_NOTE.body, /grateful to have you as part of the CalgaryWatch community/);
    assert.match(NEW_LOOK_NOTE.body, /We hope you like the new look\./);
    assert.match(NEW_LOOK_NOTE.body, /replying right to this email/);
    assert.equal(NEW_LOOK_NOTE.signoff, 'The CalgaryWatch team');
  });
});

const CASES = [
  { name: 'monday', html: (n: boolean) => renderDigestHtml({ ...monday, newLook: n }), text: (n: boolean) => renderDigestText({ ...monday, newLook: n }), card: 'cw-card' },
  { name: 'thursday', html: (n: boolean) => renderEventsHtml({ ...thursday, newLook: n }), text: (n: boolean) => renderEventsText({ ...thursday, newLook: n }), card: 'cw-keep' },
  { name: 'combined', html: (n: boolean) => renderCombinedHtml({ ...combined, newLook: n }), text: (n: boolean) => renderCombinedText({ ...combined, newLook: n }), card: 'cw-card' },
];

describe('new-look card in each email', () => {
  for (const c of CASES) {
    describe(c.name, () => {
      const on = c.html(true);
      const off = c.html(false);
      const text = c.text(true);

      it('shows only when asked', () => {
        assert.match(on, HEADING_HTML);
        assert.ok(on.includes('cw-new-look'));
        assert.ok(!off.includes('cw-new-look'));
        assert.doesNotMatch(off, /New year, (<span[^>]*>)?new look/);
        assert.ok(!c.text(false).includes(NEW_LOOK_NOTE.heading));
      });

      it('sits right after the masthead, before the h1 and the cover', () => {
        const at = on.indexOf('cw-new-look');
        assert.ok(at > 0 && at < on.search(/<h1[\s>]/), 'before the h1');
        const cover = on.search(/src="cid:cover-/);
        if (cover > 0) assert.ok(at < cover, 'before the cover');
      });

      it('uses the register card (white on record/blend, yellow on weekend)', () => {
        const start = on.lastIndexOf('<table', on.indexOf('cw-new-look'));
        const table = on.slice(start, on.indexOf('>', start) + 1);
        assert.ok(table.includes(c.card), table);
        assert.ok(table.includes('border:1px solid transparent'), 'visible in forced colours');
      });

      it('keeps the email whole: one h1, inline art only, under the clip, CASL lines', () => {
        assert.equal((on.match(/<h1[\s>]/g) ?? []).length, 1);
        assert.deepEqual(validateImages(on, digestImages(on)), []);
        assert.ok(htmlBytes(on) < GMAIL_CLIP_BYTES);
        assert.ok(on.includes('4825 Mount Royal Gate SW') && text.includes('4825 Mount Royal Gate SW'));
      });

      it('avoids the banned patterns', () => {
        const card = on.slice(on.indexOf('cw-new-look') - 200, on.indexOf('The CalgaryWatch team') + 40);
        assert.ok(!/text-transform|letter-spacing:\s*[1-9]|::before|::after|<hr|border-(top|bottom):\s*[1-9]/i.test(card), card);
      });

      it('has a plain-text version within 72 columns', () => {
        assert.ok(text.includes(NEW_LOOK_NOTE.heading));
        assert.ok(text.includes('Hey there.'));
        assert.ok(text.includes(NEW_LOOK_NOTE.signoff));
        const long = text.split('\n').filter((l) => l.length > 72 && !/https?:\/\//.test(l));
        assert.deepEqual(long, []);
        assert.ok(text.indexOf(NEW_LOOK_NOTE.heading) < text.indexOf('Hey there.'));
      });
    });
  }

  it('welcomes never carry it', () => {
    const w = { ...monday, newLook: true } as Parameters<typeof renderWelcomeHtml>[0];
    assert.ok(!renderWelcomeHtml(w).includes('cw-new-look'));
    assert.ok(!renderWelcomeText(w).includes(NEW_LOOK_NOTE.heading));
  });
});

describe('sender wiring', () => {
  const weekly = readFileSync(new URL('../scripts/digest/weekly.ts', import.meta.url), 'utf8');
  const events = readFileSync(new URL('../scripts/digest/events.ts', import.meta.url), 'utf8');

  it('Monday gates on the send week key, skips welcomes, and records it on the ledger', () => {
    assert.match(weekly, /const newLook = isNewLookWeek\(weekKey\);/);
    assert.match(weekly, /newLook: !isFirstEmail && newLook,/);
    assert.match(weekly, /contribution,\n\s+newLook,\n/, 'combined email gets it');
    assert.match(weekly, /\.\.\.\(shared\.newLook \? \{ newLook: true \} : \{\}\)/);
    assert.match(weekly, /\.\.\.\(newLook \? \{ newLook: true \} : \{\}\)/);
  });

  it('Thursday gates on the week key, skips first Thursdays, and does not repeat Monday', () => {
    assert.match(events, /const newLook = isNewLookWeek\(weekKey\);/);
    assert.match(events, /mondayHadNewLook = monday\?\.status === 'sent' && monday\.newLook === true;/);
    assert.match(events, /newLook: newLook && !!profile\.eventsWelcomeSentAt && !mondayHadNewLook,/);
  });
});
