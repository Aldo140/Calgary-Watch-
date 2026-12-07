import { useState } from 'react';
import { ArrowLeftRight, Check, Link2, Share2, X } from 'lucide-react';
import { compareLine, compareText, PER_K_MISSING_LABEL, type CommunityRank } from '../../lib/communityRank';
import { compareSuggestions } from '../../lib/communityPages';
import { Cover } from './Cover';
import { CommunityPicker, fmt, pageLink } from './shared';

/**
 * Two communities side by side: totals, per resident, what people reported,
 * and the trend. The pair lives in the URL (/check-your-community/first?vs=second) so a comparison can be
 * sent to a neighbour as a link.
 */

function Slot({ r, rankings, shape, onPick, onClear, placeholder }: {
  r?: CommunityRank; rankings: CommunityRank[]; shape?: string; onPick: (r: CommunityRank) => void; onClear: () => void; placeholder: string;
}) {
  if (!r) return <div className="cyc-vs-slot is-empty"><CommunityPicker rankings={rankings} onPick={onPick} placeholder={placeholder} hint="Compare" /></div>;
  return (
    <div className="cyc-vs-slot">
      <Cover r={r} shape={shape} label="" className="is-mini" />
      <b>{r.name}</b>
      <button type="button" className="cyc-vs-clear" onClick={onClear} aria-label={`Change ${r.name}`}><X size={16} aria-hidden="true" /></button>
    </div>
  );
}

const pct = (part: number, r: CommunityRank) => Math.round((part / Math.max(1, r.safety + r.property + r.other)) * 100);

export function Compare({ rankings, shapes, a, b, onChange }: {
  rankings: CommunityRank[];
  shapes: Map<string, string>;
  a?: CommunityRank;
  b?: CommunityRank;
  onChange: (a?: CommunityRank, b?: CommunityRank) => void;
}) {
  const [copied, setCopied] = useState(false);
  const both = a && b && a.key !== b.key ? [a, b] as const : null;

  const share = async () => {
    if (!both) return;
    const url = pageLink(both[0], `?vs=${both[1].slug}`);
    const text = compareText(both[0], both[1]);
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: `${both[0].name} vs ${both[1].name}`, text, url }); return; } catch { /* dismissed */ }
    }
    try { await navigator.clipboard.writeText(`${text} ${url}`); setCopied(true); setTimeout(() => setCopied(false), 2200); } catch { /* clipboard blocked */ }
  };

  const rows: [string, (r: CommunityRank) => string, (r: CommunityRank) => string | undefined][] = [
    ['Reports this year', (r) => fmt(r.total), (r) => `#${r.rank} of ${r.count}`],
    ['Per 1,000 residents', (r) => (r.perK ? fmt(r.perK.rate) : '–'), (r) => (r.perK ? `#${r.perK.rank} of ${r.perK.count}` : r.perKMissing ? PER_K_MISSING_LABEL[r.perKMissing] : undefined)],
    ['Safety concerns', (r) => `${pct(r.safety, r)}%`, (r) => `${fmt(r.safety)} reports`],
    ['Property and vandalism', (r) => `${pct(r.property, r)}%`, (r) => `${fmt(r.property)} reports`],
    ['Last full year', (r) => (r.change ? `${r.change.pct > 0 ? '+' : ''}${r.change.pct}%` : '–'), (r) => (r.change ? `${r.change.fromYear} → ${r.change.toYear}` : 'Too few reports to call')],
  ];

  return (
    <section className="cyc-vs" aria-labelledby="cyc-vs-title">
      <div className="cyc-shelf-head">
        <h2 id="cyc-vs-title">Compare two communities</h2>
        {a && b && <button type="button" onClick={() => onChange(b, a)}><ArrowLeftRight size={16} aria-hidden="true" /> Swap</button>}
      </div>
      <div className="cyc-vs-pick">
        <Slot r={a} rankings={rankings} shape={a && shapes.get(a.key)} onPick={(r) => onChange(r, b)} onClear={() => onChange(undefined, b)} placeholder="First community" />
        <span className="cyc-vs-mark" aria-hidden="true">vs</span>
        <Slot r={b} rankings={rankings} shape={b && shapes.get(b.key)} onPick={(r) => onChange(a, r)} onClear={() => onChange(a, undefined)} placeholder="Second community" />
      </div>

      {a && !b && (
        <p className="cyc-vs-try">Try {a.name} against
          {compareSuggestions(rankings, a).map((x) => <button key={x.key} type="button" onClick={() => onChange(a, x)}>{x.name}</button>)}
        </p>
      )}

      {both && (
        <>
          <p className="cyc-vs-line" aria-live="polite">
            {compareLine(both[0], both[1])} this year.
            {both[0].perK && both[1].perK && <> <span>{compareLine(both[0], both[1], true)}.</span></>}
          </p>
          <table className="cyc-vs-table">
            <thead><tr><th scope="col"><span className="cyc-sr">Measure</span></th><th scope="col">{both[0].name}</th><th scope="col">{both[1].name}</th></tr></thead>
            <tbody>
              {rows.map(([label, value, note]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {both.map((r) => <td key={r.key}><b>{value(r)}</b>{note(r) && <small>{note(r)}</small>}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" className="cyc-btn cyc-btn-line" onClick={share}>
            {copied ? <Check size={18} aria-hidden="true" /> : typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? <Share2 size={18} aria-hidden="true" /> : <Link2 size={18} aria-hidden="true" />}
            {copied ? 'Link copied' : 'Share this comparison'}
          </button>
        </>
      )}
      {a && b && a.key === b.key && <p className="cyc-vs-line">Pick a different community to compare with {a.name}.</p>}
    </section>
  );
}
