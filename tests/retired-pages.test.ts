import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeLedger, parseLedger, RETIRED_KEEP_DAYS, slugBase, successorPath, type RetiredEntry } from '../src/lib/retiredPages';
import { renderMovedHtml, renderRetiredHtml } from '../scripts/seo/rewriteHtml';

const now = new Date('2026-12-07T12:00:00-07:00');
const path = (kind: string, slug: string) => `${kind === 'event' ? '/events' : '/markets'}/${slug}`;

test('slugBase drops only the 6-hex listing ID', () => {
  assert.equal(slugBase('alberta-ballet-in-the-nutcracker-54b5f3'), 'alberta-ballet-in-the-nutcracker');
  assert.equal(slugBase('calgary-2026'), 'calgary-2026');
});

test('a republished listing redirects to its next upcoming date', () => {
  const visible = [
    { kind: 'event', slug: 'alberta-ballet-in-the-nutcracker-36810e', start: '2026-12-24T19:00:00-07:00', end: '2026-12-24T21:00:00-07:00' },
    { kind: 'event', slug: 'alberta-ballet-in-the-nutcracker-8eb2ae', start: '2026-12-11T19:00:00-07:00', end: '2026-12-11T21:00:00-07:00' },
    { kind: 'event', slug: 'alberta-ballet-in-peer-gynt-111111', start: '2026-12-11T19:00:00-07:00', end: '2026-12-11T21:00:00-07:00' },
    { kind: 'market', slug: 'alberta-ballet-in-the-nutcracker-222222' },
  ];
  assert.equal(successorPath('/events/alberta-ballet-in-the-nutcracker-54b5f3', visible, path, now), '/events/alberta-ballet-in-the-nutcracker-8eb2ae');
  assert.equal(successorPath('/events/ghost-teas-2f3e8d', visible, path, now), undefined);
});

test('when every copy is over, the most recent one wins', () => {
  const visible = [
    { kind: 'event', slug: 'jazz-combos-aaaaaa', start: '2026-11-01T19:00:00-07:00', end: '2026-11-01T21:00:00-07:00' },
    { kind: 'event', slug: 'jazz-combos-bbbbbb', start: '2026-11-20T19:00:00-07:00', end: '2026-11-20T21:00:00-07:00' },
  ];
  assert.equal(successorPath('/events/jazz-combos-702d3f', visible, path, now), '/events/jazz-combos-bbbbbb');
});

test('the ledger keeps the newest copy and forgets listings a year after they ended', () => {
  const old: RetiredEntry = { path: '/events/a-111111', kind: 'event', title: 'A', end: '2025-11-01T00:00:00Z', seenAt: '2025-11-01T00:00:00Z' };
  const kept: RetiredEntry = { path: '/events/b-222222', kind: 'event', title: 'B old', end: '2026-11-01T00:00:00Z', seenAt: '2026-11-01T00:00:00Z' };
  const fresh: RetiredEntry = { ...kept, title: 'B', seenAt: now.toISOString() };
  const merged = mergeLedger([old, kept], [fresh], now);
  assert.deepEqual(merged.map(e => e.title), ['B']);
  assert.ok(RETIRED_KEEP_DAYS >= 365);
});

test('parseLedger refuses anything that is not an event or market path', () => {
  const entries = parseLedger({ entries: [
    { path: '/events/ok-123456', title: 'OK' },
    { path: '/admin', title: 'nope' },
    { path: '/events/../x', title: 'nope' },
    { path: '/markets/fine', title: 7 },
  ] });
  assert.deepEqual(entries.map(e => e.path), ['/events/ok-123456']);
  assert.deepEqual(parseLedger(null), []);
});

test('an ended event page is noindex, says it ended, and links onward', () => {
  const html = renderRetiredHtml({ kind: 'event', title: 'Ghost <Teas>', start: '2026-10-30T19:00:00-06:00', end: '2026-10-30T21:00:00-06:00', venue: 'Lougheed House', organizer: 'Lougheed House', organizerPath: '/local/lougheed-house' }, now);
  assert.match(html, /<meta name="robots" content="noindex, follow"/);
  assert.match(html, /This event has ended/);
  assert.match(html, /Ghost &lt;Teas&gt;/);
  assert.match(html, /href="\/local\/lougheed-house"/);
  assert.match(html, /href="\/events"/);
  assert.doesNotMatch(html, /rel="canonical"/);
  assert.doesNotMatch(html, /<script/);
});

test('an unconfirmed upcoming listing does not claim it ended', () => {
  const html = renderRetiredHtml({ kind: 'event', title: 'Later', start: '2027-01-10T19:00:00-07:00', end: '2027-01-10T21:00:00-07:00' }, now);
  assert.match(html, /No longer listed/);
  assert.doesNotMatch(html, /has ended/);
  const market = renderRetiredHtml({ kind: 'market', title: 'Some market' }, now);
  assert.match(market, /Not currently listed/);
  assert.match(market, /href="\/markets"/);
});

test('a moved listing is an instant redirect with a canonical to the new page', () => {
  const html = renderMovedHtml('/events/alberta-ballet-in-the-nutcracker-8eb2ae', 'The Nutcracker', 'https://calgarywatch.ca');
  assert.match(html, /<meta http-equiv="refresh" content="0; url=\/events\/alberta-ballet-in-the-nutcracker-8eb2ae"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/calgarywatch.ca\/events\/alberta-ballet-in-the-nutcracker-8eb2ae"/);
  assert.doesNotMatch(html, /name="robots"/, 'a redirect must not also say noindex');
  assert.match(html, /location.replace\("\/events\/alberta-ballet-in-the-nutcracker-8eb2ae"/);
});
