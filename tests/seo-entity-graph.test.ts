import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPageJsonLd } from '../src/lib/seo';
import { ORGANIZATION_ID, WEBSITE_ID } from '../src/lib/entityGraph';

const shell = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const siteGraph = JSON.parse(shell.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);

test('the site graph in index.html carries the ids every page points at', () => {
  const ids = siteGraph['@graph'].map((n: { '@id': string }) => n['@id']);
  assert.ok(ids.includes(ORGANIZATION_ID));
  assert.ok(ids.includes(WEBSITE_ID));
});

test('every page links back to the site and its publisher', () => {
  for (const path of ['/', '/map', '/community', '/safety', '/check-your-community']) {
    const page = buildPageJsonLd(path, 'https://calgarywatch.ca') as Record<string, any>;
    assert.equal(page.isPartOf['@id'], WEBSITE_ID, path);
    assert.equal(page.publisher['@id'], ORGANIZATION_ID, path);
  }
});

test('safety and community pages name Calgary and their sources as entities', () => {
  const safety = buildPageJsonLd('/safety', 'https://calgarywatch.ca') as Record<string, any>;
  assert.equal(safety.spatialCoverage.name, 'Calgary');
  assert.ok(safety.mentions.some((m: { name: string }) => m.name === 'Calgary Police Service'));
  assert.ok(safety.about.every((a: unknown) => typeof a === 'object'));
  const check = buildPageJsonLd('/check-your-community', 'https://calgarywatch.ca') as Record<string, any>;
  assert.equal(check.isBasedOn['@type'], 'Dataset');
});
