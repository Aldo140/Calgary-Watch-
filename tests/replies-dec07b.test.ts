import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const root = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);
const domain = require('../functions/discovery-domain.cjs');
const reviewed = JSON.parse(readFileSync(new URL('scripts/discovery/reviewed-sources.json', root), 'utf8')) as Array<{ source: any; records: Array<{ id: string; input: any }> }>;

const cases = [
  ['calgary-miyake-renshu-kai', 'calgary-miyake-intro-workshop-2026-12-12', '2026-12-12T12:00:00-06:00', 'calgary-miyake-intro-workshop-2026.webp'],
  ['yyc-plants-delivery', 'yyc-plants-grinch-tree-workshop-2026-12-13', '2026-12-13T15:30:00-06:00', 'yyc-plants-grinch-tree-workshop-2026.webp'],
] as const;

describe('December 7 afternoon replies', () => {
  for (const [sourceId, id, start, img] of cases) {
    it(`${id} normalizes with its organizer-site image`, () => {
      const src = reviewed.find(s => s.source.id === sourceId)!;
      const r = src.records.find(x => x.id === id)!;
      const n = domain.normalizeRecord(r.input, src.source, r.id, new Date().toISOString());
      assert.ok(n && n.entity, 'record normalizes');
      assert.equal(n.entity.start, start);
      assert.ok(existsSync(new URL(`public/images/events/${img}`, root)));
    });
  }
});
