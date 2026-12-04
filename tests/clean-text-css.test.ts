import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanBlock, cleanText } from '../src/lib/cleanText.ts';

test('drops Squarespace block CSS left in a scraped description', () => {
  const raw = 'ARTIST BIOS #block-yui_3_17_2_1_1795016449545_55966 { --sqs-block-content-flex: 0; } #block-yui_3_17_2_1_1795016449545_55966 { --opacity: 100%; transform: var(--block-transform); transform-origin: var(--origin-x) var(--origin-y); } Considering the subterranean forces that shape us.';
  assert.equal(cleanText(raw), 'ARTIST BIOS Considering the subterranean forces that shape us.');
});

test('drops inline <style> blocks', () => {
  assert.equal(cleanBlock('Intro <style>.x { color: red; }</style>after').replace(/\s+/g, ' '), 'Intro after');
});

test('keeps ordinary text with braces or hashtags', () => {
  assert.equal(cleanText('Join us for #YYCArts {all ages} tonight.'), 'Join us for #YYCArts {all ages} tonight.');
});
