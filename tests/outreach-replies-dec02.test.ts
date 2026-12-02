import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const reviewed = JSON.parse(readFileSync(new URL('../scripts/discovery/reviewed-sources.json', import.meta.url), 'utf8')) as Array<{ source: { id: string }; records: Array<{ id: string; input: any }> }>;
const inventory = readFileSync(new URL('../src/content/editorial-inventory.json', import.meta.url), 'utf8');

describe('December 2 replies', () => {
  it('Folk dancing adds Dec 19 (last before break) and resumes Sat Jan 9 (Cynthia Wannamaker)', () => {
    const starts = reviewed.find(s => s.source.id === 'calgary-international-folk-dancers')!.records.map(r => r.input.start);
    assert.ok(starts.includes('2026-12-19T12:00:00-06:00'));
    assert.ok(starts.includes('2027-01-09T12:00:00-06:00'));
  });

  it('Destination Art lists its two Rockwell holiday gift picks with Christmas prices (Mo)', () => {
    assert.match(inventory, /Aroma Coffee Set[^"]*\$44 with 20% off/);
    assert.match(inventory, /Blueberry natural pigment set[^"]*\$51\.20/);
    assert.match(inventory, /biz-destination-art-coffee-set\.webp/);
  });
});
