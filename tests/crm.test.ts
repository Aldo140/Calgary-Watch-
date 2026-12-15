import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, advance, calgaryToday, checkImport, invoiceFromPlan, invoiceNumber, money, moneyBoard, monthlyRecurring, parseMoney } from '../src/lib/crm';
import type { CrmClient, CrmPlan } from '../src/types/crm';

const plan = (p: Partial<CrmPlan>): CrmPlan => ({ id: 'p', clientId: 'c', label: 'x', amount: 4900, currency: 'CAD', interval: 'month', method: 'etransfer', status: 'active', updatedAt: 0, ...p });
const client = (c: Partial<CrmClient>): CrmClient => ({ id: 'c', name: 'C', brand: 'cw', status: 'active', contacts: [], createdAt: 0, updatedAt: 0, ...c });

test('money and parsing round-trip in cents', () => {
  assert.equal(money(4900), '$49');
  assert.equal(money(150000), '$1,500');
  assert.equal(money(1234), '$12.34');
  assert.equal(money(4000, 'USD'), 'US$40');
  assert.equal(parseMoney('$1,500'), 150000);
  assert.equal(parseMoney('49.5'), 4950);
  assert.ok(Number.isNaN(parseMoney('forty')));
});

test('invoice numbers carry the brand', () => {
  assert.equal(invoiceNumber('cw', 1), 'CW-1001');
  assert.equal(invoiceNumber('arctos', 42), 'AR-1042');
});

test('billing dates advance safely across month ends and years', () => {
  assert.equal(advance('2027-01-31', 'month'), '2027-02-28');
  assert.equal(advance('2026-12-15', 'month'), '2027-01-15');
  assert.equal(advance('2027-07-19', 'year'), '2028-07-19');
  assert.equal(advance('2028-02-29', 'year'), '2029-02-28');
  assert.equal(advance('2027-01-01', 'once'), undefined);
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
});

test('Calgary today uses the Mountain day, not UTC', () => {
  // 04:30 UTC on Dec 15 is still Dec 14 in Calgary (UTC-6 since 2026).
  assert.equal(calgaryToday(Date.parse('2026-12-15T04:30:00Z')), '2026-12-14');
});

test('monthly recurring counts yearly plans as a twelfth and skips offers', () => {
  assert.equal(monthlyRecurring([plan({}), plan({ id: 'y', interval: 'year', amount: 15000 }), plan({ id: 'o', status: 'proposed' }), plan({ id: 'one', interval: 'once' })]), 4900 + 1250);
});

test('money board finds what to bill, overdue invoices, renewals and the GST line', () => {
  const now = Date.parse('2027-01-10T18:00:00Z');
  const b = moneyBoard({
    clients: [client({ assets: [{ name: 'tnkromes.ca', kind: 'domain', renews: '2027-02-15', autoRenew: false }, { name: 'far.ca', kind: 'domain', renews: '2027-12-01' }] })],
    plans: [
      plan({ id: 'due', nextCharge: '2027-01-12' }),
      plan({ id: 'later', nextCharge: '2027-02-12' }),
      plan({ id: 'billed', nextCharge: '2027-01-11' }),
      plan({ id: 'half', interval: 'once', amount: 75000 }),
      plan({ id: 'jan', interval: 'once', amount: 35000, nextCharge: '2027-01-15' }),
      plan({ id: 'offer', status: 'proposed', start: '2027-01-26' }),
      plan({ id: 'blank', amount: 0 }),
    ],
    invoices: [
      { id: 'i1', number: 'CW-1001', brand: 'cw', clientId: 'c', planId: 'billed', lines: [], subtotal: 4900, tax: 0, total: 4900, currency: 'CAD', status: 'sent', issued: '2027-01-04', due: '2027-01-11', updatedAt: 0 },
      { id: 'i2', number: 'CW-1002', brand: 'cw', clientId: 'c', lines: [], subtotal: 9900, tax: 0, total: 9900, currency: 'CAD', status: 'sent', issued: '2026-12-20', due: '2027-01-03', updatedAt: 0 },
    ],
    payments: [
      { id: 'a', clientId: 'c', amount: 2_600_000, currency: 'CAD', method: 'etransfer', receivedOn: '2026-06-01', createdAt: 0 },
      { id: 'b', clientId: 'c', amount: 9900, currency: 'CAD', method: 'etransfer', receivedOn: '2027-01-05', createdAt: 0 },
    ],
    obligations: [{ id: 'o', clientId: 'c', what: 'report', due: '2027-01-04', createdAt: 0 }, { id: 'd', clientId: 'c', what: 'done', doneOn: '2027-01-01', createdAt: 0 }],
  }, now);
  assert.deepEqual(b.toBill.map(p => p.id), ['due', 'jan']);
  assert.deepEqual(b.overdue.map(i => i.number), ['CW-1002']);
  assert.deepEqual(b.open.map(i => i.number), ['CW-1001']);
  assert.deepEqual(b.booked.map(p => p.id), ['half']);
  assert.deepEqual(b.pending.map(p => p.id), ['offer']);
  assert.deepEqual(b.missingAmount.map(p => p.id), ['blank']);
  assert.deepEqual(b.obligations.map(o => o.id), ['o']);
  assert.deepEqual(b.renewals.map(r => [r.name, r.days]), [['tnkromes.ca', 36]]);
  assert.equal(b.collectedMonth, 9900);
  assert.equal(b.gst, 'warn');
});

test('an invoice from a plan bills its next date, or a week out when already due', () => {
  const inv = invoiceFromPlan(plan({ id: 'p1', nextCharge: '2027-02-01', label: 'Featured Partner' }), 'cw', '2027-01-28');
  assert.equal(inv.due, '2027-02-01');
  assert.equal(inv.total, 4900);
  assert.equal(invoiceFromPlan(plan({ nextCharge: '2027-01-01' }), 'cw', '2027-01-28').due, '2027-02-04');
});

test('import check catches loose references', () => {
  assert.deepEqual(checkImport({ clients: [{ id: 'a', name: 'A' }], plans: [{ id: 'p', clientId: 'a' }] }), []);
  assert.equal(checkImport({ clients: [{ id: 'a', name: 'A' }], plans: [{ id: 'p', clientId: 'b' }] }).length, 1);
  assert.equal(checkImport('nope').length, 1);
});
