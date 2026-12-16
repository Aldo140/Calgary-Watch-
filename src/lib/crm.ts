/**
 * Client desk logic, shared by /admin (Clients & billing) and the ops
 * morning summary. Pure functions only: no Firestore here.
 */
import type { CrmBrand, CrmClient, CrmInterval, CrmInvoice, CrmMethod, CrmObligation, CrmPayment, CrmPlan, CrmProduct } from '../types/crm';

export const CRM = {
  clients: 'crm_clients',
  plans: 'crm_plans',
  invoices: 'crm_invoices',
  payments: 'crm_payments',
  documents: 'crm_documents',
  obligations: 'crm_obligations',
  touches: 'crm_touches',
  counters: 'crm_counters',
} as const;

/** The Dec 11 2026 price ladder, one source for invoices and (later) Stripe. Cents. */
export const CRM_PRODUCTS: CrmProduct[] = [
  { id: 'cw-feature-month', brand: 'cw', label: 'One-month feature', amount: 9900, interval: 'once' },
  { id: 'cw-featured-partner', brand: 'cw', label: 'Featured Partner', amount: 4900, interval: 'month' },
  { id: 'cw-featured-founding', brand: 'cw', label: 'Featured Partner (founding rate, locked)', amount: 2900, interval: 'month' },
  { id: 'cw-featured-3mo', brand: 'cw', label: 'Featured Partner, 3 months', amount: 12900, interval: 'once' },
  { id: 'cw-spotlight', brand: 'cw', label: 'Event Spotlight (add-on)', amount: 4900, interval: 'once' },
  { id: 'cw-editors-pick', brand: 'cw', label: "Editor's Pick (add-on)", amount: 4900, interval: 'once' },
  { id: 'ar-fix', brand: 'arctos', label: 'Website fix', amount: 14900, interval: 'once' },
  { id: 'ar-care', brand: 'arctos', label: 'Monthly care', amount: 4900, interval: 'month' },
  { id: 'ar-build', brand: 'arctos', label: 'Website build (from)', amount: 150000, interval: 'once' },
  { id: 'ar-hosting-year', brand: 'arctos', label: 'Hosting and domain, yearly', amount: 15000, interval: 'year' },
  { id: 'ar-change', brand: 'arctos', label: 'Site change, per request', amount: 4000, interval: 'per-change' },
];

export const METHOD_LABEL: Record<CrmMethod, string> = { etransfer: 'E-transfer', card: 'Card', bank: 'Bank debit', wise: 'Wise transfer', other: 'Other' };
export const INTERVAL_LABEL: Record<CrmInterval, string> = { month: 'per month', year: 'per year', once: 'once', 'per-change': 'per change' };
export const BRAND_LABEL: Record<CrmBrand, string> = { cw: 'CalgaryWatch', arctos: 'Arctos Launchpad' };
/** Who receives e-transfers (Aldo's choice, Dec 4 2026). */
export const ETRANSFER_TO = 'aldortiz14@icloud.com';
/** GST small-supplier line: $30,000 of taxable sales in four consecutive quarters. */
export const GST_LINE = 3_000_000;
export const GST_WARN = 2_500_000;

export function money(cents: number, currency: 'CAD' | 'USD' = 'CAD'): string {
  const v = (cents / 100).toLocaleString('en-CA', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });
  return `${currency === 'USD' ? 'US$' : '$'}${v}`;
}

/** "49.5" or "$1,500" -> cents. Returns NaN for anything else. */
export function parseMoney(text: string): number {
  const t = text.replace(/[$,\s]|US/gi, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100);
}

export function invoiceNumber(brand: CrmBrand, seq: number): string {
  return `${brand === 'cw' ? 'CW' : 'AR'}-${1000 + seq}`;
}

/** Today in Calgary as YYYY-MM-DD (the en-CA locale formats ISO-style). */
export function calgaryToday(now = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Edmonton', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Next billing date after `day` for a recurring interval; month-end safe (Jan 31 -> Feb 28). */
export function advance(day: string, interval: CrmInterval): string | undefined {
  if (interval !== 'month' && interval !== 'year') return undefined;
  const [y, m, d] = day.split('-').map(Number);
  const ty = interval === 'year' ? y + 1 : y + (m === 12 ? 1 : 0);
  const tm = interval === 'year' ? m : (m % 12) + 1;
  const last = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  return `${ty}-${String(tm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** Monthly recurring revenue from active plans (yearly plans count 1/12). Cents, CAD only. */
export function monthlyRecurring(plans: CrmPlan[]): number {
  return plans.filter(p => p.status === 'active' && p.currency === 'CAD').reduce((s, p) => s + (p.interval === 'month' ? p.amount : p.interval === 'year' ? Math.round(p.amount / 12) : 0), 0);
}

export function invoiceTotals(lines: { qty: number; amount: number }[], taxRate = 0) {
  const subtotal = lines.reduce((s, l) => s + Math.round(l.qty * l.amount), 0);
  const tax = Math.round(subtotal * taxRate);
  return { subtotal, tax, total: subtotal + tax };
}

export interface MoneyBoard {
  today: string;
  /** Plans whose bill date is within 7 days (or past) with no open invoice for it. */
  toBill: CrmPlan[];
  /** Dated plans to bill in the 8 to 45 days after this week. */
  upcoming: CrmPlan[];
  /** Sent invoices past their due date. */
  overdue: CrmInvoice[];
  /** Sent invoices not yet due. */
  open: CrmInvoice[];
  /** Booked work with an amount but no bill date yet (e.g. a build's second half). */
  booked: CrmPlan[];
  /** Proposed or trial plans with a start date: offers that need an answer. */
  pending: CrmPlan[];
  /** Plans with no amount filled in. */
  missingAmount: CrmPlan[];
  obligations: CrmObligation[];
  renewals: { client: CrmClient; name: string; renews: string; autoRenew?: boolean; days: number }[];
  mrr: number;
  collectedMonth: number;
  collected12: number;
  gst: 'ok' | 'warn' | 'over';
}

export function moneyBoard(input: { clients: CrmClient[]; plans: CrmPlan[]; invoices: CrmInvoice[]; payments: CrmPayment[]; obligations: CrmObligation[] }, now = Date.now()): MoneyBoard {
  const today = calgaryToday(now);
  const soon = addDays(today, 7);
  const openFor = new Set(input.invoices.filter(i => i.status === 'sent' || i.status === 'draft').map(i => i.planId).filter(Boolean));
  const dated = (p: CrmPlan) => p.interval !== 'per-change';
  const toBill = input.plans.filter(p => p.status === 'active' && dated(p) && p.amount > 0 && p.nextCharge && p.nextCharge <= soon && !openFor.has(p.id))
    .sort((a, b) => a.nextCharge!.localeCompare(b.nextCharge!));
  const later = addDays(today, 45);
  const upcoming = input.plans.filter(p => p.status === 'active' && dated(p) && p.amount > 0 && p.nextCharge && p.nextCharge > soon && p.nextCharge <= later && !openFor.has(p.id)).sort((a, b) => a.nextCharge!.localeCompare(b.nextCharge!));
  const sent = input.invoices.filter(i => i.status === 'sent');
  const overdue = sent.filter(i => i.due < today).sort((a, b) => a.due.localeCompare(b.due));
  const open = sent.filter(i => i.due >= today).sort((a, b) => a.due.localeCompare(b.due));
  const booked = input.plans.filter(p => p.status === 'active' && p.interval === 'once' && p.amount > 0 && !p.nextCharge && !openFor.has(p.id));
  const pending = input.plans.filter(p => (p.status === 'proposed' || p.status === 'trial')).sort((a, b) => (a.start ?? '9').localeCompare(b.start ?? '9'));
  const missingAmount = input.plans.filter(p => p.status === 'active' && !p.amount);
  const horizon = addDays(today, 45);
  const obligations = input.obligations.filter(o => !o.doneOn).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
  const renewals = input.clients.flatMap(c => (c.assets ?? []).filter(a => a.renews && a.renews <= horizon).map(a => ({ client: c, name: a.name, renews: a.renews!, autoRenew: a.autoRenew, days: daysBetween(today, a.renews!) })))
    .sort((a, b) => a.renews.localeCompare(b.renews));
  const cad = input.payments.filter(p => p.currency === 'CAD');
  const monthStart = today.slice(0, 8) + '01';
  const yearAgo = addDays(today, -365);
  const collectedMonth = cad.filter(p => p.receivedOn >= monthStart).reduce((s, p) => s + p.amount, 0);
  const collected12 = cad.filter(p => p.receivedOn > yearAgo).reduce((s, p) => s + p.amount, 0);
  return {
    today, toBill, upcoming, overdue, open, booked, pending, missingAmount, obligations, renewals,
    mrr: monthlyRecurring(input.plans), collectedMonth, collected12,
    gst: collected12 >= GST_LINE ? 'over' : collected12 >= GST_WARN ? 'warn' : 'ok',
  };
}

/** Invoice fields for billing a plan on its next charge date (or today). */
export function invoiceFromPlan(plan: CrmPlan, brand: CrmBrand, today: string, dueDays = 7) {
  const lines = [{ label: plan.label, qty: 1, amount: plan.amount }];
  const t = invoiceTotals(lines);
  const issued = today;
  const due = plan.nextCharge && plan.nextCharge > today ? plan.nextCharge : addDays(today, dueDays);
  return { brand, clientId: plan.clientId, planId: plan.id, lines, ...t, currency: plan.currency, status: 'draft' as const, issued, due };
}

/** Client brand -> invoice brand. A "both" client bills as the brand of the work (default Arctos). */
export function invoiceBrandFor(client: Pick<CrmClient, 'brand'>, productBrand?: CrmBrand): CrmBrand {
  if (client.brand === 'both') return productBrand ?? 'arctos';
  return client.brand;
}

/** Light shape check for the admin "Import" box. Returns problems, empty when fine. */
export function checkImport(data: unknown): string[] {
  const out: string[] = [];
  if (!data || typeof data !== 'object') return ['Expected a JSON object.'];
  const d = data as Record<string, unknown>;
  for (const k of ['clients', 'plans', 'payments', 'documents', 'obligations', 'touches']) {
    if (d[k] !== undefined && !Array.isArray(d[k])) out.push(`${k} must be a list.`);
  }
  const ids = new Set(((d.clients as { id?: string }[]) ?? []).map(c => c.id));
  for (const c of (d.clients as Record<string, unknown>[]) ?? []) if (typeof c.id !== 'string' || typeof c.name !== 'string') out.push('Every client needs an id and a name.');
  for (const k of ['plans', 'payments', 'documents', 'obligations', 'touches']) {
    for (const r of (d[k] as Record<string, unknown>[]) ?? []) {
      if (typeof r.id !== 'string') out.push(`Every ${k.slice(0, -1)} needs an id.`);
      if (typeof r.clientId !== 'string' || !ids.has(r.clientId)) out.push(`${k} ${String(r.id)} points at an unknown client ${String(r.clientId)}.`);
    }
  }
  return [...new Set(out)];
}
