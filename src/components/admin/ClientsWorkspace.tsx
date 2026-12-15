/**
 * Clients & billing: the client desk for CalgaryWatch and Arctos Launchpad.
 *
 * One record per client with plans, numbered invoices, payments, signed
 * documents (as links), work we owe and every touch. Phase 1 never charges
 * anyone: invoices go out by hand (print or save as PDF) and payments are
 * recorded here. Stripe arrives in phase 2. Data lives in admin-only crm_*
 * collections; nothing here is public.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { collection, doc, limit, onSnapshot, query, runTransaction, setDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import { ArrowLeft, CheckCircle2, FileText, Plus, Printer, Upload, X } from 'lucide-react';
import { db } from '@/src/firebase';
import { useAuth } from '@/src/components/FirebaseProvider';
import { firestoreActionError } from '@/src/lib/firestoreErrors';
import { useAdminView } from '../../hooks/useAdminView';
import { WorkspaceTabs } from './WorkspaceTabs';
import { AdminButton, Chip, EmptyState, Field, Panel, SearchField, SkeletonRows, StatGrid, StatTile, T, inputClass, inputStyle, mono, type Tone } from './ui';
import {
  BRAND_LABEL, CRM, CRM_PRODUCTS, ETRANSFER_TO, GST_LINE, INTERVAL_LABEL, METHOD_LABEL, addDays, advance, calgaryToday, checkImport,
  invoiceBrandFor, invoiceFromPlan, invoiceNumber, invoiceTotals, money, moneyBoard, parseMoney,
} from '@/src/lib/crm';
import type {
  CrmAsset, CrmBrand, CrmClient, CrmContact, CrmDocument, CrmInvoice, CrmLine, CrmObligation, CrmPayment, CrmPlan, CrmTouch,
} from '@/src/types/crm';

interface Data { clients: CrmClient[]; plans: CrmPlan[]; invoices: CrmInvoice[]; payments: CrmPayment[]; documents: CrmDocument[]; obligations: CrmObligation[]; touches: CrmTouch[] }
const EMPTY: Data = { clients: [], plans: [], invoices: [], payments: [], documents: [], obligations: [], touches: [] };
const KEYS = ['clients', 'plans', 'invoices', 'payments', 'documents', 'obligations', 'touches'] as const;

function useCrm() {
  const [data, setData] = useState<Data>(EMPTY);
  const [loaded, setLoaded] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!db) return;
    const offs = KEYS.map(k => onSnapshot(query(collection(db!, CRM[k]), limit(1000)),
      s => { setData(d => ({ ...d, [k]: s.docs.map(x => ({ ...x.data(), id: x.id })) })); setLoaded(n => n | (1 << KEYS.indexOf(k))); },
      e => setError(e.message.includes('permission') ? 'The client desk rules are not deployed yet. Run "Deploy Firebase Backend" with target rules.' : e.message)));
    return () => offs.forEach(f => f());
  }, []);
  return { data, ready: loaded === (1 << KEYS.length) - 1, error };
}

const id = (c: string) => doc(collection(db!, c)).id;
const clean = <O extends Record<string, unknown>>(o: O) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as O;

async function createInvoice(fs: Firestore, inv: Omit<CrmInvoice, 'id' | 'number' | 'updatedAt'>): Promise<string> {
  const ref = doc(collection(fs, CRM.invoices));
  await runTransaction(fs, async tx => {
    const counter = doc(fs, CRM.counters, inv.brand);
    const seq = ((await tx.get(counter)).data()?.next as number | undefined) ?? 1;
    tx.set(counter, { next: seq + 1 }, { merge: true });
    tx.set(ref, clean({ ...inv, number: invoiceNumber(inv.brand, seq), updatedAt: Date.now() }));
  });
  return ref.id;
}

/** Payment + invoice paid + plan moved to its next date, in one write. */
async function recordPayment(fs: Firestore, p: Omit<CrmPayment, 'id' | 'createdAt'>, invoice?: CrmInvoice, plan?: CrmPlan) {
  const b = writeBatch(fs);
  b.set(doc(collection(fs, CRM.payments)), clean({ ...p, createdAt: Date.now() }));
  if (invoice) b.update(doc(fs, CRM.invoices, invoice.id), { status: 'paid', paidOn: p.receivedOn, updatedAt: Date.now() });
  if (plan) {
    const next = advance(plan.nextCharge ?? p.receivedOn, plan.interval);
    b.update(doc(fs, CRM.plans, plan.id), next ? { nextCharge: next, updatedAt: Date.now() } : plan.interval === 'once' ? { status: 'ended', updatedAt: Date.now() } : { updatedAt: Date.now() });
  }
  await b.commit();
}

// ── Small building blocks ─────────────────────────────────────────────────────

type Spec = { k: string; label: string; type?: 'text' | 'money' | 'date' | 'select' | 'area'; options?: readonly (readonly [string, string])[]; req?: boolean; init?: string };
function QuickForm({ specs, submit, label, onDone }: { specs: Spec[]; submit: (v: Record<string, string>) => Promise<void>; label: string; onDone?: () => void }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(specs.map(s => [s.k, s.init ?? (s.options?.[0]?.[0] ?? '')])));
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const bad = specs.some(s => (s.req && !v[s.k]?.trim()) || (s.type === 'money' && v[s.k] && Number.isNaN(parseMoney(v[s.k]))));
  return (
    <form className="grid gap-2.5 sm:grid-cols-2 p-3 rounded-lg border" style={{ borderColor: T.line, background: T.surface }}
      onSubmit={async e => { e.preventDefault(); if (bad || busy) return; setBusy(true); setErr(''); try { await submit(v); onDone?.(); } catch (x) { setErr(firestoreActionError(x)); } finally { setBusy(false); } }}>
      {specs.map(s => (
        <div key={s.k} className={s.type === 'area' ? 'sm:col-span-2' : ''}>
          <Field label={s.label + (s.req ? '' : ' (optional)')}>
            {s.type === 'select'
              ? <select className={inputClass} style={inputStyle} value={v[s.k]} onChange={e => setV({ ...v, [s.k]: e.target.value })}>{s.options!.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}</select>
              : s.type === 'area'
                ? <textarea rows={3} className="w-full rounded-lg border p-2.5 text-sm" style={inputStyle} value={v[s.k]} onChange={e => setV({ ...v, [s.k]: e.target.value })} />
                : <input className={inputClass} style={inputStyle} type={s.type === 'date' ? 'date' : 'text'} inputMode={s.type === 'money' ? 'decimal' : undefined} placeholder={s.type === 'money' ? '49.00' : undefined} value={v[s.k]} onChange={e => setV({ ...v, [s.k]: e.target.value })} />}
          </Field>
        </div>
      ))}
      <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
        <AdminButton type="submit" tone="signal" disabled={bad || busy}>{label}</AdminButton>
        {onDone && <AdminButton variant="ghost" onClick={onDone}>Cancel</AdminButton>}
        {err && <span role="alert" className="text-xs" style={{ color: T.critical }}>{err}</span>}
      </div>
    </form>
  );
}

function Adder({ label, children }: { label: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return open ? <div className="mt-2">{children(() => setOpen(false))}</div> : <AdminButton size="sm" variant="outline" tone="signal" onClick={() => setOpen(true)}><Plus size={13} /> {label}</AdminButton>;
}

const Row = ({ children, tone }: { children: React.ReactNode; tone?: Tone }) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 border-b last:border-b-0 text-sm" style={{ borderColor: T.line, color: T.ink, boxShadow: tone ? `inset 3px 0 0 ${tone === 'critical' ? T.critical : tone === 'attention' ? T.attention : T.signal}` : undefined, paddingLeft: tone ? 10 : 0 }}>{children}</div>
);
const Muted = ({ children }: { children: React.ReactNode }) => <span className="text-xs" style={{ color: T.muted }}>{children}</span>;
const Num = ({ children }: { children: React.ReactNode }) => <strong style={{ fontFamily: mono, fontWeight: 600 }}>{children}</strong>;
const brandChip = (b: CrmClient['brand']) => <Chip tone={b === 'cw' ? 'attention' : 'signal'}>{b === 'both' ? 'CW + Arctos' : b === 'cw' ? 'CalgaryWatch' : 'Arctos'}</Chip>;
const STATUS_TONE: Record<string, Tone> = { active: 'ok', lead: 'signal', paused: 'attention', ended: 'neutral', proposed: 'signal', trial: 'attention', sent: 'signal', paid: 'ok', draft: 'neutral', void: 'neutral' };
const fmtDay = (d?: string) => d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: d.slice(0, 4) === calgaryToday().slice(0, 4) ? undefined : 'numeric', timeZone: 'UTC' }) : 'no date';

const METHODS = Object.entries(METHOD_LABEL) as [string, string][];
const INTERVALS = (['month', 'year', 'once', 'per-change'] as const).map(i => [i, INTERVAL_LABEL[i]] as const);

// ── Invoice sheet (printable) ─────────────────────────────────────────────────

function InvoiceSheet({ inv, client, onClose }: { inv: CrmInvoice; client?: CrmClient; onClose: () => void }) {
  const cw = inv.brand === 'cw';
  const contact = client?.contacts?.[0];
  const head = cw ? { bg: '#FFD23F', ink: '#14171F', sub: '#3d3a2a' } : { bg: '#02131b', ink: '#f8f4ec', sub: '#b9c6c2' };
  const from = cw ? 'aldo@calgarywatch.ca · calgarywatch.ca' : 'aldo@arctoslaunchpad.com · arctoslaunchpad.com';
  return createPortal(
    <div id="crm-print" className="fixed inset-0 z-[80] overflow-auto p-3 sm:p-8" style={{ background: 'rgba(10,12,16,.6)' }} role="dialog" aria-modal="true" aria-label={`Invoice ${inv.number}`}>
      <style>{`@media print{body>*:not(#crm-print){display:none!important}#crm-print{position:static!important;background:#fff!important;padding:0!important}#crm-print .noprint{display:none!important}#crm-print .sheet{box-shadow:none!important;margin:0!important}}`}</style>
      <div className="noprint mx-auto mb-3 flex max-w-[760px] flex-wrap justify-end gap-2">
        <AdminButton tone="signal" onClick={() => window.print()}><Printer size={15} /> Print or save as PDF</AdminButton>
        <AdminButton variant="outline" onClick={onClose}><X size={15} /> Close</AdminButton>
      </div>
      <article className="sheet mx-auto max-w-[760px] overflow-hidden rounded-xl bg-white shadow-2xl" style={{ color: '#14171F', fontFamily: 'Inter, system-ui, sans-serif' }}>
        <header className="flex flex-wrap items-end justify-between gap-4 px-8 py-7" style={{ background: head.bg, color: head.ink }}>
          <div>
            <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', fontFamily: cw ? 'Inter, system-ui, sans-serif' : "Newsreader, Georgia, serif" }}>{BRAND_LABEL[inv.brand]}</div>
            <div style={{ color: head.sub, fontSize: 13 }}>{cw ? 'Calgary, Alberta' : 'Web design and growth, Calgary'}</div>
          </div>
          <div className="text-right">
            <div style={{ fontSize: 13, color: head.sub }}>Invoice</div>
            <div style={{ fontSize: 24, fontWeight: 800, fontFamily: mono }}>{inv.number}</div>
          </div>
        </header>
        <div className="grid gap-6 px-8 py-6 sm:grid-cols-3" style={{ fontSize: 14 }}>
          <div className="sm:col-span-1"><div style={{ color: '#6b7280', fontSize: 12 }}>Billed to</div><div style={{ fontWeight: 700 }}>{client?.name ?? 'Client'}</div>{contact && <div>{contact.name}{contact.email ? <><br />{contact.email}</> : null}</div>}</div>
          <div><div style={{ color: '#6b7280', fontSize: 12 }}>Issued</div><div style={{ fontWeight: 600 }}>{fmtDay(inv.issued)}</div></div>
          <div><div style={{ color: '#6b7280', fontSize: 12 }}>{inv.status === 'paid' ? 'Paid' : 'Due'}</div><div style={{ fontWeight: 600 }}>{fmtDay(inv.status === 'paid' ? inv.paidOn : inv.due)}</div></div>
        </div>
        <div className="px-8">
          <table className="w-full" style={{ fontSize: 14, borderCollapse: 'collapse' }}>
            <thead><tr style={{ borderBottom: '2px solid #14171F' }}><th className="py-2 text-left">Description</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Amount</th></tr></thead>
            <tbody>{inv.lines.map((l, i) => <tr key={i} style={{ borderBottom: '1px solid #e5e7eb' }}><td className="py-2.5 pr-3">{l.label}</td><td className="py-2.5 text-right">{l.qty}</td><td className="py-2.5 text-right" style={{ fontFamily: mono }}>{money(Math.round(l.qty * l.amount), inv.currency)}</td></tr>)}</tbody>
          </table>
          <div className="ml-auto mt-3 w-full max-w-[260px] space-y-1" style={{ fontSize: 14 }}>
            {inv.tax > 0 && <><div className="flex justify-between"><span>Subtotal</span><span style={{ fontFamily: mono }}>{money(inv.subtotal, inv.currency)}</span></div><div className="flex justify-between"><span>GST</span><span style={{ fontFamily: mono }}>{money(inv.tax, inv.currency)}</span></div></>}
            <div className="flex justify-between border-t pt-2" style={{ fontSize: 18, fontWeight: 800, borderColor: '#14171F' }}><span>Total {inv.currency}</span><span style={{ fontFamily: mono }}>{money(inv.total, inv.currency)}</span></div>
          </div>
        </div>
        <div className="m-8 rounded-lg p-5" style={{ background: cw ? '#FFF6D1' : '#f1ebdf', fontSize: 14 }}>
          {inv.status === 'paid'
            ? <p style={{ margin: 0, fontWeight: 600 }}>Paid in full on {fmtDay(inv.paidOn)}. Thank you.</p>
            : <><div style={{ fontWeight: 700, marginBottom: 4 }}>How to pay</div>
              <p style={{ margin: 0 }}>Interac e-Transfer to <strong>{ETRANSFER_TO}</strong> with <strong style={{ fontFamily: mono }}>{inv.number}</strong> in the message. Prefer another way? Reply to this email and we will sort it out.</p></>}
          {inv.notes && <p style={{ margin: '10px 0 0' }}>{inv.notes}</p>}
        </div>
        <footer className="px-8 pb-7" style={{ fontSize: 12, color: '#6b7280' }}>{from}</footer>
      </article>
    </div>, document.body);
}

// ── Money board ───────────────────────────────────────────────────────────────

function MoneyView({ data, openClient, openInvoice }: { data: Data; openClient: (id: string) => void; openInvoice: (inv: CrmInvoice) => void }) {
  const b = useMemo(() => moneyBoard(data), [data]);
  const name = (cid: string) => data.clients.find(c => c.id === cid)?.name ?? cid;
  const [busy, setBusy] = useState(''), [err, setErr] = useState('');
  async function bill(p: CrmPlan) {
    const c = data.clients.find(x => x.id === p.clientId); if (!c || !db) return;
    setBusy(p.id); setErr('');
    try { await createInvoice(db, invoiceFromPlan(p, invoiceBrandFor(c, CRM_PRODUCTS.find(x => x.id === p.productId)?.brand), calgaryToday())); }
    catch (e) { setErr(firestoreActionError(e)); } finally { setBusy(''); }
  }
  const ClientLink = ({ cid }: { cid: string }) => <button type="button" className="font-semibold underline-offset-2 hover:underline" onClick={() => openClient(cid)}>{name(cid)}</button>;
  const section = (title: string, n: number, body: React.ReactNode, sub?: string) => n ? <Panel title={`${title} (${n})`} subtitle={sub}>{body}</Panel> : null;
  return (
    <div className="space-y-4">
      <StatGrid>
        <StatTile label="Monthly recurring" value={money(b.mrr)} hint="Active monthly plans, yearly as a twelfth" />
        <StatTile label="Collected this month" value={money(b.collectedMonth)} />
        <StatTile label="Last 12 months" value={money(b.collected12)} tone={b.gst === 'ok' ? 'neutral' : b.gst === 'warn' ? 'attention' : 'critical'} hint={b.gst === 'ok' ? `GST line is ${money(GST_LINE)}` : b.gst === 'warn' ? 'Near the $30,000 GST line: talk to an accountant' : 'Over the GST small-supplier line'} />
        <StatTile label="Overdue invoices" value={b.overdue.length} tone={b.overdue.length ? 'critical' : 'ok'} hint={b.overdue.length ? money(b.overdue.reduce((s, i) => s + i.total, 0)) + ' waiting' : 'Nothing late'} />
      </StatGrid>
      {err && <p role="alert" className="text-sm" style={{ color: T.critical }}>{err}</p>}
      {!b.toBill.length && !b.upcoming.length && !b.overdue.length && !b.open.length && !b.booked.length && !b.pending.length && !b.obligations.length && !b.renewals.length && <Panel><EmptyState title="Nothing to bill or chase" body="Clients with plans and dates show up here: what to bill this week, late invoices, offers waiting for an answer and work we owe." /></Panel>}
      {section('Bill this week', b.toBill.length, b.toBill.map(p => <Row key={p.id} tone={p.nextCharge! < b.today ? 'attention' : undefined}><ClientLink cid={p.clientId} /><span>{p.label}</span><Num>{money(p.amount, p.currency)}</Num><Muted>{METHOD_LABEL[p.method]} · {fmtDay(p.nextCharge)}</Muted><span className="ml-auto"><AdminButton size="sm" tone="signal" disabled={busy === p.id} onClick={() => bill(p)}><FileText size={13} /> Create invoice</AdminButton></span></Row>), 'Creates a numbered draft. Nothing is sent or charged until you send it.')}
      {section('Coming up to bill', b.upcoming.length, b.upcoming.map(p => <Row key={p.id}><ClientLink cid={p.clientId} /><span>{p.label}</span><Num>{money(p.amount, p.currency)}</Num><Muted>{METHOD_LABEL[p.method]} · {fmtDay(p.nextCharge)}</Muted></Row>), 'Next 45 days.')}
      {section('Overdue', b.overdue.length, b.overdue.map(i => <Row key={i.id} tone="critical"><ClientLink cid={i.clientId} /><button type="button" className="underline" style={{ fontFamily: mono }} onClick={() => openInvoice(i)}>{i.number}</button><Num>{money(i.total, i.currency)}</Num><Muted>due {fmtDay(i.due)}</Muted></Row>))}
      {section('Sent, not yet due', b.open.length, b.open.map(i => <Row key={i.id}><ClientLink cid={i.clientId} /><button type="button" className="underline" style={{ fontFamily: mono }} onClick={() => openInvoice(i)}>{i.number}</button><Num>{money(i.total, i.currency)}</Num><Muted>due {fmtDay(i.due)}</Muted></Row>))}
      {section('Booked, no bill date yet', b.booked.length, b.booked.map(p => <Row key={p.id}><ClientLink cid={p.clientId} /><span>{p.label}</span><Num>{money(p.amount, p.currency)}</Num>{p.notes && <Muted>{p.notes}</Muted>}</Row>), 'Set a date on the client page when it is time to bill.')}
      {section('Offers and trials waiting', b.pending.length, b.pending.map(p => <Row key={p.id}><ClientLink cid={p.clientId} /><Chip tone={STATUS_TONE[p.status]}>{p.status}</Chip><span>{p.label}</span><Num>{money(p.amount, p.currency)}</Num><Muted>{INTERVAL_LABEL[p.interval]}{p.start ? ` · from ${fmtDay(p.start)}` : ''}</Muted></Row>))}
      {section('We owe', b.obligations.length, b.obligations.map(o => <Row key={o.id} tone={o.due && o.due < b.today ? 'critical' : o.due && o.due <= addDays(b.today, 3) ? 'attention' : undefined}><ClientLink cid={o.clientId} /><span>{o.what}</span><Muted>{o.due ? fmtDay(o.due) : 'no date'}{o.owner ? ` · ${o.owner}` : ''}</Muted><span className="ml-auto"><AdminButton size="sm" variant="outline" tone="ok" onClick={() => db && updateDoc(doc(db, CRM.obligations, o.id), { doneOn: calgaryToday() })}><CheckCircle2 size={13} /> Done</AdminButton></span></Row>))}
      {section('Renewals in the next 45 days', b.renewals.length, b.renewals.map(r => <Row key={r.client.id + r.name} tone={r.days < 14 ? 'attention' : undefined}><ClientLink cid={r.client.id} /><span style={{ fontFamily: mono }}>{r.name}</span><Muted>{fmtDay(r.renews)} · {r.days} days · auto-renew {r.autoRenew ? 'on' : 'off'}</Muted></Row>), 'Bill the client first; renew only after they pay.')}
      {section('Plans missing an amount', b.missingAmount.length, b.missingAmount.map(p => <Row key={p.id} tone="attention"><ClientLink cid={p.clientId} /><span>{p.label}</span><Muted>Add the amount on the client page.</Muted></Row>))}
    </div>
  );
}

// ── Client list + detail ──────────────────────────────────────────────────────

function ClientList({ data, open }: { data: Data; open: (id: string) => void }) {
  const [q, setQ] = useState('');
  const today = calgaryToday();
  const shown = data.clients.filter(c => !q || `${c.name} ${(c.contacts ?? []).map(x => x.name + ' ' + (x.email ?? '')).join(' ')} ${c.tags?.join(' ') ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => ['active', 'lead', 'paused', 'ended'].indexOf(a.status) - ['active', 'lead', 'paused', 'ended'].indexOf(b.status) || a.name.localeCompare(b.name));
  return (
    <Panel title={`Clients (${data.clients.length})`} subtitle="Every paying or committed client across CalgaryWatch and Arctos." action={<NewClient onCreated={open} />}>
      <div className="mb-2"><SearchField value={q} onChange={setQ} placeholder="Search name, contact, tag" /></div>
      {!shown.length ? <EmptyState title={data.clients.length ? 'No match' : 'No clients yet'} body={data.clients.length ? undefined : 'Add one, or load the starting list under Import.'} /> : shown.map(c => {
        const plans = data.plans.filter(p => p.clientId === c.id && (p.status === 'active' || p.status === 'trial' || p.status === 'proposed'));
        const next = plans.map(p => p.nextCharge).filter(Boolean).sort()[0];
        const late = data.invoices.some(i => i.clientId === c.id && i.status === 'sent' && i.due < today);
        return (
          <button key={c.id} type="button" onClick={() => open(c.id)} className="w-full text-left"><Row tone={late ? 'critical' : undefined}>
            <strong>{c.name}</strong>{brandChip(c.brand)}<Chip tone={STATUS_TONE[c.status]}>{c.status}</Chip>
            <Muted>{plans.map(p => `${p.label} ${p.amount ? money(p.amount, p.currency) : '(amount?)'} ${INTERVAL_LABEL[p.interval]}`).join(' · ') || 'No plan'}</Muted>
            {next && <span className="ml-auto text-xs" style={{ color: T.muted }}>next {fmtDay(next)}</span>}
          </Row></button>
        );
      })}
    </Panel>
  );
}

function NewClient({ onCreated }: { onCreated: (id: string) => void }) {
  return <Adder label="New client">{close => <QuickForm label="Create client" onDone={close} specs={[
    { k: 'name', label: 'Business name', req: true },
    { k: 'brand', label: 'Brand', type: 'select', options: [['cw', 'CalgaryWatch'], ['arctos', 'Arctos Launchpad'], ['both', 'Both']] },
    { k: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['lead', 'Lead'], ['paused', 'Paused'], ['ended', 'Ended']] },
    { k: 'contact', label: 'Main contact name' }, { k: 'email', label: 'Contact email' },
  ]} submit={async v => {
    const cid = id(CRM.clients);
    await setDoc(doc(db!, CRM.clients, cid), clean({ name: v.name.trim(), brand: v.brand, status: v.status, contacts: v.contact || v.email ? [clean({ name: v.contact || v.name, email: v.email })] : [], createdAt: Date.now(), updatedAt: Date.now() }));
    onCreated(cid);
  }} />}</Adder>;
}

function ClientDetail({ data, client, back, openInvoice }: { data: Data; client: CrmClient; back: () => void; openInvoice: (inv: CrmInvoice) => void }) {
  const { user } = useAuth();
  const by = user?.email ?? 'admin';
  const mine = <K extends keyof Data>(k: K) => (data[k] as { clientId?: string }[]).filter(r => r.clientId === client.id) as Data[K];
  const plans = mine('plans'), invoices = mine('invoices').sort((a, b) => b.issued.localeCompare(a.issued)), payments = mine('payments').sort((a, b) => b.receivedOn.localeCompare(a.receivedOn));
  const docs = mine('documents'), owed = mine('obligations').sort((a, b) => (a.doneOn ? 1 : 0) - (b.doneOn ? 1 : 0) || (a.due ?? '9').localeCompare(b.due ?? '9')), touches = mine('touches').sort((a, b) => b.on.localeCompare(a.on));
  const paid = payments.reduce((s, p) => s + (p.currency === 'CAD' ? p.amount : 0), 0);
  const save = (patch: Partial<CrmClient>) => updateDoc(doc(db!, CRM.clients, client.id), { ...patch, updatedAt: Date.now() });
  const today = calgaryToday();
  const [editing, setEditing] = useState(false);
  const [payFor, setPayFor] = useState<CrmInvoice | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <AdminButton variant="ghost" onClick={back}><ArrowLeft size={15} /> All clients</AdminButton>
      </div>
      <Panel title={client.name} subtitle={[client.website, client.listingId && `Listing ${client.listingId}`, client.ownerThread && `Emails owned by "${client.ownerThread}"`].filter(Boolean).join(' · ') || undefined}
        action={<div className="flex gap-1.5">{brandChip(client.brand)}<Chip tone={STATUS_TONE[client.status]}>{client.status}</Chip></div>}>
        <div className="grid gap-3 sm:grid-cols-3 text-sm">
          <div><Muted>Paid to date</Muted><div><Num>{money(paid)}</Num></div></div>
          <div><Muted>Open invoices</Muted><div><Num>{money(invoices.filter(i => i.status === 'sent').reduce((s, i) => s + i.total, 0))}</Num></div></div>
          <div><Muted>Last touch</Muted><div>{touches[0] ? `${fmtDay(touches[0].on)} · ${touches[0].channel}` : 'none logged'}</div></div>
        </div>
        {client.notes && <p className="mt-3 text-sm whitespace-pre-line" style={{ color: T.ink }}>{client.notes}</p>}
        <div className="mt-3">
          {editing ? <QuickForm label="Save" onDone={() => setEditing(false)} specs={[
            { k: 'name', label: 'Name', req: true, init: client.name },
            { k: 'brand', label: 'Brand', type: 'select', options: [['cw', 'CalgaryWatch'], ['arctos', 'Arctos Launchpad'], ['both', 'Both']], init: client.brand },
            { k: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['lead', 'Lead'], ['paused', 'Paused'], ['ended', 'Ended']], init: client.status },
            { k: 'website', label: 'Website', init: client.website }, { k: 'listingId', label: 'CW listing id', init: client.listingId },
            { k: 'ownerThread', label: 'Thread that emails them', init: client.ownerThread },
            { k: 'notes', label: 'Notes', type: 'area', init: client.notes },
          ]} submit={v => save({ name: v.name.trim(), brand: v.brand as CrmClient['brand'], status: v.status as CrmClient['status'], website: v.website, listingId: v.listingId, ownerThread: v.ownerThread, notes: v.notes })} />
            : <AdminButton size="sm" variant="outline" onClick={() => setEditing(true)}>Edit details</AdminButton>}
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Plans" subtitle="What they buy. Recurring plans feed Bill this week.">
          {plans.map(p => <PlanRow key={p.id} plan={p} />)}
          <div className="mt-2"><Adder label="Add plan">{close => <QuickForm label="Add plan" onDone={close} specs={[
            { k: 'product', label: 'From the price ladder', type: 'select', options: [['', 'Custom'], ...CRM_PRODUCTS.map(p => [p.id, `${p.brand === 'cw' ? 'CW' : 'Arctos'}: ${p.label} ${money(p.amount)} ${INTERVAL_LABEL[p.interval]}`] as const)] },
            { k: 'label', label: 'Label (blank = product name)' }, { k: 'amount', label: 'Amount (blank = ladder price)', type: 'money' },
            { k: 'interval', label: 'Billing', type: 'select', options: INTERVALS },
            { k: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['proposed', 'Offered'], ['trial', 'Trial'], ['paused', 'Paused']] },
            { k: 'method', label: 'Pays by', type: 'select', options: METHODS },
            { k: 'nextCharge', label: 'Next bill date', type: 'date' }, { k: 'start', label: 'Starts', type: 'date' },
            { k: 'currency', label: 'Currency', type: 'select', options: [['CAD', 'CAD'], ['USD', 'USD']] },
          ]} submit={async v => {
            const prod = CRM_PRODUCTS.find(p => p.id === v.product);
            const amount = v.amount ? parseMoney(v.amount) : prod?.amount ?? 0;
            const interval = (v.product && prod && !v.amount ? prod.interval : v.interval) as CrmPlan['interval'];
            await setDoc(doc(db!, CRM.plans, id(CRM.plans)), clean({ clientId: client.id, productId: prod?.id, label: v.label || prod?.label || 'Custom work', amount, currency: v.currency, interval, method: v.method, status: v.status, nextCharge: v.nextCharge, start: v.start, updatedAt: Date.now() }));
          }} />}</Adder></div>
        </Panel>

        <Panel title="Invoices and payments" subtitle={`E-transfers go to ${ETRANSFER_TO} with the invoice number in the message.`}>
          {invoices.map(i => <Row key={i.id} tone={i.status === 'sent' && i.due < today ? 'critical' : undefined}>
            <button type="button" className="underline" style={{ fontFamily: mono }} onClick={() => openInvoice(i)}>{i.number}</button>
            <Chip tone={STATUS_TONE[i.status]}>{i.status}</Chip><Num>{money(i.total, i.currency)}</Num><Muted>due {fmtDay(i.due)}</Muted>
            <span className="ml-auto flex gap-1.5">
              {i.status === 'draft' && <AdminButton size="sm" variant="outline" tone="signal" onClick={() => updateDoc(doc(db!, CRM.invoices, i.id), { status: 'sent', updatedAt: Date.now() })}>Mark sent</AdminButton>}
              {(i.status === 'sent' || i.status === 'draft') && <AdminButton size="sm" tone="ok" onClick={() => setPayFor(i)}>Record payment</AdminButton>}
              {i.status !== 'paid' && i.status !== 'void' && <AdminButton size="sm" variant="ghost" onClick={() => updateDoc(doc(db!, CRM.invoices, i.id), { status: 'void', updatedAt: Date.now() })}>Void</AdminButton>}
            </span>
          </Row>)}
          {payFor && <QuickForm key={payFor.id} label={`Record ${payFor.number} paid`} onDone={() => setPayFor(null)} specs={[
            { k: 'amount', label: 'Amount received', type: 'money', req: true, init: String(payFor.total / 100) },
            { k: 'method', label: 'Method', type: 'select', options: METHODS }, { k: 'on', label: 'Received on', type: 'date', req: true, init: today },
            { k: 'proof', label: 'Proof (Interac or Stripe reference)' },
          ]} submit={v => recordPayment(db!, { clientId: client.id, invoiceId: payFor.id, amount: parseMoney(v.amount), currency: payFor.currency, method: v.method as CrmPayment['method'], receivedOn: v.on, proof: v.proof }, payFor, plans.find(p => p.id === payFor.planId))} />}
          <div className="mt-2 flex flex-wrap gap-2">
            <Adder label="New invoice">{close => <QuickForm label="Create draft invoice" onDone={close} specs={[
              { k: 'brand', label: 'Invoice as', type: 'select', options: client.brand === 'cw' ? [['cw', 'CalgaryWatch']] : client.brand === 'arctos' ? [['arctos', 'Arctos Launchpad']] : [['arctos', 'Arctos Launchpad'], ['cw', 'CalgaryWatch']] },
              { k: 'label', label: 'Description', req: true }, { k: 'amount', label: 'Amount', type: 'money', req: true },
              { k: 'qty', label: 'Quantity', init: '1' }, { k: 'due', label: 'Due', type: 'date', init: addDays(today, 7), req: true },
              { k: 'plan', label: 'For plan', type: 'select', options: [['', 'None'], ...plans.map(p => [p.id, p.label] as const)] },
              { k: 'notes', label: 'Note on the invoice', type: 'area' },
            ]} submit={async v => {
              const lines: CrmLine[] = [{ label: v.label.trim(), qty: Math.max(1, Number(v.qty) || 1), amount: parseMoney(v.amount) }];
              await createInvoice(db!, clean({ brand: v.brand as CrmBrand, clientId: client.id, planId: v.plan, lines, ...invoiceTotals(lines), currency: plans.find(p => p.id === v.plan)?.currency ?? 'CAD', status: 'draft' as const, issued: today, due: v.due, notes: v.notes }));
            }} />}</Adder>
            <Adder label="Payment without invoice">{close => <QuickForm label="Record payment" onDone={close} specs={[
              { k: 'amount', label: 'Amount', type: 'money', req: true }, { k: 'method', label: 'Method', type: 'select', options: METHODS },
              { k: 'on', label: 'Received on', type: 'date', req: true, init: today }, { k: 'note', label: 'What for' }, { k: 'proof', label: 'Proof' },
            ]} submit={v => recordPayment(db!, { clientId: client.id, amount: parseMoney(v.amount), currency: 'CAD', method: v.method as CrmPayment['method'], receivedOn: v.on, note: v.note, proof: v.proof })} />}</Adder>
          </div>
          {payments.length > 0 && <div className="mt-3"><Muted>Payments</Muted>{payments.map(p => <Row key={p.id}><Num>{money(p.amount, p.currency)}</Num><span>{fmtDay(p.receivedOn)}</span><Muted>{METHOD_LABEL[p.method]}{p.note ? ` · ${p.note}` : ''}{p.invoiceId ? ` · ${invoices.find(i => i.id === p.invoiceId)?.number ?? ''}` : ''}</Muted></Row>)}</div>}
        </Panel>

        <Panel title="We owe" subtitle="Promised work with dates. Shows on the money board and the morning email.">
          {owed.map(o => <Row key={o.id} tone={!o.doneOn && o.due && o.due < today ? 'critical' : undefined}>
            <span style={{ textDecoration: o.doneOn ? 'line-through' : undefined, color: o.doneOn ? T.muted : undefined }}>{o.what}</span><Muted>{o.due ? fmtDay(o.due) : 'no date'}{o.owner ? ` · ${o.owner}` : ''}</Muted>
            {!o.doneOn && <span className="ml-auto"><AdminButton size="sm" variant="outline" tone="ok" onClick={() => updateDoc(doc(db!, CRM.obligations, o.id), { doneOn: today })}><CheckCircle2 size={13} /> Done</AdminButton></span>}
          </Row>)}
          <div className="mt-2"><Adder label="Add">{close => <QuickForm label="Add" onDone={close} specs={[{ k: 'what', label: 'What we owe', req: true }, { k: 'due', label: 'Due', type: 'date' }, { k: 'owner', label: 'Who does it' }]}
            submit={v => setDoc(doc(db!, CRM.obligations, id(CRM.obligations)), clean({ clientId: client.id, what: v.what.trim(), due: v.due, owner: v.owner, createdAt: Date.now() }))} />}</Adder></div>
        </Panel>

        <Panel title="Documents" subtitle="Links to signed agreements, proposals and receipts (DocuSign, Drive, OneDrive).">
          {docs.map(d => <Row key={d.id}><Chip>{d.kind}</Chip>{d.url ? <a href={d.url} target="_blank" rel="noreferrer" className="font-semibold underline">{d.title}</a> : <strong>{d.title}</strong>}<Muted>{[d.signedBy && `signed by ${d.signedBy}`, d.signedOn && fmtDay(d.signedOn), d.source, d.note].filter(Boolean).join(' · ')}</Muted></Row>)}
          <div className="mt-2"><Adder label="Add document">{close => <QuickForm label="Add" onDone={close} specs={[
            { k: 'title', label: 'Title', req: true }, { k: 'kind', label: 'Kind', type: 'select', options: [['agreement', 'Agreement'], ['proposal', 'Proposal'], ['invoice', 'Invoice'], ['receipt', 'Receipt'], ['report', 'Report'], ['other', 'Other']] },
            { k: 'url', label: 'Link' }, { k: 'signedBy', label: 'Signed by' }, { k: 'signedOn', label: 'Signed on', type: 'date' },
            { k: 'source', label: 'Source', type: 'select', options: [['docusign', 'DocuSign'], ['email', 'Email'], ['link', 'Link'], ['click-to-accept', 'Click to accept'], ['upload', 'Upload']] },
          ]} submit={v => setDoc(doc(db!, CRM.documents, id(CRM.documents)), clean({ clientId: client.id, title: v.title.trim(), kind: v.kind, url: /^https:\/\//.test(v.url) ? v.url : undefined, signedBy: v.signedBy, signedOn: v.signedOn, source: v.source, createdAt: Date.now() }))} />}</Adder></div>
        </Panel>

        <Panel title="Contacts and assets">
          {(client.contacts ?? []).map((c, i) => <Row key={i}><strong>{c.name}</strong><Muted>{[c.role, c.email, c.phone, c.notes].filter(Boolean).join(' · ')}</Muted></Row>)}
          {(client.assets ?? []).map((a, i) => <Row key={'a' + i} tone={a.renews && a.renews <= addDays(today, 45) ? 'attention' : undefined}><span style={{ fontFamily: mono }}>{a.name}</span><Muted>{[a.kind, a.provider, a.renews && `renews ${fmtDay(a.renews)}`, a.autoRenew === undefined ? '' : `auto-renew ${a.autoRenew ? 'on' : 'off'}`, a.paidBy && `paid by ${a.paidBy}`].filter(Boolean).join(' · ')}</Muted></Row>)}
          <div className="mt-2 flex flex-wrap gap-2">
            <Adder label="Contact">{close => <QuickForm label="Add contact" onDone={close} specs={[{ k: 'name', label: 'Name', req: true }, { k: 'role', label: 'Role' }, { k: 'email', label: 'Email' }, { k: 'phone', label: 'Phone' }, { k: 'notes', label: 'Notes (language, best times)' }]}
              submit={v => save({ contacts: [...(client.contacts ?? []), clean({ name: v.name, role: v.role, email: v.email, phone: v.phone, notes: v.notes }) as CrmContact] })} />}</Adder>
            <Adder label="Domain or hosting">{close => <QuickForm label="Add" onDone={close} specs={[{ k: 'name', label: 'Name (e.g. rioalto.ca)', req: true }, { k: 'kind', label: 'Kind', type: 'select', options: [['domain', 'Domain'], ['hosting', 'Hosting'], ['other', 'Other']] }, { k: 'provider', label: 'Provider' }, { k: 'renews', label: 'Renews', type: 'date' }, { k: 'auto', label: 'Auto-renew', type: 'select', options: [['off', 'Off'], ['on', 'On']] }, { k: 'paidBy', label: 'Provider bill paid by', type: 'select', options: [['us', 'Us'], ['client', 'Client']] }]}
              submit={v => save({ assets: [...(client.assets ?? []), clean({ name: v.name, kind: v.kind, provider: v.provider, renews: v.renews, autoRenew: v.auto === 'on', paidBy: v.paidBy }) as CrmAsset] })} />}</Adder>
          </div>
          <p className="mt-2 text-xs" style={{ color: T.muted }}>Logins and passwords never go here; they stay in the private access sheet.</p>
        </Panel>

        <Panel title="Touches" subtitle="Every email, call or message, so one thread owns each contact.">
          {touches.slice(0, 30).map(t => <Row key={t.id}><span className="text-xs" style={{ fontFamily: mono, color: T.muted }}>{t.on}</span><Chip>{t.channel}</Chip><span>{t.summary}</span>{t.mailbox && <Muted>{t.mailbox}</Muted>}</Row>)}
          <div className="mt-2"><Adder label="Log a touch">{close => <QuickForm label="Log" onDone={close} specs={[
            { k: 'channel', label: 'Channel', type: 'select', options: [['email', 'Email'], ['whatsapp', 'WhatsApp'], ['call', 'Call'], ['text', 'Text'], ['meeting', 'Meeting'], ['instagram', 'Instagram'], ['other', 'Other']] },
            { k: 'on', label: 'Date', type: 'date', init: today, req: true }, { k: 'mailbox', label: 'Mailbox or number used' }, { k: 'summary', label: 'What happened', type: 'area', req: true },
          ]} submit={v => setDoc(doc(db!, CRM.touches, id(CRM.touches)), clean({ clientId: client.id, channel: v.channel, on: v.on, mailbox: v.mailbox, summary: v.summary.trim(), by, createdAt: Date.now() }))} />}</Adder></div>
        </Panel>
      </div>
    </div>
  );
}

function PlanRow({ plan }: { plan: CrmPlan }) {
  const [edit, setEdit] = useState(false);
  return <div>
    <Row><strong>{plan.label}</strong><Chip tone={STATUS_TONE[plan.status]}>{plan.status}</Chip><Num>{plan.amount ? money(plan.amount, plan.currency) : 'amount?'}</Num>
      <Muted>{INTERVAL_LABEL[plan.interval]} · {METHOD_LABEL[plan.method]}{plan.nextCharge ? ` · next ${fmtDay(plan.nextCharge)}` : ''}{plan.start ? ` · from ${fmtDay(plan.start)}` : ''}{plan.notes ? ` · ${plan.notes}` : ''}</Muted>
      <span className="ml-auto"><AdminButton size="sm" variant="ghost" onClick={() => setEdit(!edit)}>{edit ? 'Close' : 'Edit'}</AdminButton></span></Row>
    {edit && <QuickForm label="Save plan" onDone={() => setEdit(false)} specs={[
      { k: 'label', label: 'Label', req: true, init: plan.label }, { k: 'amount', label: 'Amount', type: 'money', init: plan.amount ? String(plan.amount / 100) : '' },
      { k: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['proposed', 'Offered'], ['trial', 'Trial'], ['paused', 'Paused'], ['ended', 'Ended']], init: plan.status },
      { k: 'interval', label: 'Billing', type: 'select', options: INTERVALS, init: plan.interval },
      { k: 'method', label: 'Pays by', type: 'select', options: METHODS, init: plan.method },
      { k: 'nextCharge', label: 'Next bill date', type: 'date', init: plan.nextCharge }, { k: 'notes', label: 'Notes', init: plan.notes },
    ]} submit={v => updateDoc(doc(db!, CRM.plans, plan.id), { label: v.label, amount: v.amount ? parseMoney(v.amount) : 0, status: v.status, interval: v.interval, method: v.method, nextCharge: v.nextCharge || null, notes: v.notes || null, updatedAt: Date.now() })} />}
  </div>;
}

// ── Invoices + import ─────────────────────────────────────────────────────────

function InvoiceList({ data, openInvoice }: { data: Data; openInvoice: (inv: CrmInvoice) => void }) {
  const today = calgaryToday();
  const rows = [...data.invoices].sort((a, b) => b.number.localeCompare(a.number));
  return <Panel title={`Invoices (${rows.length})`} subtitle="Numbered per brand: CW-1001 for CalgaryWatch, AR-1001 for Arctos.">
    {!rows.length ? <EmptyState title="No invoices yet" body="Create one from a client page, or from Bill this week on the money board." /> : rows.map(i => <Row key={i.id} tone={i.status === 'sent' && i.due < today ? 'critical' : undefined}>
      <button type="button" className="underline" style={{ fontFamily: mono }} onClick={() => openInvoice(i)}>{i.number}</button>
      <span>{data.clients.find(c => c.id === i.clientId)?.name ?? i.clientId}</span><Chip tone={STATUS_TONE[i.status]}>{i.status}</Chip><Num>{money(i.total, i.currency)}</Num><Muted>issued {fmtDay(i.issued)} · due {fmtDay(i.due)}</Muted>
    </Row>)}
  </Panel>;
}

function ImportPanel() {
  const [text, setText] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  async function run() {
    let data: Record<string, Record<string, unknown>[]>;
    try { data = JSON.parse(text); } catch { setMsg('That is not valid JSON.'); return; }
    const problems = checkImport(data); if (problems.length) { setMsg(problems.join(' ')); return; }
    setBusy(true); setMsg('');
    try {
      let n = 0; let b = writeBatch(db!);
      for (const k of KEYS) for (const r of data[k] ?? []) {
        const { id: rid, ...rest } = r as { id: string; contacts?: unknown };
        if (k === 'clients' && !rest.contacts) rest.contacts = [];
        b.set(doc(db!, CRM[k], rid), { ...rest, ...(k === 'clients' || k === 'plans' ? { updatedAt: Date.now() } : {}), ...(k !== 'plans' && k !== 'invoices' && !('createdAt' in rest) ? { createdAt: Date.now() } : {}) }, { merge: true });
        if (++n % 400 === 0) { await b.commit(); b = writeBatch(db!); }
      }
      await b.commit(); setMsg(`Imported ${n} records. Existing records with the same ids were updated, nothing was deleted.`); setText('');
    } catch (e) { setMsg(firestoreActionError(e)); } finally { setBusy(false); }
  }
  return <Panel title="Import" subtitle="Paste a JSON export with clients, plans, payments, documents, obligations and touches. Records merge by id; nothing is deleted.">
    <textarea aria-label="JSON to import" rows={10} className="w-full rounded-lg border p-3 text-xs" style={{ ...inputStyle, fontFamily: mono }} value={text} onChange={e => setText(e.target.value)} placeholder='{"clients":[{"id":"rio-alto","name":"Rio Alto","brand":"arctos","status":"active","contacts":[]}]}' />
    <div className="mt-2 flex flex-wrap items-center gap-2"><AdminButton tone="signal" disabled={!text.trim() || busy} onClick={run}><Upload size={14} /> Import</AdminButton>{msg && <span className="text-sm" style={{ color: T.ink }}>{msg}</span>}</div>
  </Panel>;
}

export function ClientsWorkspace() {
  const [view, setView] = useAdminView(['money', 'clients', 'invoices', 'import'] as const, 'money');
  const [params, setParams] = useSearchParams();
  const { data, ready, error } = useCrm();
  const [sheet, setSheet] = useState<CrmInvoice | null>(null);
  const clientId = params.get('client');
  const client = clientId ? data.clients.find(c => c.id === clientId) : undefined;
  const openClient = (cid: string | null) => setParams(prev => { const p = new URLSearchParams(prev); p.set('view', 'clients'); if (cid) p.set('client', cid); else p.delete('client'); return p; });
  const live = sheet ? data.invoices.find(i => i.id === sheet.id) ?? sheet : null;
  return (
    <div className="space-y-4">
      <WorkspaceTabs label="Client desk" value={view} onChange={v => { setView(v); }} items={[
        { id: 'money', label: 'Money', description: 'Bill, chase, renewals, owed work' },
        { id: 'clients', label: 'Clients', description: 'Plans, invoices, documents, touches' },
        { id: 'invoices', label: 'Invoices', description: 'Every numbered invoice' },
        { id: 'import', label: 'Import', description: 'Load records from JSON' },
      ]} />
      {error ? <Panel><p role="alert" className="text-sm" style={{ color: T.critical }}>{error}</p></Panel>
        : !ready ? <Panel><SkeletonRows /></Panel>
        : view === 'money' ? <MoneyView data={data} openClient={cid => openClient(cid)} openInvoice={setSheet} />
        : view === 'clients' ? (client ? <ClientDetail data={data} client={client} back={() => openClient(null)} openInvoice={setSheet} /> : <ClientList data={data} open={cid => openClient(cid)} />)
        : view === 'invoices' ? <InvoiceList data={data} openInvoice={setSheet} />
        : <ImportPanel />}
      {live && <InvoiceSheet inv={live} client={data.clients.find(c => c.id === live.clientId)} onClose={() => setSheet(null)} />}
    </div>
  );
}
