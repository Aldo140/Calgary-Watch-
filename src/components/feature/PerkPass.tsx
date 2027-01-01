import { useEffect, useRef, useState } from 'react';
import { MapPin, Ticket, X } from 'lucide-react';
import type { Feature, FeaturePerk } from '../../content/features';
import { logProductEvent } from '../../lib/productEvents';
import { nudgeWhen } from '../../lib/featureClock';
import { useNow } from './LiveNudge';
import '../../styles/feature-live.css';

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** One short pass code per browser and feature, kept so the reader sees the same pass again. */
function passCode(slug: string): { code: string; isNew: boolean } {
  const key = `cw-perk:${slug}`;
  try {
    const had = localStorage.getItem(key);
    if (had) return { code: had, isNew: false };
  } catch { /* private mode: a fresh code each time is fine */ }
  const bytes = new Uint8Array(4);
  (globalThis.crypto ?? { getRandomValues: (b: Uint8Array) => b.map(() => Math.floor(Math.random() * 256)) }).getRandomValues(bytes);
  const code = `CW-${Array.from(bytes, b => CODE_CHARS[b % CODE_CHARS.length]).join('')}`;
  try { localStorage.setItem(key, code); } catch { /* ignore */ }
  return { code, isNew: true };
}

function sid(): string | undefined {
  try { return sessionStorage.getItem('cw_session_id')?.slice(0, 32) || undefined; } catch { return undefined; }
}

/** The perk band on a Feature page, with a countdown to the perk's end. */
export function PerkBand({ f, perk, preview }: { f: Feature; perk: FeaturePerk; preview?: boolean }) {
  const now = useNow();
  const [open, setOpen] = useState(false);
  const left = now != null ? nudgeWhen({ tone: 'perk', label: '', line: '', at: Date.parse(perk.until), verb: 'left' }, now) : null;
  return (
    <section className="fperk" aria-labelledby="fperk-h">
      {preview ? <span className="fperk-preview">Preview, not live</span> : null}
      <div className="cw-wrap fperk-in">
        <span className="fperk-ticket" aria-hidden="true"><Ticket size={34} /></span>
        <div>
          <p className="fperk-tag">CalgaryWatch reader perk {left ? <span className="fperk-left">{left}</span> : null}</p>
          <h2 id="fperk-h">{perk.title}</h2>
          <p>{perk.detail}</p>
        </div>
        <button type="button" className="fperk-btn" onClick={() => { setOpen(true); }}>
          <Ticket size={18} aria-hidden="true" /> Get my pass
        </button>
      </div>
      <PerkPass f={f} perk={perk} open={open} onClose={() => setOpen(false)} preview={preview} />
    </section>
  );
}

/** The pass itself: a code to show at the business, so both sides can count perks used. */
export function PerkPass({ f, perk, open, onClose, preview }: { f: Feature; perk: FeaturePerk; open: boolean; onClose: () => void; preview?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [code, setCode] = useState('');
  const now = useNow();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal?.();
      const c = passCode(f.slug);
      setCode(c.code);
      if (!preview) logProductEvent(c.isNew ? 'feature_perk_claim' : 'feature_perk_open', { feature: f.slug, code: c.code, sid: sid() });
    }
    if (!open && d.open) d.close();
  }, [open, f.slug, preview]);

  const left = now != null ? nudgeWhen({ tone: 'perk', label: '', line: '', at: Date.parse(perk.until), verb: 'left' }, now) : '';
  const until = new Intl.DateTimeFormat('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/Regina' }).format(new Date(Date.parse(perk.until) - 60_000));

  return (
    <dialog ref={ref} className="fpass" onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }} aria-labelledby="fpass-h">
      <div className="fpass-card">
        <header className="fpass-top">
          <img src={f.brand.badge} alt="" width={56} height={56} />
          <div><small>CalgaryWatch reader perk</small><strong>{f.name}</strong></div>
          <button type="button" className="fpass-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        <div className="fpass-body">
          <h3 id="fpass-h">{perk.title}</h3>
          <p>{perk.detail}</p>
          <div className="fpass-perf" aria-hidden="true" />
          <p className="fpass-show">{perk.show}</p>
          <p><span className="fpass-code" aria-label={`Pass code ${code.split('').join(' ')}`}>{code || 'CW-····'}</span></p>
          <p className="fpass-left">Good until {until}{left ? ` · ${left}` : ''}</p>
          <p className="fpass-terms">{perk.terms}</p>
          {preview ? <p className="fpass-terms"><b>Preview only.</b> This perk is a draft for {f.name} to approve. It is not on offer yet.</p> : null}
          <div className="fpass-acts">
            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.visit.mapQuery)}`} target="_blank" rel="noopener noreferrer" onClick={() => { if (!preview) logProductEvent('feature_link_click', { feature: f.slug, link: 'perk-directions', at: 'page', sid: sid() }); }}>
              <MapPin size={17} aria-hidden="true" /> Directions to {f.visit.address.split(',')[0]}
            </a>
            <button type="button" className="is-quiet" onClick={onClose}>Done, I’ll show it there</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
