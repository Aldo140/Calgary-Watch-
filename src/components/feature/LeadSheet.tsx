import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection } from 'firebase/firestore';
import { ArrowUpRight, Check, X } from 'lucide-react';
import { db } from '../../firebase';
import type { Feature } from '../../content/features';
import { FEATURE_LEADS, buildFeatureLead, featureLeadProblem, isLeadEmail, leadConsentText } from '../../lib/featureLeads';
import { trackFeatureLink } from '../../lib/features';
import '../../styles/feature-pub.css';

/**
 * The opt-in lead form for a paid Feature (src/lib/featureLeads.ts). A native
 * <dialog>: Escape and the close button dismiss it, focus stays inside.
 * Nothing is sent until the reader ticks the consent box and presses send.
 */
export default function LeadSheet({ f, open, at, onClose }: { f: Feature; open: boolean; at: string; onClose: () => void }) {
  const leads = f.leads!;
  const ref = useRef<HTMLDialogElement>(null);
  const [v, setV] = useState({ name: '', email: '', phone: '', note: '' });
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { d.showModal?.(); setErr(''); }
    if (!open && d.open) d.close();
  }, [open]);

  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  const fallback = leads.then?.url ?? f.links.find((l) => l.id === 'website')?.url;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const lead = buildFeatureLead(f, { ...v, at });
    const problem = featureLeadProblem(lead, v, agreed);
    if (problem) { setErr(problem); return; }
    if (!db) { setErr(`This form is offline right now. Email ${leads.to} directly.`); return; }
    setErr(''); setBusy(true);
    try {
      await addDoc(collection(db, FEATURE_LEADS), lead);
      trackFeatureLink(f, `lead-${at}`);
      setDone(true);
    } catch {
      setErr(`That didn’t go through. Check your connection and try again, or email ${leads.to}.`);
    } finally { setBusy(false); }
  };

  return (
    <dialog ref={ref} className="cp-lead" aria-labelledby="cp-lead-h" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="cp-lead-in">
        <button type="button" className="cp-lead-x" onClick={onClose} aria-label="Close"><X size={20} aria-hidden="true" /></button>
        {done ? (
          <div role="status">
            <p className="cp-lead-ok"><Check size={22} aria-hidden="true" /> Sent to {f.name}</p>
            <h2 id="cp-lead-h">Thanks, {v.name.trim().split(' ')[0]}.</h2>
            <p className="cp-lead-p">They have your request and will reply to {v.email.trim().toLowerCase()}{leads.replyTime ? `, ${leads.replyTime}` : ''}. We also sent you a short receipt.</p>
            {leads.then ? <a className="cp-btn is-hot" href={leads.then.url} target="_blank" rel="noopener noreferrer" onClick={() => trackFeatureLink(f, `lead-then-${at}`)}>Continue to their site <ArrowUpRight size={18} aria-hidden="true" /></a> : null}
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <img className="cp-lead-logo" src={f.brand.logo} alt="" width={64} height={64} />
            <h2 id="cp-lead-h">{leads.title}</h2>
            <p className="cp-lead-p">Leave your details and {f.name} will get in touch to book it.</p>
            <label className="cp-lead-f"><span>Your name</span><input autoComplete="name" value={v.name} onChange={set('name')} required /></label>
            <label className="cp-lead-f"><span>Email</span><input type="email" inputMode="email" autoComplete="email" value={v.email} onChange={set('email')} required /></label>
            <label className="cp-lead-f"><span>Phone <small>(optional)</small></span><input type="tel" inputMode="tel" autoComplete="tel" value={v.phone} onChange={set('phone')} /></label>
            {leads.noteLabel ? <label className="cp-lead-f"><span>{leads.noteLabel} <small>(optional)</small></span><textarea rows={2} maxLength={400} placeholder={leads.notePlaceholder} value={v.note} onChange={set('note')} /></label> : null}
            <label className="cp-lead-consent"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>{leadConsentText(f, leads)} <Link to="/privacy#feature-leads" target="_blank">How we handle it</Link></span></label>
            {err ? <p className="cp-lead-err" role="alert">{err}</p> : null}
            <button className="cp-btn is-hot cp-lead-go" type="submit" disabled={busy || !v.name.trim() || !isLeadEmail(v.email.trim()) || !agreed}>{busy ? 'Sending…' : leads.button}</button>
            {fallback ? <p className="cp-lead-skip">Rather not? <a href={fallback} target="_blank" rel="noopener noreferrer" onClick={() => trackFeatureLink(f, `lead-skip-${at}`)}>Go to their website</a></p> : null}
          </form>
        )}
      </div>
    </dialog>
  );
}
