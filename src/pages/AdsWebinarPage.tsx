/**
 * /ads-webinar: sign-up page for the free live ads session (src/lib/adsWebinar.ts).
 * Arctos Launchpad's look (ink, paper, rust; Newsreader, Archivo, Plex Mono),
 * not the CalgaryWatch chrome. Two short steps: you, then your ads.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { addDoc, collection } from 'firebase/firestore';
import { db } from '@/src/firebase';
import {
  AD_CHANNELS, ADS_WEBINAR_SIGNUPS, BUDGETS, INDUSTRIES, WEBINAR,
  buildSignup, googleCalendarUrl, icsFile, isEmail, signupProblem,
} from '@/src/lib/adsWebinar';
import { loadMetaPixel, trackPixel } from '@/src/lib/metaPixel';
import './adsWebinar.css';

const FONTS = 'https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400&display=swap';

const BUILD = [
  { t: 'Goal & budget', d: 'One service, one city, a daily cap you are comfortable with', tag: '0:05' },
  { t: 'Google Search campaign', d: 'Keywords people in Calgary actually type, and the ones to block', tag: '0:15' },
  { t: 'Facebook & Instagram ad', d: 'Audience, creative and a budget that can learn', tag: '0:30' },
  { t: 'Tracking that counts calls', d: 'So you can see which ad brought the enquiry', tag: '0:45' },
];
const HEADLINE = 'Calgary Plumber, Same-Day Repairs';

function useCountdown(target: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(id); }, []);
  const ms = Math.max(0, target - now);
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  if (ms === 0) return '';
  return d > 0 ? `${d} day${d === 1 ? '' : 's'}, ${h} hr` : `${h} hr ${Math.floor((ms % 3_600_000) / 60_000)} min`;
}

function LiveBuild() {
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setStep(BUILD.length - 1); setTyped(HEADLINE.length); return; }
    const id = window.setInterval(() => setStep((s) => (s + 1) % BUILD.length), 2600);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (step !== 1) return;
    setTyped(0);
    let i = 0;
    const id = window.setInterval(() => { i += 1; setTyped(i); if (i >= HEADLINE.length) window.clearInterval(id); }, 55);
    return () => window.clearInterval(id);
  }, [step]);
  return (
    <div className="aw-screen" aria-hidden="true">
      <div className="aw-screen-bar"><i /><i /><i /><span>client-account / new campaign</span><span className="aw-rec aw-eyebrow"><span className="aw-dot" />Live</span></div>
      <ol className="aw-steps">
        {BUILD.map((b, i) => (
          <li key={b.t} className={`aw-step${i <= step ? ' on' : ''}${i === step ? ' now' : ''}`}>
            <span className="aw-step-n">{i < step ? '✓' : i + 1}</span>
            <span><b>{b.t}</b><small>{b.d}</small></span>
            <em>{b.tag}</em>
          </li>
        ))}
      </ol>
      <div className="aw-ad">
        <div className="aw-ad-sp">Sponsored</div>
        <div className="aw-ad-url">yourbusiness.ca › calgary</div>
        <div className="aw-ad-h">{HEADLINE.slice(0, step >= 1 ? typed : 0) || ' '}<span className="aw-caret" /></div>
        <div className="aw-ad-d">Licensed, local and on time. Call now or book online in two minutes.</div>
      </div>
    </div>
  );
}

const Check = () => (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" /></svg>);

type Form = { name: string; email: string; business: string; website: string; industry: string; budget: string; adUse: string[]; question: string; marketingOptIn: boolean };
const EMPTY: Form = { name: '', email: '', business: '', website: '', industry: '', budget: '', adUse: [], question: '', marketingOptIn: false };

const SHARE_URL = `${WEBINAR.pageUrl}?via=share`;
const SHARE_TEXT = `Free live webinar for Calgary business owners: watch Google and Facebook ads get set up in a real account, ${WEBINAR.whenShort}.`;

/** After sign-up: one tap to pass the seat link to another owner (tracked as via=share). */
function ShareBox() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(SHARE_URL); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { /* clipboard blocked: the link is shown anyway */ }
  };
  const mailto = `mailto:?subject=${encodeURIComponent('Free ads webinar, Fri Dec 18')}&body=${encodeURIComponent(`${SHARE_TEXT}

${SHARE_URL}`)}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(`${SHARE_TEXT} ${SHARE_URL}`)}`;
  return (
    <div className="aw-share">
      <p className="aw-eyebrow" style={{ color: 'var(--rust-deep)', margin: '0 0 6px' }}>Know another owner who'd use this?</p>
      <p className="aw-fine" style={{ margin: '0 0 10px' }}>Send them a seat. It's free for them too.</p>
      <div className="aw-cal">
        <button type="button" onClick={copy}>{copied ? 'Link copied ✓' : 'Copy link'}</button>
        <a href={mailto}>Email it</a>
        <a href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      </div>
    </div>
  );
}

function SignupCard() {
  const [f, setF] = useState<Form>(EMPTY);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const via = useMemo(() => {
    const p = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
    return p.get('via') || p.get('utm_campaign') || p.get('utm_source') || '';
  }, []);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const icsHref = useMemo(() => `data:text/calendar;charset=utf-8,${encodeURIComponent(icsFile())}`, []);

  const next = (e: FormEvent) => {
    e.preventDefault();
    const problem = signupProblem({ name: f.name.trim(), business: f.business.trim(), email: f.email.trim() });
    if (problem) { setErr(problem); return; }
    setErr(''); setStep(2); top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!db) { setErr('Sign-up is offline right now. Email aldo@calgarywatch.ca and we will add you.'); return; }
    setErr(''); setBusy(true);
    try {
      await addDoc(collection(db, ADS_WEBINAR_SIGNUPS), buildSignup({ ...f, via }));
      setStep(3);
      trackPixel('Lead', { content_name: 'ads-webinar-dec18' });
      top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch {
      setErr('That did not go through. Check your connection and try again, or email aldo@calgarywatch.ca.');
    } finally { setBusy(false); }
  };

  return (
    <div className="aw-card" ref={top} id="register">
      {step < 3 && <div className="aw-prog" aria-hidden="true"><i className="on" /><i className={step === 2 ? 'on' : ''} /></div>}
      {step === 1 && (
        <form onSubmit={next} noValidate>
          <p className="aw-eyebrow" style={{ color: 'var(--rust-deep)', margin: '0 0 10px' }}>Step 1 of 2 · About you</p>
          <h3>Save your free seat</h3>
          <p className="aw-sub">{WEBINAR.whenLabel}. Takes 30 seconds.</p>
          <label className="aw-field"><span>Your name</span><input className="aw-input" autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
          <label className="aw-field"><span>Email</span><input className="aw-input" type="email" inputMode="email" autoComplete="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></label>
          <label className="aw-field"><span>Business name</span><input className="aw-input" autoComplete="organization" value={f.business} onChange={(e) => set('business', e.target.value)} /></label>
          <label className="aw-field"><span>Website <small>(optional)</small></span><input className="aw-input" inputMode="url" autoComplete="url" placeholder="yourbusiness.ca" value={f.website} onChange={(e) => set('website', e.target.value)} /></label>
          {err && <p className="aw-err" role="alert">{err}</p>}
          <button className="aw-btn" type="submit" style={{ width: '100%' }} disabled={!f.name || !isEmail(f.email.trim()) || !f.business}>Next →</button>
        </form>
      )}
      {step === 2 && (
        <form onSubmit={submit} noValidate>
          <p className="aw-eyebrow" style={{ color: 'var(--rust-deep)', margin: '0 0 10px' }}>Step 2 of 2 · Your ads</p>
          <h3>So I can make it about you</h3>
          <p className="aw-sub">All optional. I'll shape the examples around what people sign up with.</p>
          <label className="aw-field"><span>Industry <small>(optional)</small></span>
            <select className="aw-select" value={f.industry} onChange={(e) => set('industry', e.target.value)}>
              <option value="">Choose one</option>{INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
            </select></label>
          <label className="aw-field"><span>Monthly ad budget <small>(optional)</small></span>
            <select className="aw-select" value={f.budget} onChange={(e) => set('budget', e.target.value)}>
              <option value="">Choose one</option>{BUDGETS.map((b) => <option key={b}>{b}</option>)}
            </select></label>
          <div className="aw-field"><span>Where do you run ads today? <small>(pick any)</small></span>
            <div className="aw-chips">{AD_CHANNELS.map((c) => {
              const on = f.adUse.includes(c);
              return <button type="button" key={c} className="aw-chip" aria-pressed={on} onClick={() => set('adUse', c === 'None yet' ? (on ? [] : ['None yet']) : on ? f.adUse.filter((x) => x !== c) : [...f.adUse.filter((x) => x !== 'None yet'), c])}>{c}</button>;
            })}</div></div>
          <label className="aw-field"><span>One question you want answered live <small>(optional)</small></span><textarea className="aw-textarea" maxLength={500} value={f.question} onChange={(e) => set('question', e.target.value)} placeholder="e.g. Is $10 a day enough to start?" /></label>
          <label className="aw-check"><input type="checkbox" checked={f.marketingOptIn} onChange={(e) => set('marketingOptIn', e.target.checked)} /><span>Also email me about future free Arctos Launchpad sessions. Unsubscribe any time.</span></label>
          {err && <p className="aw-err" role="alert">{err}</p>}
          <div className="aw-row">
            <button type="button" className="aw-back" onClick={() => { setErr(''); setStep(1); }}>← Back</button>
            <button className="aw-btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save my seat'}</button>
          </div>
          <p className="aw-fine">We use these answers to run the session and send your reminders. We never sell or share them. Webinar emails come from aldo@calgarywatch.ca. This page uses the Meta Pixel to count sign-ups from our ads (off if your browser sends Do Not Track).</p>
        </form>
      )}
      {step === 3 && (
        <div className="aw-done" role="status">
          <p className="aw-eyebrow" style={{ color: 'var(--pine)', margin: 0 }}>You're registered</p>
          <p className="aw-big">See you <em>Friday</em>, {f.name.trim().split(' ')[0]}.</p>
          <p className="aw-sub" style={{ margin: 0 }}>{WEBINAR.whenLabel}. A confirmation is on its way to {f.email.trim()} (it can take a few hours to arrive), with reminders the day before and an hour before.</p>
          <div className="aw-cal">
            <a href={googleCalendarUrl()} target="_blank" rel="noopener noreferrer">+ Google Calendar</a>
            <a href={icsHref} download="ads-webinar.ics">+ Apple / Outlook</a>
          </div>
          <p className="aw-fine">Your join link: <a href={WEBINAR.liveUrl}>{WEBINAR.liveUrl.replace('https://', '')}</a>. It opens 15 minutes before we start.</p>
          <ShareBox />
        </div>
      )}
    </div>
  );
}

function useReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll('.aw-reveal'));
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}

export default function AdsWebinarPage() {
  const countdown = useCountdown(Date.parse(WEBINAR.start));
  const [sticky, setSticky] = useState(false);
  useReveal();
  useEffect(() => { loadMetaPixel(); }, []);
  useEffect(() => {
    if (!document.querySelector('link[data-aw-fonts]')) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONTS; l.dataset.awFonts = '1'; document.head.appendChild(l);
    }
    const onScroll = () => {
      const form = document.getElementById('register');
      const r = form?.getBoundingClientRect();
      const formVisible = r ? r.top < window.innerHeight && r.bottom > 0 : false;
      setSticky(window.scrollY > window.innerHeight * 0.8 && !formVisible);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const go = () => document.getElementById('register')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="aw">
      <header className="aw-top">
        <div className="aw-wrap">
          <a className="aw-brand" href="https://arctoslaunchpad.com" target="_blank" rel="noopener">
            <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 3l11 26H5L16 3z" stroke="#e57a42" strokeWidth="2" strokeLinejoin="round" /><path d="M11 21h10" stroke="#f8f4ec" strokeWidth="2" strokeLinecap="round" /></svg>
            Arctos Launchpad<small>× CalgaryWatch</small>
          </a>
          <a className="aw-top-cta" href="#register" onClick={(e) => { e.preventDefault(); go(); }}>Save a seat</a>
        </div>
      </header>

      <section className="aw-hero">
        <div className="aw-wrap aw-hero-grid">
          <div>
            <p className="aw-eyebrow aw-live"><span className="aw-dot" />Free live webinar · Calgary</p>
            <h1 className="aw-h1">Watch ads get <em>built</em>. Live, in a real account.</h1>
            <p className="aw-lead">One hour. I'll set up Google and Facebook ads for a real Calgary business, step by step, and explain every choice so you can do the same for your business.</p>
            <div className="aw-when">
              <div><span>Date</span><b>Fri, Dec 18</b></div>
              <div><span>Time</span><b>Noon MT</b></div>
              <div><span>Cost</span><b>Free</b></div>
            </div>
            <div className="aw-ctas">
              <button className="aw-btn" type="button" onClick={go}>Save my free seat →</button>
              {countdown && <span className="aw-count">Starts in <b>{countdown}</b></span>}
            </div>
          </div>
          <LiveBuild />
        </div>
      </section>

      <section className="aw-sec">
        <div className="aw-wrap">
          <p className="aw-eyebrow aw-reveal" style={{ color: 'var(--rust-deep)' }}>What we'll build together</p>
          <h2 className="aw-h2 aw-reveal">Less theory. More <em>"show me how."</em></h2>
          <p className="aw-p aw-reveal">Most ad advice is slides. This is a screen share of the real thing: the account, the settings, the mistakes to skip. Bring a notebook, or just watch and ask questions.</p>
          <ol className="aw-agenda">
            {[
              ['Pick one goal and a budget you can live with', 'Calls, bookings or orders: we choose one, set the area to Calgary and decide a daily cap before anything goes live.', 'Start'],
              ['Build a Google Search campaign', 'Keywords that match what Calgarians type, negative keywords that stop wasted clicks, and an ad written for the person searching.', 'Google Ads'],
              ['Set up a Facebook and Instagram ad', 'Who sees it, what they see, and why small budgets need a little patience before you judge them.', 'Meta Ads'],
              ['Connect tracking so you know what worked', 'Calls, form fills and bookings counted properly, so the numbers tell you where your money did something.', 'Tracking'],
              ['Your questions, live', 'Send yours when you sign up. I answer as many as fit, and the rest by email after.', 'Q&A'],
            ].map(([h, p, t], i) => (
              <li key={h} className="aw-reveal">
                <span className="n">0{i + 1}</span>
                <div><h3>{h}</h3><span className="t">{t}</span></div>
                <p>{p}</p>
              </li>
            ))}
          </ol>
          <div className="aw-take aw-reveal">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M9 3h6l1 2h3v16H5V5h3l1-2z" strokeLinejoin="round" /><path d="M8.5 12.5l2.2 2.2 4.8-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <p><strong>You leave with:</strong> the launch checklist we fill in during the session, ready to use on your own account.</p>
          </div>
        </div>
      </section>

      <section className="aw-sec aw-sec-ink">
        <div className="aw-wrap">
          <p className="aw-eyebrow aw-reveal" style={{ color: 'var(--pine-hi)' }}>Who it's for</p>
          <h2 className="aw-h2 aw-reveal">Business owners who'd rather <em>see it done</em> once.</h2>
          <div className="aw-for">
            <div className="aw-reveal"><b>Never run an ad</b><span>You'll see exactly what to click, what to skip, and how small you can start.</span></div>
            <div className="aw-reveal"><b>Boosting posts and hoping</b><span>You'll see the difference a real campaign with a goal and tracking makes.</span></div>
            <div className="aw-reveal"><b>Paying someone already</b><span>You'll know what good setup looks like and what to ask for in your reports.</span></div>
          </div>
        </div>
      </section>

      <section className="aw-sec aw-form-sec">
        <div className="aw-wrap aw-form-grid">
          <div className="aw-side">
            <p className="aw-eyebrow" style={{ color: 'var(--rust-deep)' }}>Register</p>
            <h2 className="aw-h2">Free. Online. <em>One hour.</em></h2>
            <p className="aw-p">{WEBINAR.whenLabel}. {WEBINAR.where}, so you can join from the shop, the truck or the office.</p>
            <ul>
              <li><Check />No ad account or ad spend needed to attend</li>
              <li><Check />Replay and checklist emailed to everyone who signs up</li>
              <li><Check />Send a question now and get it answered live</li>
            </ul>
          </div>
          <SignupCard />
        </div>
      </section>

      <section className="aw-sec aw-sec-pine">
        <div className="aw-wrap aw-host">
          <div>
            <p className="aw-eyebrow aw-reveal" style={{ color: 'var(--sage)' }}>Your host</p>
            <h2 className="aw-h2 aw-reveal">Aldo Ortiz, <em>Arctos Launchpad</em></h2>
            <p className="aw-p aw-reveal">Arctos Launchpad is a Calgary studio that builds websites, campaigns and the tracking behind them for local businesses. Aldo also runs CalgaryWatch, the city's local guide. This session is the same work he does for clients, done in the open.</p>
          </div>
          <div className="aw-work aw-reveal">
            <a href="https://arctoslaunchpad.com/work/nicsdelite" target="_blank" rel="noopener">Nic's Delite <span>Bakery · site + orders</span></a>
            <a href="https://arctoslaunchpad.com/work/vow-motion" target="_blank" rel="noopener">Vow Motion <span>Wedding films</span></a>
            <a href="https://arctoslaunchpad.com/work/so-social-collective" target="_blank" rel="noopener">So Social Collective <span>Social club</span></a>
          </div>
        </div>
      </section>

      <section className="aw-sec">
        <div className="aw-wrap">
          <p className="aw-eyebrow" style={{ color: 'var(--rust-deep)' }}>Questions</p>
          <h2 className="aw-h2">Good to know</h2>
          <div className="aw-faq">
            <details><summary>Is it really free?</summary><p>Yes. No payment details, no ad spend, nothing to buy to attend. At the very end I'll take two minutes to say how Arctos helps if you'd rather have us set it up for you. That's it.</p></details>
            <details><summary>Whose account are you using?</summary><p>A real, live ad account for a real Calgary business, so you see the actual settings and not a slideshow. Anything private (billing, customer details) stays off screen.</p></details>
            <details><summary>Do I need a Google Ads or Meta account?</summary><p>No. If you have one, keep your logins handy and you can follow along. If not, the checklist walks you through creating them afterwards.</p></details>
            <details><summary>Will there be a recording?</summary><p>No, the session isn't recorded. If you can't make it live, sign up anyway and we'll offer you a short one on one rundown for your business instead.</p></details>
            <details><summary>Will this guarantee me more customers?</summary><p>No one honest can promise that. What you'll get is a setup that follows Google's and Meta's own guidelines, and tracking that shows you what's working so you can decide what to keep paying for.</p></details>
            <details><summary>Where does it happen?</summary><p>{WEBINAR.where}. Your join link is <a href={WEBINAR.liveUrl}>{WEBINAR.liveUrl.replace('https://', '')}</a> and it's in every email we send you.</p></details>
          </div>
          <div style={{ marginTop: 36 }}><button className="aw-btn" type="button" onClick={go}>Save my free seat →</button></div>
        </div>
      </section>

      <footer className="aw-foot">
        <div className="aw-wrap">
          <span>Arctos Launchpad × CalgaryWatch · {WEBINAR.mailingAddress}</span>
          <span><a href="https://arctoslaunchpad.com" target="_blank" rel="noopener">arctoslaunchpad.com</a> · <a href="/privacy">Privacy</a> · <a href="mailto:aldo@calgarywatch.ca">aldo@calgarywatch.ca</a></span>
        </div>
      </footer>

      <div className={`aw-sticky${sticky ? ' show' : ''}`} aria-hidden={!sticky}>
        <div><b>Free ads webinar</b><span>{WEBINAR.whenShort}</span></div>
        <button className="aw-btn" type="button" onClick={go} tabIndex={sticky ? 0 : -1}>Save a seat</button>
      </div>
    </div>
  );
}
