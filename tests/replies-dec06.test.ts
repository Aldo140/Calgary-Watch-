import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

import { COLUMNS } from '../src/content/columns.ts';

const root = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);
const domain = require('../functions/discovery-domain.cjs');
const editorial = JSON.parse(readFileSync(new URL('src/content/editorial-inventory.json', root), 'utf8')) as { entities: { id: string }[] };
const reviewed = JSON.parse(readFileSync(new URL('scripts/discovery/reviewed-sources.json', root), 'utf8')) as Array<{ source: any; records: Array<{ id: string; input: any }> }>;

describe('December 6 replies', () => {
  it('Iqbal’s approved Arch & Bow column is published, credited and linked from the profile', () => {
    const c = COLUMNS.find(x => x.slug === 'calgary-back-yard-gate-latch')!;
    assert.equal(c.author.name, 'Iqbal Maan');
    assert.equal(c.author.url, 'https://archandbow.ca');
    assert.ok(editorial.entities.some(e => e.id === c.profileId), 'the profile it links from exists');
    for (const b of c.body) if (b.kind === 'photo') assert.ok(existsSync(new URL(`public${b.src}`, root)), b.src);
    assert.match(c.tryThis, /lane side/);
  });

  it('SLUGS (Creepy Boys) is a valid High Performance Rodeo listing with the Bokeh Media photo and an 18+ note', () => {
    const src = reviewed.find(s => s.source.id === 'one-yellow-rabbit')!;
    const r = src.records.find(x => x.id === 'slugs-creepy-boys-2027')!;
    const n = domain.normalizeRecord(r.input, src.source, r.id, new Date().toISOString());
    assert.equal(n.entity.start, '2027-01-27T20:00:00-06:00');
    assert.match(r.input.image.credit, /Bokeh Media/);
    assert.match(r.input.description, /18\+/);
    assert.ok(existsSync(new URL('public/images/orgs/slugs-creepy-boys-2027.webp', root)));
  });
});
