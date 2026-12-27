import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection } from 'firebase/firestore';
import { ArrowUpRight, CalendarCheck, Check, Lock, MessageSquareReply, Send, X } from 'lucide-react';
import { db } from '../../firebase';
import type { Feature } from '../../content/features';
import { FEATURE_LEADS, buildFeatureLead, featureLeadProblem, leadConsentText } from '../../lib/featureLeads';
import { trackFeatureLink } from '../../lib/features';
import '../../styles/lead-sheet.css';

/**
 * The opt-in lead form for a paid Feature (src/lib/featureLeads.ts). A native
 * <dialog>: Escape and the close button dismiss it, focus stays inside.
 * Nothing is sent until the reader ticks the consent box and presses send.
 * Colours and type come from the page it sits on (.cp, .cp--ride, .cc).
 */
export default function LeadSheet({ f, open, at, onClose, context }: {
  f: Feature; open: boolean; at: string; onClose: () => void;
  /** What the reader tapped, shown at the top of the form (an offer's title and price). */
  context?: { title: string; price?: string };
}) {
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
  const first = v.name.trim().split(' ')[0];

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

  const head = (
    <header className={`ls-head${leads.image ? ' has-photo' : ''}${done ? ' is-done' : ''}`}>
      {leads.image ? <img className="ls-photo" src={leads.image} alt="" loading="lazy" decoding="async" /> : null}
      <div className="ls-brand">
        <img className="ls-logo" src={f.brand.logo} alt="" width={56} height={56} />
        <span>{f.name}</span>
      </div>
      <h2 id="ls-h" className="ls-title">{done ? <>Thanks, {first}.</> : leads.title}</h2>
      <p className="ls-lede">{done
        ? <>Your request is with {f.name}. They’ll reply to <b>{v.email.trim().toLowerCase()}</b>{leads.replyTime ? `, ${leads.replyTime}` : ''}.</>
        : leads.lede ?? <>Tell {f.name} what you have in mind and they’ll get back to you to book it.</>}</p>
    </header>
  );

  return (
    <dialog ref={ref} className="ls" aria-labelledby="ls-h" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="ls-card">
        <button type="button" className="ls-x" onClick={onClose} aria-label="Close"><X size={20} aria-hidden="true" /></button>
        {head}
        {done ? (
          <div className="ls-body ls-done" role="status">
            <span className="ls-tick" aria-hidden="true"><Check size={30} strokeWidth={3} /></span>
            <ul className="ls-steps is-done">
              <li className="is-on"><Send size={18} aria-hidden="true" /><span>Request sent</span></li>
              <li><MessageSquareReply size={18} aria-hidden="true" /><span>{f.name} replies</span></li>
              <li><CalendarCheck size={18} aria-hidden="true" /><span>You book</span></li>
            </ul>
            <p className="ls-fine">We also emailed you a short receipt. Nothing else, no mailing list.</p>
            {leads.then ? <a className="ls-go" href={leads.then.url} target="_blank" rel="noopener noreferrer" onClick={() => trackFeatureLink(f, `lead-then-${at}`)}>Meanwhile, {leads.then.label} <ArrowUpRight size={18} aria-hidden="true" /></a> : null}
            <button type="button" className="ls-ghost" onClick={onClose}>Back to the page</button>
          </div>
        ) : (
          <form className="ls-body" onSubmit={submit} noValidate>
            {context ? (
              <p className="ls-ctx"><span>Asking about</span><b>{context.title}</b>{context.price ? <em>{context.price}</em> : null}</p>
            ) : null}
            <ul className="ls-steps" aria-label="How it works">
              <li><Send size={18} aria-hidden="true" /><span>You send this</span></li>
              <li><MessageSquareReply size={18} aria-hidden="true" /><span>{f.name} replies</span></li>
              <li><CalendarCheck size={18} aria-hidden="true" /><span>You book</span></li>
            </ul>
            <div className="ls-grid">
              <label className="ls-f"><span>Your name</span><input autoComplete="name" value={v.name} onChange={set('name')} required placeholder="First and last" /></label>
              <label className="ls-f"><span>Email</span><input type="email" inputMode="email" autoComplete="email" value={v.email} onChange={set('email')} required placeholder="you@example.com" /></label>
              <label className="ls-f"><span>Phone <small>optional</small></span><input type="tel" inputMode="tel" autoComplete="tel" value={v.phone} onChange={set('phone')} placeholder="For a quicker call back" /></label>
              {leads.noteLabel ? <label className="ls-f is-wide"><span>{leads.noteLabel} <small>optional</small></span><textarea rows={3} maxLength={400} placeholder={leads.notePlaceholder} value={v.note} onChange={set('note')} /></label> : null}
            </div>
            <label className="ls-consent">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>{leadConsentText(f, leads)} <Link to="/privacy#feature-leads" target="_blank">How we handle it</Link></span>
            </label>
            {err ? <p className="ls-err" role="alert">{err}</p> : null}
            <div className="ls-foot">
              <button className="ls-go" type="submit" disabled={busy}>{busy ? 'Sending…' : leads.button} {busy ? null : <Send size={17} aria-hidden="true" />}</button>
              <p className="ls-fine"><Lock size={13} aria-hidden="true" /> Goes only to {f.name}.{fallback ? <> Rather not? <a href={fallback} target="_blank" rel="noopener noreferrer" onClick={() => trackFeatureLink(f, `lead-skip-${at}`)}>Visit their website</a></> : null}</p>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
