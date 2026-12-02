import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const reviewed = JSON.parse(readFileSync(new URL('../scripts/discovery/reviewed-sources.json', import.meta.url), 'utf8')) as Array<{ source: { id: string }; records: Array<{ id: string; input: any }> }>;

describe('Costume Alchemy workshops (Kim, Dec 2 times)', () => {
  const rows = reviewed.find(s => s.source.id === 'costume-alchemy')!.records.map(r => r.input);
  it('lists all seven workshops', () => assert.equal(rows.length, 7));
  it('Dec 6 Chestermere runs 1-3 pm; every other workshop 7-9 pm', () => {
    assert.equal(rows[0].start, '2026-12-06T13:00:00-06:00');
    for (const r of rows.slice(1)) assert.match(r.start, /T19:00:00-06:00$/);
  });
});
