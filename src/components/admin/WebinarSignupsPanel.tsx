/**
 * Free ads webinar sign-ups (src/lib/adsWebinar.ts): who registered, their
 * business, budget and ad use, and a CSV for follow-up. Loaded on demand.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { Download, ExternalLink, RefreshCw } from 'lucide-react';
import { db } from '@/src/firebase';
import { ADS_WEBINAR_SIGNUPS, BUDGETS, WEBINAR, type WebinarSignup } from '@/src/lib/adsWebinar';
import { adminFirestoreActionError } from '@/src/lib/firestoreErrors';
import { useAdminInbox } from '@/src/hooks/useAdminInbox';
import { AdminButton, Chip, EmptyState, Panel, SkeletonRows, T, mono } from './ui';

type Row = WebinarSignup & { id: string };
const COLS: Array<[keyof WebinarSignup, string]> = [
  ['createdAt', 'Signed up'], ['name', 'Name'], ['business', 'Business'], ['email', 'Email'], ['website', 'Website'], ['industry', 'Industry'],
  ['budget', 'Budget'], ['adUse', 'Ads today'], ['question', 'Question'], ['marketingOptIn', 'Future emails'], ['via', 'Via'], ['status', 'Status'],
];

function csv(rows: Row[]): string {
  const cell = (v: unknown) => `"${String(Array.isArray(v) ? v.join('; ') : v ?? '').replace(/"/g, '""')}"`;
  const val = (r: Row, k: keyof WebinarSignup) => k === 'createdAt' ? new Date(r.createdAt).toISOString() : r[k];
  return [COLS.map(([, l]) => cell(l)).join(','), ...rows.map((r) => COLS.map(([k]) => cell(val(r, k))).join(','))].join('\n');
}

export function WebinarSignupsPanel() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const cutoff = useAdminInbox().openedSince('webinar-signups');
  const load = useCallback(async () => {
    if (!db) { setRows([]); return; }
    setError(''); setRows(null);
    try {
      const snap = await getDocs(query(collection(db, ADS_WEBINAR_SIGNUPS), limit(2000)));
      setRows(snap.docs.map((d) => ({ ...(d.data() as WebinarSignup), id: d.id })).sort((a, b) => b.createdAt - a.createdAt));
    } catch (e) { setError(adminFirestoreActionError(e)); setRows([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const live = useMemo(() => (rows ?? []).filter((r) => r.status !== 'duplicate' && r.event === WEBINAR.id), [rows]);
  const byBudget = useMemo(() => BUDGETS.map((b) => [b, live.filter((r) => r.budget === b).length] as const).filter(([, n]) => n), [live]);
  const download = () => {
    const blob = new Blob([csv(live)], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${WEBINAR.id}-signups.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <Panel title={`Ads webinar sign-ups · ${WEBINAR.whenShort}`} subtitle="Registrations from /ads-webinar. Confirmations, reminders and the follow-up go out from the Ads webinar emails workflow."
      action={<div className="flex gap-2">
        <a href="/ads-webinar" target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs" style={{ color: T.muted }}>Page <ExternalLink size={12} /></a>
        <AdminButton size="sm" variant="outline" onClick={() => void load()}><RefreshCw size={13} /> Refresh</AdminButton>
        <AdminButton size="sm" variant="outline" tone="signal" disabled={!live.length} onClick={download}><Download size={13} /> CSV</AdminButton>
      </div>}>
      {error && <p className="text-sm mb-3" style={{ color: T.critical }}>{error}</p>}
      {rows === null ? <SkeletonRows /> : !live.length ? <EmptyState title="No sign-ups yet" body="They appear here as soon as someone registers." /> : (<>
        <div className="flex flex-wrap gap-2 mb-4">
          <Chip tone="ok">{live.length} registered</Chip>
          {cutoff && live.some((r) => r.createdAt > cutoff) ? <Chip tone="signal">{live.filter((r) => r.createdAt > cutoff).length} new since your last visit</Chip> : null}
          <Chip>{live.filter((r) => r.website).length} with a website</Chip>
          <Chip>{live.filter((r) => r.marketingOptIn).length} want future emails</Chip>
          {byBudget.map(([b, n]) => <Chip key={b}>{b}: {n}</Chip>)}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
            <thead><tr style={{ color: T.muted, textAlign: 'left' }}>
              {['When', 'Who', 'Business', 'Industry · budget', 'Ads today', 'Question', 'Emails'].map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}
            </tr></thead>
            <tbody>{live.map((r) => (
              <tr key={r.id} className={cutoff && r.createdAt > cutoff ? 'admin-row-new' : undefined} style={{ borderTop: `1px solid ${T.line}`, verticalAlign: 'top' }}>
                <td className="py-2 pr-4" style={{ fontFamily: mono, whiteSpace: 'nowrap' }}>{new Date(r.createdAt).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                <td className="py-2 pr-4"><strong>{r.name}</strong><br /><a href={`mailto:${r.email}`} style={{ color: T.muted }}>{r.email}</a></td>
                <td className="py-2 pr-4">{r.business}{r.website && <><br /><a href={r.website} target="_blank" rel="noopener noreferrer" style={{ color: T.muted }}>{r.website.replace(/^https?:\/\//, '')}</a></>}</td>
                <td className="py-2 pr-4">{r.industry}<br /><span style={{ color: T.muted }}>{r.budget}</span></td>
                <td className="py-2 pr-4">{r.adUse.join(', ')}</td>
                <td className="py-2 pr-4" style={{ maxWidth: 280 }}>{r.question || '—'}</td>
                <td className="py-2 pr-4"><Chip tone={r.status === 'confirmed' ? 'ok' : r.status === 'new' ? 'attention' : 'neutral'}>{r.status}</Chip></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </>)}
    </Panel>
  );
}
