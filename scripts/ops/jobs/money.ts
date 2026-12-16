// The "Money" part of the morning ops email: what to bill, what is late,
// offers waiting, work we owe and renewals, from the client desk (crm_*).
// Reads a few dozen small documents once a day.

import type { Firestore } from 'firebase-admin/firestore';
import { CRM, money, moneyBoard, GST_LINE } from '../../../src/lib/crm';
import type { CrmClient, CrmInvoice, CrmObligation, CrmPayment, CrmPlan } from '../../../src/types/crm';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const day = (d?: string) => d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'no date';

export async function moneyBrief(db: Firestore, now: number): Promise<{ html: string; needsYou: number }> {
  const all = async <T,>(c: string) => (await db.collection(c).limit(1000).get()).docs.map(d => ({ ...d.data(), id: d.id }) as T);
  const [clients, plans, invoices, payments, obligations] = await Promise.all([
    all<CrmClient>(CRM.clients), all<CrmPlan>(CRM.plans), all<CrmInvoice>(CRM.invoices), all<CrmPayment>(CRM.payments), all<CrmObligation>(CRM.obligations),
  ]);
  if (!clients.length) return { html: '', needsYou: 0 };
  const b = moneyBoard({ clients, plans, invoices, payments, obligations }, now);
  const name = (id: string) => esc(clients.find(c => c.id === id)?.name ?? id);
  const late = b.obligations.filter(o => o.due && o.due <= b.today);
  const soonOwed = b.obligations.filter(o => o.due && o.due > b.today).slice(0, 5);
  const list = (title: string, items: string[]) => items.length ? `<h4 style="margin:12px 0 4px">${title}</h4><ul style="padding-left:18px;line-height:1.6;margin:0">${items.map(i => `<li>${i}</li>`).join('')}</ul>` : '';
  const html = `<h3 style="margin:18px 0 6px">Money</h3>
<p style="margin:0">Monthly recurring <strong>${money(b.mrr)}</strong> · collected this month <strong>${money(b.collectedMonth)}</strong> · last 12 months <strong>${money(b.collected12)}</strong>${b.gst === 'ok' ? '' : ` (GST small-supplier line is ${money(GST_LINE)}: ${b.gst === 'over' ? 'over it' : 'getting close'})`}</p>
${list('Bill this week', b.toBill.map(p => `${name(p.clientId)}: ${esc(p.label)} ${money(p.amount, p.currency)} on ${day(p.nextCharge)}`))}
${list('Overdue', b.overdue.map(i => `${name(i.clientId)}: ${esc(i.number)} ${money(i.total, i.currency)}, due ${day(i.due)}`))}
${list('We owe (due or late)', late.map(o => `${name(o.clientId)}: ${esc(o.what)} (${day(o.due)})`))}
${list('Coming up', soonOwed.map(o => `${name(o.clientId)}: ${esc(o.what)} (${day(o.due)})`))}
${list('Offers waiting', b.pending.slice(0, 5).map(p => `${name(p.clientId)}: ${esc(p.label)} ${money(p.amount, p.currency)}${p.start ? ` from ${day(p.start)}` : ''}`))}
${list('Renewals', b.renewals.map(r => `${esc(r.client.name)}: ${esc(r.name)} renews ${day(r.renews)} (${r.days} days, auto-renew ${r.autoRenew ? 'on' : 'off'})`))}
<p style="margin:8px 0 0"><a href="https://calgarywatch.ca/admin?section=clients" style="color:#1554D1">Open Clients &amp; billing</a></p>`;
  return { html, needsYou: b.toBill.length + b.overdue.length + late.length };
}
