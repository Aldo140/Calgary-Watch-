import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection } from 'firebase/firestore';
import { ArrowUpRight, CalendarDays, Gift, HandHeart, Handshake, LineChart, MapPin, Users } from 'lucide-react';
import { SiteLayout } from '../components/site/SiteLayout';
import { PageHero } from '../components/site/PageHero';
import { db } from '../firebase';
import { CALGARYDAILY } from '../config/social';
import {
  NETWORK_KINDS, NETWORK_PERKS, NETWORK_REQUESTS, buildNetworkRequest, isEmail, networkProblem, type NetworkMode,
} from '../lib/network';
import '../styles/network.css';

const CONTACT = 'aldo@calgarywatch.ca';

type Form = {
  name: string; business: string; email: string; website: string; kind: string; neighbourhood: string;
  offer: string; need: string; perk: string; givesBack: boolean;
};
const EMPTY: Form = { name: '', business: '', email: '', website: '', kind: '', neighbourhood: '', offer: '', need: '', perk: '', givesBack: false };

/**
 * /network: the CalgaryWatch Network. Free for Calgary businesses: warm,
 * opt-in intros to other businesses, a perk swap, neighbourhood circles on
 * @calgarydaily, a monthly brief from our search data and community causes.
 * Says only what is true today (see src/lib/network.ts).
 */
export default function NetworkPage() {
  return (
    <SiteLayout>
      <div className="bp nw">
        <PageHero
          id="nw-title"
          kicker="The CalgaryWatch Network"
          title={<>Calgary businesses, <span>introduced.</span></>}
          lead={<>A free network for Calgary businesses. Tell us what you need and what you’re good at, and we introduce you to the local business, community group or customer who fits. Nobody gets your email until they’ve said yes, and neither do you.</>}
          ctas={<>
            <a className="bp-btn bp-btn-primary" href="#nw-join">Join free <ArrowUpRight size={18} aria-hidden="true" /></a>
            <a className="bp-btn" href="#nw-join" onClick={() => window.dispatchEvent(new CustomEvent('nw-mode', { detail: 'intro' }))}>Ask for an intro</a>
          </>}
          aside={<IntroCard />}
        />

        <div className="cw-wrap">
          <section className="bp-section" aria-labelledby="nw-how">
            <div className="bp-head">
              <h2 id="nw-how">How an intro <span>works.</span></h2>
              <p>Three steps, all by email, no apps.</p>
            </div>
            <ol className="nw-steps">
              <li><b>1</b><div><strong>Join free</strong><span>Two minutes. We check you’re a real Calgary business and add you to CalgaryWatch if you aren’t listed yet.</span></div></li>
              <li><b>2</b><div><strong>Tell us one need, one strength</strong><span>“We need a caterer for 40.” “We print signs fast.” Plain words are best.</span></div></li>
              <li><b>3</b><div><strong>We ask both sides first</strong><span>When we find a fit, we ask each of you privately. Only once you both say yes do we connect you.</span></div></li>
            </ol>
          </section>

          <section className="bp-section" aria-labelledby="nw-get">
            <div className="bp-head">
              <h2 id="nw-get">What members <span>get.</span></h2>
              <p>All of it free. Paying us never changes who we introduce.</p>
            </div>
            <div className="bp-cards">
              <section className="bp-card bp-tone-yellow">
                <span className="bp-card-icon"><Handshake size={24} aria-hidden="true" /></span>
                <h3>Warm intros</h3>
                <p>To suppliers, venues, collaborators and referral partners across the city, matched by a person who read what you wrote.</p>
              </section>
              <section className="bp-card bp-tone-blue">
                <span className="bp-card-icon"><Gift size={24} aria-hidden="true" /></span>
                <h3>Member perk swap</h3>
                <p>Each member can offer other members one perk, like a staff discount or a free first consult. Use theirs, they use yours.</p>
              </section>
              <section className="bp-card bp-tone-green">
                <span className="bp-card-icon"><MapPin size={24} aria-hidden="true" /></span>
                <h3>Neighbourhood circles</h3>
                <p>Members in one area featured together on CalgaryWatch and <a className="bp-link" href={CALGARYDAILY.url} target="_blank" rel="noopener">@{CALGARYDAILY.handle}</a>: three local spots in Kensington, three in Inglewood, and so on.</p>
              </section>
              <section className="bp-card bp-tone-purple">
                <span className="bp-card-icon"><LineChart size={24} aria-hidden="true" /></span>
                <h3>The Calgary Business Brief</h3>
                <p>A short monthly email: what Calgarians searched for on CalgaryWatch, events worth riding, and the newest members you might want to meet.</p>
              </section>
              <section className="bp-card bp-tone-red">
                <span className="bp-card-icon"><HandHeart size={24} aria-hidden="true" /></span>
                <h3>Community causes</h3>
                <p>Host a drop-off or a volunteer day for a Calgary cause and we put you on the map residents use to find where to help.</p>
              </section>
              <section className="bp-card bp-tone-navy">
                <span className="bp-card-icon"><Users size={24} aria-hidden="true" /></span>
                <h3>Community partners</h3>
                <p>We work with community associations and business areas to list their events free, so members meet the neighbours who run them.</p>
              </section>
            </div>
          </section>

          <section className="bp-section" aria-labelledby="nw-perks">
            <div className="bp-head">
              <h2 id="nw-perks">Member <span>perks.</span></h2>
              <p>Offered by members, for members.</p>
            </div>
            {NETWORK_PERKS.length ? (
              <ul className="nw-perks">
                {NETWORK_PERKS.map((p) => (
                  <li key={p.business}><a href={p.url} target="_blank" rel="noopener"><strong>{p.business}</strong><span>{p.perk}</span></a></li>
                ))}
              </ul>
            ) : (
              <div className="nw-empty">
                <p><strong>Founding members set the first perks.</strong> Add yours when you join and it goes up here once you’ve confirmed the wording.</p>
              </div>
            )}
          </section>

          <section className="bp-section" aria-labelledby="nw-join-title" id="nw-join">
            <div className="bp-head">
              <h2 id="nw-join-title">Join, or ask <span>for an intro.</span></h2>
              <p>A person reads every one, usually within a day.</p>
            </div>
            <JoinCard />
          </section>

          <section className="bp-section" aria-labelledby="nw-terms">
            <div className="bp-head">
              <h2 id="nw-terms">Plain <span>terms.</span></h2>
            </div>
            <ul className="nw-terms">
              <li>Membership is free and stays free. Your free listing, claim and Verified badge don’t change either way.</li>
              <li>We never share your email, phone or details with anyone until you say yes to that specific intro.</li>
              <li>Intros aren’t for sale. Featured partner placement is a separate, labelled upgrade and has nothing to do with who we introduce.</li>
              <li>We only add businesses we’d be glad to introduce to a friend, and we can say no.</li>
              <li>Leave any time: email <a className="bp-link" href={`mailto:${CONTACT}?subject=${encodeURIComponent('Leave the network')}`}>{CONTACT}</a> and we remove you.</li>
            </ul>
          </section>

          <nav className="bp-more" aria-label="More from CalgaryWatch">
            <Link to="/partners"><strong>How we work with businesses</strong><span>Listings, claims and picks</span><ArrowUpRight size={18} aria-hidden="true" /></Link>
            <Link to="/local"><strong>Local places</strong><span>The independent places we list</span><ArrowUpRight size={18} aria-hidden="true" /></Link>
            <Link to="/submit"><strong>Add an event</strong><span>Free, checked against your page</span><ArrowUpRight size={18} aria-hidden="true" /></Link>
          </nav>
        </div>
      </div>
    </SiteLayout>
  );
}

/** The hero picture: two Calgary businesses, one yes each, one intro. Illustrative, not a real pair. */
function IntroCard() {
  return (
    <div className="nw-intro" aria-hidden="true">
      <div className="nw-node nw-node-a">
        <span className="nw-type">Bakery</span>
        <span className="nw-where">Bridgeland</span>
        <span className="nw-ask">“We need flowers for 30 tables”</span>
        <span className="nw-yes">Yes</span>
      </div>
      <svg className="nw-link" viewBox="0 0 120 160" preserveAspectRatio="none">
        <path d="M20 8 C 110 40, 10 120, 100 152" />
      </svg>
      <div className="nw-knot"><img src="/images/brand/calgarywatch-city-spark-v2.webp" width="44" height="44" alt="" /></div>
      <div className="nw-node nw-node-b">
        <span className="nw-type">Florist</span>
        <span className="nw-where">Inglewood</span>
        <span className="nw-ask">“We do weekly event flowers”</span>
        <span className="nw-yes">Yes</span>
      </div>
      <p className="nw-intro-foot"><CalendarDays size={15} /> Both said yes first. Then we connected them.</p>
    </div>
  );
}

function JoinCard() {
  const [mode, setMode] = useState<NetworkMode>(() => (typeof window !== 'undefined' && /[?&]intro\b/.test(window.location.search) ? 'intro' : 'join'));
  const [f, setF] = useState<Form>(EMPTY);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const via = useMemo(() => {
    const p = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
    return p.get('via') || p.get('utm_campaign') || p.get('utm_source') || '';
  }, []);
  useEffect(() => {
    const on = (e: Event) => setMode((e as CustomEvent).detail === 'intro' ? 'intro' : 'join');
    window.addEventListener('nw-mode', on);
    return () => window.removeEventListener('nw-mode', on);
  }, []);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const doc = buildNetworkRequest({ ...f, mode, via });
    const problem = networkProblem(doc);
    if (problem) { setErr(problem); return; }
    if (!db) { setErr(`This form is offline right now. Email ${CONTACT} and we’ll add you.`); return; }
    setErr(''); setBusy(true);
    try {
      await addDoc(collection(db, NETWORK_REQUESTS), doc);
      setDone(true);
      top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch {
      setErr(`That didn’t go through. Check your connection and try again, or email ${CONTACT}.`);
    } finally { setBusy(false); }
  };

  if (done) {
    return (
      <div className="nw-card nw-done" ref={top} role="status">
        <p className="nw-done-big">{mode === 'intro' ? 'Got it.' : 'Welcome in.'} Thanks, {f.name.trim().split(' ')[0]}.</p>
        <p>{mode === 'intro'
          ? 'We’ll look for someone who fits and ask them first. You’ll hear from us at the email you gave, usually within a day or two.'
          : 'We’ll check your listing, then email you within a day or two with how intros and perks work. If someone looks like a good fit for you, we’ll ask you before we share anything.'}</p>
      </div>
    );
  }

  return (
    <div className="nw-card" ref={top}>
      <div className="nw-tabs" role="tablist" aria-label="What would you like to do?">
        <button type="button" role="tab" aria-selected={mode === 'join'} className="nw-tab" onClick={() => setMode('join')}>Join the network</button>
        <button type="button" role="tab" aria-selected={mode === 'intro'} className="nw-tab" onClick={() => setMode('intro')}>Ask for an intro</button>
      </div>
      <form onSubmit={submit} noValidate className="nw-form">
        <div className="nw-grid">
          <label className="bp-field"><span>Your name</span><input className="bp-input" autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
          <label className="bp-field"><span>Email</span><input className="bp-input" type="email" inputMode="email" autoComplete="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></label>
          <label className="bp-field"><span>Business</span><input className="bp-input" autoComplete="organization" value={f.business} onChange={(e) => set('business', e.target.value)} /></label>
          <label className="bp-field"><span>Website or Instagram <small>(optional)</small></span><input className="bp-input" inputMode="url" placeholder="yourbusiness.ca" value={f.website} onChange={(e) => set('website', e.target.value)} /></label>
          <label className="bp-field"><span>Kind of business</span>
            <select className="bp-input" value={f.kind} onChange={(e) => set('kind', e.target.value)}>
              <option value="">Choose one</option>{NETWORK_KINDS.map((k) => <option key={k}>{k}</option>)}
            </select></label>
          <label className="bp-field"><span>Neighbourhood <small>(optional)</small></span><input className="bp-input" placeholder="e.g. Marda Loop" value={f.neighbourhood} onChange={(e) => set('neighbourhood', e.target.value)} /></label>
        </div>
        <label className="bp-field"><span>{mode === 'intro' ? 'Who would you like to meet, and why?' : 'What would help your business most right now?'}</span>
          <textarea className="bp-input" maxLength={400} value={f.need} onChange={(e) => set('need', e.target.value)}
            placeholder={mode === 'intro' ? 'e.g. A caterer who can do 40 people in March, or a gym that wants to cross-promote' : 'e.g. More weekday customers, a photographer, a venue for a pop-up'} /></label>
        <label className="bp-field"><span>What can you offer other businesses? <small>(optional)</small></span>
          <textarea className="bp-input" maxLength={400} value={f.offer} onChange={(e) => set('offer', e.target.value)} placeholder="e.g. Corporate gift boxes, a room to rent on Mondays, bookkeeping for small shops" /></label>
        {mode === 'join' && (
          <label className="bp-field"><span>A perk for other members <small>(optional)</small></span>
            <input className="bp-input" maxLength={200} value={f.perk} onChange={(e) => set('perk', e.target.value)} placeholder="e.g. 10% off for member staff" /></label>
        )}
        <label className="nw-check"><input type="checkbox" checked={f.givesBack} onChange={(e) => set('givesBack', e.target.checked)} /><span>I’d be open to hosting a drop-off or helping with a Calgary community cause.</span></label>
        {err && <p className="nw-err" role="alert">{err}</p>}
        <button className="bp-btn bp-btn-primary nw-submit" type="submit" disabled={busy || !f.name || !isEmail(f.email.trim()) || !f.business}>
          {busy ? 'Sending…' : mode === 'intro' ? 'Send my intro request' : 'Join free'}
        </button>
        <p className="nw-fine">We use this to run the network and to email you about intros. We never sell it or share it without your yes. Emails come from {CONTACT}.</p>
      </form>
    </div>
  );
}
