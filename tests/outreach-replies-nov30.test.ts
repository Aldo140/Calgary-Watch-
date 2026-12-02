import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const reviewed = JSON.parse(readFileSync(new URL('../scripts/discovery/reviewed-sources.json', import.meta.url), 'utf8')) as Array<{ source: { id: string }; records: Array<{ id: string; input: any }> }>;
const records = (id: string) => reviewed.find(s => s.source.id === id)!.records.map(r => r.input);

describe('November 30 replies', () => {
  it('FACE Winter Market is Sunday Dec 13, noon to 4, free (Negin, FACE Alberta)', () => {
    const [market] = records('face-alberta');
    assert.equal(market.start, '2026-12-13T12:00:00-06:00');
    assert.equal(market.end, '2026-12-13T16:00:00-06:00');
    assert.equal(market.pricing, 'free');
    assert.equal(market.address, '#140 6046 12th Street SE, Calgary, AB');
  });

  it('Folk dancing runs Saturdays noon to 3 with a beginner first hour (Cynthia Wannamaker)', () => {
    const sessions = records('calgary-international-folk-dancers');
    assert.deepEqual(sessions.slice(0, 2).map(s => [s.start, s.end]), [
      ['2026-12-05T12:00:00-06:00', '2026-12-05T15:00:00-06:00'],
      ['2026-12-12T12:00:00-06:00', '2026-12-12T15:00:00-06:00'],
    ]);
    for (const s of sessions) assert.match(s.description, /first visit is free/);
  });
});
