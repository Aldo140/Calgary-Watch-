/**
 * Opt-in leads from paid Feature pages (src/lib/featureLeads.ts): a count per
 * business, who asked, and whether the email reached the business. These are
 * the proof for renewals: real people who asked the business for something.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { Download, RefreshCw } from 'lucide-react';
import { db } from '@/src/firebase';
import { FEATURES } from '@/src/content/features';
import { FEATURE_LEADS, type FeatureLead } from '@/src/lib/featureLeads';
import { adminFirestoreActionError } from '@/src/lib/firestoreErrors';
import { AdminButton, Chip, EmptyState, Panel, SkeletonRows, T, mono } from './ui';

type Row = Omit<FeatureLead, 'status'> & { id: string; status: string; sentAt?: number; receiptAt?: number };

function csv(rows: Row[]): string {
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['When', 'Business', 'Name', 'Email', 'Phone', 'Note', 'Status'];
  return [head.map(cell).join(','), ...rows.map((r) => [new Date(r.createdAt).toISOString(), r.business, r.name, r.email, r.phone, r.note, r.status].map(cell).join(','))].join('\n');
}

export function FeatureLeadsPanel() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!db) { setRows([]); return; }
    setError(''); setRows(null);
    try {
      const snap = await getDocs(query(collection(db, FEATURE_LEADS), limit(2000)));
      setRows(snap.docs.map((d) => ({ ...(d.data() as Row), id: d.id })).sort((a, b) => b.createdAt - a.createdAt));
    } catch (e) { setError(adminFirestoreActionError(e)); setRows([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const real = useMemo(() => (rows ?? []).filter((r) => r.status !== 'duplicate' && r.status !== 'skipped'), [rows]);
  const byFeature = useMemo(() => FEATURES.filter((f) => f.leads).map((f) => {
    const mine = real.filter((r) => r.feature === f.slug);
    const month = mine.filter((r) => r.createdAt > Date.now() - 30 * 864e5).length;
    return { f, total: mine.length, month };
  }), [real]);
  const download = () => {
    const blob = new Blob([csv(real)], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'feature-leads.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <Panel title="Feature leads" subtitle="People who asked a paid Featured business for something (a trial, a booking) and agreed to send their details. Each one is emailed to the business within about 10 minutes, Bcc aldo@calgarywatch.ca."
      action={<div className="flex gap-2">
        <AdminButton size="sm" variant="outline" onClick={() => void load()}><RefreshCw size={13} /> Refresh</AdminButton>
        <AdminButton size="sm" variant="outline" tone="signal" disabled={!real.length} onClick={download}><Download size={13} /> CSV</AdminButton>
      </div>}>
      {error && <p className="text-sm mb-3" style={{ color: T.critical }}>{error}</p>}
      <div className="flex flex-wrap gap-2 mb-4">
        {byFeature.map(({ f, total, month }) => <Chip key={f.slug} tone={total ? 'ok' : 'neutral'}>{f.name}: {total} lead{total === 1 ? '' : 's'} ({month} in 30 days)</Chip>)}
      </div>
      {rows === null ? <SkeletonRows /> : !real.length ? <EmptyState title="No leads yet" body="They appear here as soon as a reader sends a request from a Feature page." /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
            <thead><tr style={{ color: T.muted, textAlign: 'left' }}>
              {['When', 'Business', 'Who', 'Note', 'Delivered'].map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}
            </tr></thead>
            <tbody>{real.map((r) => (
              <tr key={r.id} style={{ borderTop: `1px solid ${T.line}`, verticalAlign: 'top' }}>
                <td className="py-2 pr-4" style={{ fontFamily: mono, whiteSpace: 'nowrap' }}>{new Date(r.createdAt).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                <td className="py-2 pr-4">{r.business}</td>
                <td className="py-2 pr-4"><strong>{r.name}</strong><br /><a href={`mailto:${r.email}`} style={{ color: T.muted }}>{r.email}</a>{r.phone ? <><br /><span style={{ color: T.muted }}>{r.phone}</span></> : null}</td>
                <td className="py-2 pr-4" style={{ maxWidth: 280 }}>{r.note || '—'}</td>
                <td className="py-2 pr-4"><Chip tone={r.status === 'sent' ? 'ok' : 'attention'}>{r.status === 'sent' ? 'Sent to business' : 'Waiting'}</Chip></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
