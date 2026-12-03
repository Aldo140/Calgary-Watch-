import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const { normalizeRecord } = require('../functions/discovery-domain.cjs');
const reviewed = JSON.parse(readFileSync(new URL('../scripts/discovery/reviewed-sources.json', import.meta.url), 'utf8')) as Array<{ source: any; records: Array<{ id: string; input: any }> }>;
const find = (sourceId: string, id: string) => {
  const batch = reviewed.find(s => s.source.id === sourceId)!;
  return { batch, record: batch.records.find(r => r.id === id)! };
};

describe('Festive December fill (Dec 3)', () => {
  const added: Array<[string, string]> = [
    ['city-of-calgary-nye', 'calgary-nye-2026'],
    ['christmas-at-the-nation', 'christmas-at-the-nation-2026'],
    ['calgary-farmers-market-events', 'grinchmas-cfm-south-2026'],
    ['calgary-farmers-market-events', 'grinchmas-cfm-west-2026'],
    ['calgary-farmers-market-events', 'mini-moos-cfm-south-2026-12-11'],
    ['calgary-farmers-market-events', 'mini-moos-cfm-south-2026-12-18'],
    ['calgary-phil', 'holiday-bells-winter-dreams-2026-12-05'],
    ['calgary-phil', 'salute-to-vienna-2027-01-01-1100-am'],
    ['calgary-phil', 'salute-to-vienna-2027-01-01-330-pm'],
    ['holiday-wonder', 'holiday-wonder-2026'],
  ];
  it('every record passes the publishing validator (invalid ones are dropped silently)', () => {
    for (const [sourceId, id] of added) {
      const { batch, record } = find(sourceId, id);
      assert.ok(record, id);
      assert.doesNotThrow(() => normalizeRecord(record.input, batch.source, record.id), id);
    }
  });
  it('NYE starts at 7 pm Calgary time and runs past the midnight fireworks', () => {
    const nye = find('city-of-calgary-nye', 'calgary-nye-2026').record.input;
    assert.equal(nye.start, '2026-12-31T19:00:00-06:00');
    assert.ok(nye.end > '2027-01-01T00:00:00-06:00');
  });
  it('Christmas at the Nation lists its three market days, Sunday closing at 4 pm', () => {
    const occ = find('christmas-at-the-nation', 'christmas-at-the-nation-2026').record.input.occurrences;
    assert.equal(occ.length, 3);
    assert.equal(occ[2].end, '2026-12-13T16:00:00-06:00');
  });
  it('Holiday Wonder at the BMO Centre carries the 2026 hours, running through Dec 31', () => {
    const hw = find('holiday-wonder', 'holiday-wonder-2026').record.input;
    assert.match(hw.description, /adult night, 18\+/);
    assert.equal(hw.end, '2027-01-01T00:00:00-06:00'); // date-only: end is the midnight after the last day
  });
});
