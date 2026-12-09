import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PRERENDER_ROUTES, ROUTE_SEO } from '../src/lib/seo';
import { GIFT_PICKS } from '../src/content/giftGuide';
import { giftGuideState, livePicks } from '../src/lib/giftGuide';

describe('gift guide', () => {
  it('publishes Saturday Dec 12 at 6 am Calgary time and ends Christmas', () => {
    assert.equal(giftGuideState(new Date('2026-12-12T11:59:00Z')), 'upcoming');
    assert.equal(giftGuideState(new Date('2026-12-12T12:00:00Z')), 'live');
    assert.equal(giftGuideState(new Date('2026-12-25T06:00:00Z')), 'over');
  });

  it('only shows confirmed picks with a price, Editor’s Picks first', () => {
    const base = { ...GIFT_PICKS.find(p => !p.editorsPick && p.ready)!, editorsPick: false };
    const picks = livePicks([
      { ...base, id: 'a', shop: 'B shop' },
      { ...base, id: 'b', shop: 'A shop', ready: false },
      { ...base, id: 'c', shop: 'Z shop', editorsPick: true },
      { ...base, id: 'd', shop: 'C shop', price: undefined },
    ]);
    assert.deepEqual(picks.map(p => p.id), ['c', 'a']);
  });

  it('every pick has a unique id and an https link', () => {
    assert.equal(new Set(GIFT_PICKS.map(p => p.id)).size, GIFT_PICKS.length);
    assert.ok(ROUTE_SEO['/gift-guide']?.index);
    assert.ok(PRERENDER_ROUTES.includes('/gift-guide'));
    for (const p of GIFT_PICKS) assert.ok(p.url.startsWith('https://'));
  });
});
