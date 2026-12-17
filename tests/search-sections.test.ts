import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sectionsFor } from '../src/lib/searchSections';
import inventory from '../src/content/editorial-inventory.json';

test('Dec 2026 search demand: "daytrips" and friends land on Getaways', () => {
  for (const q of ['daytrips', 'day trips', 'Day trips from Calgary', 'getaway', 'weekend getaway']) {
    assert.deepEqual(sectionsFor(q).map(s => s.to), ['/getaways'], q);
  }
  assert.deepEqual(sectionsFor('date night').map(s => s.to), ['/date-night']);
  assert.deepEqual(sectionsFor('trivia'), []);
  assert.deepEqual(sectionsFor('getaway', true), [], 'a community search keeps its own answer');
});

test('bowling, the most searched term, has Calgary alleys from their own sites', () => {
  const lanes = (inventory.entities as Array<{ id: string; tags?: string[]; address?: string }>).filter(e => e.tags?.includes('bowling'));
  assert.ok(lanes.length >= 8, `${lanes.length} bowling listings`);
  for (const e of lanes) assert.match(e.address ?? '', /Calgary/, e.id);
});
