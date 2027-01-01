import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, Check, Lock, Store } from 'lucide-react';
import { SiteLayout } from '../components/site/SiteLayout';
import { useAuth } from '../components/FirebaseProvider';
import { realName } from '../lib/auth';
import { discoveryRepository } from '../data/discovery';
import { entityPath } from '../lib/discovery';
import { VENDOR_CATEGORIES, applicationProblem, type ApplicationDraft } from '../lib/markets';
import { loadVendorProfile, myApplications, saveVendorProfile, submitApplication } from '../lib/marketsApi';
import { VENDOR_DESK_PATH, draftFromProfile } from '../lib/vendorAccount';
import { auth } from '../firebase';
import '../styles/plans.css';
import '../styles/claim.css';
import { VerifyEmailNotice } from '../components/auth/VerifyEmailNotice';
import '../styles/hq.css';

/**
 * Apply to sell at a market. The organizer gets it in Market HQ and can add
 * the vendor to their roster in one tap; CalgaryWatch is emailed about every
 * application and the vendor gets a confirmation (scripts/markets/
 * notify-vendor-applications.ts). Registering uses Firebase sign-in, so every
 * application has a real, verified address behind it.
 *
 * Applying also makes a free vendor account: the business details are saved
 * (vendor_profiles) and prefill the next application, and /vendor finds more
 * market days that fit.
 */
export default function VendorApplyPage() {
  const { id = '' } = useParams();
  const { user, signIn, saveName, isFirebaseConfigured } = useAuth();
  const market = useMemo(() => discoveryRepository.list().find((e) => e.id === id && e.kind === 'market'), [id]);
  const [d, setD] = useState<ApplicationDraft>({ businessName: '', category: '', description: '', website: '', instagram: '', contactName: '', email: '', phone: '', availability: '', agree: false });
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'already'>('idle');
  const [error, setError] = useState('');
  const [hasProfile, setHasProfile] = useState(false);
  const pending = useRef(false);
  const prefilled = useRef(false);

  useEffect(() => { document.title = market ? `Sell at ${market.title} | CalgaryWatch` : 'Vendor application | CalgaryWatch'; }, [market]);
  useEffect(() => {
    if (!user) return;
    setD((x) => ({ ...x, contactName: x.contactName || user.displayName || '', email: x.email || user.email || '' }));
    // A vendor account's saved details fill whatever the form doesn't have yet.
    if (!prefilled.current) {
      prefilled.current = true;
      void loadVendorProfile(user.uid).then((p) => {
        if (!p) return;
        setHasProfile(true);
        const saved = draftFromProfile(p, { name: user.displayName, email: user.email });
        setD((x) => ({ ...x, ...Object.fromEntries(Object.entries(saved).filter(([k, v]) => v && !x[k as keyof ApplicationDraft])) }));
      });
    }
    void myApplications(user.uid).then((apps) => { if (apps.some((a) => a.marketId === id && a.status === 'pending')) setState((s) => (s === 'idle' ? 'already' : s)); });
  }, [user, id]);

  const send = async () => {
    if (!market) return;
    const current = auth?.currentUser;
    const problem = applicationProblem(d);
    if (problem) { setError(problem); return; }
    if (!current) { pending.current = true; await signIn({ mode: 'signup', email: d.email, name: d.contactName, verify: true, title: `Apply to ${market.title}.`, intro: 'Create a free vendor account to send your application. Everything you typed is kept, your details are saved for your next market, and the organizer replies by email.' }); if (!auth?.currentUser) pending.current = false; return; }
    if (!realName(current.displayName)) void saveName(d.contactName).catch(() => {});
    // The rules only take applications from verified emails; send it once verification lands.
    if (!current.emailVerified) { pending.current = true; setError('Verify your email to send this application. We’ll send it as soon as you do.'); return; }
    setState('busy'); setError('');
    try {
      await submitApplication(current, { id: market.id, title: market.title }, d);
      // The vendor account: saved details for next time. A failure here never un-sends the application.
      void saveVendorProfile(current.uid, d).catch(() => {});
      setState('sent'); window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    catch { setState('idle'); setError('That didn’t send. Try again in a moment.'); }
  };
  useEffect(() => { if (pending.current && user?.emailVerified) { pending.current = false; setError(''); void send(); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [user, user?.emailVerified]);

  if (!market) return <SiteLayout><div className="cw-wrap cl-page"><h1 className="cl-title">We couldn’t find that market.</h1><p className="cl-lead"><Link to="/markets">See Calgary markets</Link></p></div></SiteLayout>;

  return (
    <SiteLayout>
      <div className="cw-plans cl-page">
        <header className="cw-wrap cl-head">
          <p className="cl-apply-tag">Vendor application · free vendor account included</p>
          <h1 className="cl-title">Sell at {market.title}. <em>Apply here.</em></h1>
          <p className="cl-lead">The organizer reviews every application and gets back to you by email. Applying also sets up your free vendor account: your details are saved, and you can find other upcoming market days that fit your dates and apply in one tap.</p>
        </header>
        <div className="cw-wrap cl-grid">
          <div className="cl-main">
            {state === 'sent' || state === 'already' ? (
              <section className="cl-status" data-state="pending">
                <Check size={22} aria-hidden="true" />
                <div>
                  <h2>{state === 'sent' ? 'Application sent.' : 'You’ve already applied.'}</h2>
                  <p>{market.title}’s organizer will reply to {d.email || 'your email'}, and we’ve emailed you a confirmation. Once you’re approved you’ll show up in their lineup on CalgaryWatch.</p>
                  <p><strong>Your vendor account is ready.</strong> Your details are saved, so the next application takes one tap.</p>
                  <p className="cl-status-links"><Link to={VENDOR_DESK_PATH} className="pl-btn">Find more markets <ArrowUpRight size={18} aria-hidden="true" /></Link> <Link to={entityPath(market)}>Back to the market</Link></p>
                </div>
              </section>
            ) : (
              <>
              <VerifyEmailNotice action="send your application" />
              {hasProfile ? <p className="cl-lead vd-prefilled">Filled in from your <Link to={VENDOR_DESK_PATH}>vendor account</Link>. Check it, add your dates, and send.</p> : null}
              <form className="pl-form cl-form" onSubmit={(e) => { e.preventDefault(); void send(); }} noValidate>
                <fieldset className="pl-step">
                  <legend>Your business</legend>
                  <label className="pl-field"><span>Business name</span><input value={d.businessName} onChange={(e) => setD({ ...d, businessName: e.target.value })} /></label>
                  <div className="cl-roles" role="radiogroup" aria-label="What you sell">
                    {VENDOR_CATEGORIES.map((c) => (
                      <button key={c} type="button" className="pl-chip cl-role" aria-pressed={d.category === c} onClick={() => setD({ ...d, category: c })}>
                        <span className="pl-chip-tick" aria-hidden="true">{d.category === c ? <Check size={14} strokeWidth={3} /> : null}</span><strong>{c}</strong>
                      </button>
                    ))}
                  </div>
                  <label className="pl-field"><span>What you sell</span><textarea className="cl-textarea" rows={3} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} placeholder="Small-batch hot sauces made in Calgary, plus seasonal pickles" /></label>
                  <div className="hq-form-grid">
                    <label className="pl-field"><span>Website <small>(optional)</small></span><input value={d.website} onChange={(e) => setD({ ...d, website: e.target.value })} placeholder="https://" /></label>
                    <label className="pl-field"><span>Instagram <small>(optional)</small></span><input value={d.instagram} onChange={(e) => setD({ ...d, instagram: e.target.value })} placeholder="@handle" /></label>
                  </div>
                </fieldset>
                <fieldset className="pl-step">
                  <legend>How to reach you</legend>
                  <div className="hq-form-grid">
                    <label className="pl-field"><span>Your name</span><input value={d.contactName} onChange={(e) => setD({ ...d, contactName: e.target.value })} autoComplete="name" /></label>
                    <label className="pl-field"><span>Email</span><input type="email" value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} autoComplete="email" /></label>
                    <label className="pl-field"><span>Phone <small>(optional)</small></span><input type="tel" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} autoComplete="tel" /></label>
                  </div>
                  <label className="pl-field"><span>Which dates, and anything about your stall <small>(optional)</small></span><textarea className="cl-textarea" rows={3} value={d.availability} onChange={(e) => setD({ ...d, availability: e.target.value })} placeholder="Every Saturday from May; 10x10 tent; need power" /></label>
                  <label className="pl-check"><input type="checkbox" checked={d.agree} onChange={(e) => setD({ ...d, agree: e.target.checked })} /><span><strong>The organizer may contact me about {market.title}.</strong> If I’m approved, my business name, category, description and links appear in the public lineup. My contact details stay private.</span></label>
                </fieldset>
                {error ? <p className="pl-error" role="alert">{error}</p> : null}
                <div className="pl-actions">
                  <button type="submit" className="pl-btn" data-ready={!applicationProblem(d)} disabled={state === 'busy' || !isFirebaseConfigured}>{state === 'busy' ? 'Sending…' : user ? 'Send application' : 'Sign in or create an account'} <ArrowUpRight size={18} aria-hidden="true" /></button>
                  <p className="pl-fine pl-trust"><Lock size={12} aria-hidden="true" /> {user ? 'Goes to the organizer. Your details are saved to your vendor account for next time.' : 'A free vendor account keeps applications real and saves your details. What you typed is kept.'}</p>
                </div>
              </form>
              </>
            )}
          </div>
          <aside className="cl-side">
            <div className="cl-listing">
              <p className="pl-kicker">Market on CalgaryWatch</p>
              <h2>{market.title}</h2>
              <p>{market.summary}</p>
              <Link to={entityPath(market)} className="cl-listing-go">See the market <ArrowUpRight size={16} aria-hidden="true" /></Link>
            </div>
            <ul className="cl-perks">
              <li><Store size={18} aria-hidden="true" /><span><strong>Shoppers see you</strong>Approved vendors appear in the weekly lineup on CalgaryWatch and in event picks.</span></li>
              <li><Lock size={18} aria-hidden="true" /><span><strong>Your details stay private</strong>Only the organizer sees your email and phone.</span></li>
              <li><Check size={18} aria-hidden="true" /><span><strong>A free vendor account</strong>Saved details, your applications in one place, and upcoming market days that fit your dates. <Link to={VENDOR_DESK_PATH}>See the vendor desk</Link></span></li>
            </ul>
          </aside>
        </div>
      </div>
    </SiteLayout>
  );
}
