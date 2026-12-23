import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alertText, isQuoteLead } from '../scripts/arctos/applications.ts';

test('quote-tool sign-ups get their own alert with the demo, ad tags and a text script', () => {
  const a = { name: 'Sam Lee', business: 'Sam Fences', phone: '403-555-0142', trade: 'fences', tool: 'quote-fence', utm_source: 'fb', utm_campaign: 'q-fence', consent: 'arctos-quote-v1', createdAt: 1798050000000, status: 'new' };
  assert.equal(isQuoteLead(a), true);
  const t = alertText(a);
  assert.match(t, /New instant-quote tool sign-up/);
  assert.match(t, /Trade: fences/);
  assert.match(t, /arctos-instant-quote\.vercel\.app\/fences\//);
  assert.match(t, /Ad: source=fb, campaign=q-fence/);
  assert.match(t, /Text 403-555-0142: "Hi Sam/);
  assert.match(t, /No email given: answer by text\./);
  assert.doesNotMatch(t, /Email:|Monthly revenue|undefined/);
});

test('apply-form alerts are unchanged', () => {
  const t = alertText({ name: 'Ana', business: 'B', email: 'a@b.co', type: 'Trades', wants: 'Leads', revenue: 'Under $5k', budget: '$100', consent: 'arctos-apply-v1', createdAt: 1, status: 'new' });
  assert.match(t, /New Arctos application/);
  assert.match(t, /Suggested next step: Start with the \$149 fix\./);
});
