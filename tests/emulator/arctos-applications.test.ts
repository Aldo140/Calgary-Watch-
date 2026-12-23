/** Run with Firebase emulators:exec; never connects to a production project. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host || !/^127\.0\.0\.1:|^localhost:/.test(host)) throw Error('Run inside the local Firestore emulator; remote projects are forbidden.');
const url = `http://${host}/v1/projects/demo-arctos-apply/databases/(default)/documents/arctos_applications`;

/** Same unauthenticated REST write the static pages make. */
async function create(data: Record<string, string | number>) {
  const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }]));
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
  return r.status;
}
const quote = { name: 'Sam Lee', business: 'Sam Fences', phone: '403-555-0142', trade: 'fences', tool: 'quote-fence', consent: 'arctos-quote-v1', createdAt: Date.now(), status: 'new' };
const apply = { name: 'Sam Lee', business: 'Sam Fences', email: 'sam@example.com', phone: '', website: '', type: 'Trades', wants: 'More leads', revenue: '$5k-$20k', marketing: '', budget: '$100', source: '', consent: 'arctos-apply-v1', createdAt: Date.now(), status: 'new' };

test('quote-tool sign-up: minimal and with ad tags is accepted', async () => {
  assert.equal(await create(quote), 200);
  assert.equal(await create({ ...quote, email: '', website: '', utm_source: 'fb', utm_campaign: 'quote-fences', utm_content: 'ad1', source: 'start' }), 200);
  assert.equal(await create({ ...quote, email: 'sam@example.com', website: 'samfences.ca' }), 200);
});
test('quote-tool sign-up: bad shapes are denied', async () => {
  const { phone, ...noPhone } = quote; void phone;
  assert.equal(await create(noPhone), 403);
  assert.equal(await create({ ...quote, email: 'not-an-email' }), 403);
  assert.equal(await create({ ...quote, tool: 'other' }), 403);
  assert.equal(await create({ ...quote, status: 'sent' }), 403);
  assert.equal(await create({ ...quote, extra: 'x' }), 403);
  assert.equal(await create({ ...quote, revenue: '$5k' }), 403);
});
test('the original apply form still works and cannot borrow the quote consent', async () => {
  assert.equal(await create(apply), 200);
  assert.equal(await create({ ...apply, consent: 'arctos-quote-v1' }), 403);
});
