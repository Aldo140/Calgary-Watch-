import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, CalendarDays, Check, Clock, Home, MapPin, Pencil, Search, Sparkles, Store } from 'lucide-react';
import { SiteLayout } from '../components/site/SiteLayout';
import { useAuth } from '../components/FirebaseProvider';
import { discoveryRepository } from '../data/discovery';
import { entityPath } from '../lib/discovery';
import { MARKET_TYPES, hours, isIndoor, monthDay, shortName, weekdayLong, weekdayShort } from '../lib/marketDays';
import { VENDOR_CATEGORIES, type VendorApplication } from '../lib/markets';
import { loadVendorProfile, myApplications, saveVendorProfile } from '../lib/marketsApi';
import {
  DATE_PRESETS, addDays, calgaryDay, marketDaysFor, marketsWithoutDays, presetRange, vendorProfileProblem,
  type DatePreset, type MarketDayFit, type MarketFitFilter, type VendorProfile,
} from '../lib/vendorAccount';
import type { Market, MarketOccurrence } from '../types/discovery';
import '../styles/vendor-desk.css';

type Apps = Array<VendorApplication & { id: string }>;
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TYPES = MARKET_TYPES.filter((t) => ['farmers', 'makers', 'year-round', 'holiday'].includes(t.id));

function useMarketData() {
  return useMemo(() => {
    const markets = discoveryRepository.list().filter((e): e is Market => e.kind === 'market');
    return { markets, occurrences: discoveryRepository.occurrences() as MarketOccurrence[] };
  }, []);
}

/**
 * /vendor: the vendor desk. Every person who applies to sell at a market gets
 * a free vendor account; this is where it lives. Signed out it explains the
 * account and still lets anyone search market days. Signed in it adds their
 * saved details, their applications and one-tap "Apply with my profile".
 *
 * Only real data: market days come from the listings we hold. Nothing here
 * says a market is taking vendors; each day is one "you could apply for".
 */
export default function VendorDeskPage() {
  const { user, isAuthReady, signIn } = useAuth();
  const [profile, setProfile] = useState<VendorProfile | null | undefined>(undefined);
  const [apps, setApps] = useState<Apps | null>(null);

  useEffect(() => { document.title = 'Vendor desk: sell at Calgary markets | CalgaryWatch'; }, []);
  useEffect(() => {
    if (!user) { setProfile(undefined); setApps(null); return; }
    let live = true;
    void loadVendorProfile(user.uid).then((p) => { if (live) setProfile(p); });
    void myApplications(user.uid).then((a) => { if (live) setApps(a.sort((x, y) => y.createdAt - x.createdAt)); });
    return () => { live = false; };
  }, [user]);

  const join = () => void signIn({ mode: 'signup', title: 'Your free vendor account.', intro: 'One account for every Calgary market you apply to. Your details are saved, so each application after the first takes one tap.' });

  return (
    <SiteLayout>
      <div className="vd">
        {user ? <DeskHero profile={profile} apps={apps} name={user.displayName} /> : <PitchHero onJoin={join} ready={isAuthReady} />}
        <div className="cw-wrap vd-body">
          {user ? (
            <div className="vd-desk">
              <div className="vd-desk-main">
                <Finder category={profile?.category ?? ''} apps={apps} signedIn />
              </div>
              <aside className="vd-desk-side">
                <ProfileCard uid={user.uid} profile={profile} fallback={{ name: user.displayName ?? '', email: user.email ?? '' }} onSaved={setProfile} />
                <Applications apps={apps} />
              </aside>
            </div>
          ) : (
            <>
              <HowItWorks />
              <Finder category="" apps={null} signedIn={false} onJoin={join} />
              <section className="vd-close" aria-labelledby="vd-close-title">
                <h2 id="vd-close-title">Sell at your first market <span>this season.</span></h2>
                <p>Free for Calgary vendors. No fees, no listing charges, and your contact details only go to the markets you apply to.</p>
                <div className="vd-ctas">
                  <button type="button" className="vd-btn vd-btn-sun" onClick={join}>Create your free vendor account <ArrowRight size={18} aria-hidden="true" /></button>
                  <Link className="vd-btn vd-btn-line" to="/markets">Browse Calgary markets</Link>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </SiteLayout>
  );
}

/* ---------------------------------------------------------------- heroes */

function PitchHero({ onJoin, ready }: { onJoin: () => void; ready: boolean }) {
  const { markets, occurrences } = useMarketData();
  const soon = useMemo(() => {
    const now = new Date();
    const fits = marketDaysFor(markets, occurrences, { ...presetRange('next-90', now), type: '', indoorOnly: false, category: '' }, now);
    const seen = new Set<string>();
    return fits.filter((f) => (seen.has(f.market.id) ? false : (seen.add(f.market.id), true))).slice(0, 3);
  }, [markets, occurrences]);

  return (
    <section className="vd-hero" aria-labelledby="vd-title">
      <div className="vd-sky" aria-hidden="true"><span /><span /><span /></div>
      <div className="cw-wrap vd-hero-grid">
        <div className="vd-hero-copy">
          <p className="vd-tag"><Store size={16} aria-hidden="true" /> For Calgary vendors and makers</p>
          <h1 id="vd-title">One account. <span>Every market.</span></h1>
          <p className="vd-lead">Apply to any Calgary market here and you get a free vendor account: your details saved, your applications in one place, and market days that fit the dates you’re free.</p>
          <div className="vd-ctas">
            <button type="button" className="vd-btn vd-btn-sun" onClick={onJoin} aria-busy={!ready}>Create your free vendor account <ArrowRight size={18} aria-hidden="true" /></button>
            <a className="vd-btn vd-btn-ghost" href="#vd-find">Find market days <Search size={17} aria-hidden="true" /></a>
          </div>
          <ul className="vd-facts">
            <li><b>Free</b> for vendors</li>
            <li><b>1 tap</b> to apply again</li>
          </ul>
        </div>
        <TicketStack days={soon} />
      </div>
    </section>
  );
}

/** The hero picture: real upcoming market days, with one being applied to in a tap. */
function TicketStack({ days }: { days: MarketDayFit[] }) {
  if (!days.length) return null;
  return (
    <div className="vd-stack" aria-hidden="true">
      {days.map((f, i) => (
        <div key={f.occurrence.id} className={`vd-ticket vd-ticket-${i}`}>
          <div className="vd-ticket-date"><small>{weekdayShort.format(new Date(f.occurrence.start))}</small><b>{monthDay.format(new Date(f.occurrence.start)).split(' ')[1]}</b><small>{monthDay.format(new Date(f.occurrence.start)).split(' ')[0]}</small></div>
          <div className="vd-ticket-body">
            <strong>{shortName(f.market)}</strong>
            <span>{hours(f.occurrence)}{f.market.neighbourhood ? ` · ${f.market.neighbourhood}` : ''}</span>
            {i === 0 ? <span className="vd-ticket-apply"><em className="vd-apply-idle">Apply with my profile</em><em className="vd-apply-done"><Check size={14} strokeWidth={3} /> Sent</em></span> : null}
          </div>
          {i === 0 ? <span className="vd-tap" /> : null}
        </div>
      ))}
      <div className="vd-saved"><Check size={15} strokeWidth={3} /> Details saved</div>
    </div>
  );
}

function DeskHero({ profile, apps, name }: { profile: VendorProfile | null | undefined; apps: Apps | null; name: string | null }) {
  const first = (profile?.contactName || name || '').split(' ')[0];
  const waiting = apps?.filter((a) => a.status === 'pending').length ?? 0;
  const approved = apps?.filter((a) => a.status === 'approved').length ?? 0;
  return (
    <section className="vd-hero vd-hero-desk" aria-labelledby="vd-title">
      <div className="vd-sky" aria-hidden="true"><span /><span /><span /></div>
      <div className="cw-wrap">
        <p className="vd-tag"><Store size={16} aria-hidden="true" /> Vendor desk{first ? `, ${first}` : ''}</p>
        <h1 id="vd-title">{profile?.businessName ? <>{profile.businessName}, <span>ready to sell.</span></> : <>Your vendor <span>desk.</span></>}</h1>
        <ul className="vd-facts">
          {profile?.category ? <li><b>{profile.category}</b></li> : null}
          <li><b>{apps?.length ?? 0}</b> application{apps?.length === 1 ? '' : 's'}</li>
          {waiting ? <li><b>{waiting}</b> waiting on organizers</li> : null}
          {approved ? <li><b>{approved}</b> approved</li> : null}
        </ul>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    { icon: Store, title: 'Apply to one market', body: 'Pick any Calgary market on CalgaryWatch and send a short application. We email you a confirmation.' },
    { icon: Sparkles, title: 'Your account is made', body: 'Your business name, what you sell and how to reach you are saved to your free vendor account.' },
    { icon: CalendarDays, title: 'Find the next one', body: 'Tell us the dates you’re free and see upcoming market days that fit. Apply again in one tap.' },
  ];
  return (
    <section className="vd-how" aria-labelledby="vd-how-title">
      <h2 id="vd-how-title">How the vendor account <span>works.</span></h2>
      <ol>
        {steps.map((s) => (
          <li key={s.title}>
            <s.icon size={22} aria-hidden="true" />
            <strong>{s.title}</strong>
            <p>{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------------------------------------------------------------- finder */

function Finder({ category, apps, signedIn, onJoin }: { category: string; apps: Apps | null; signedIn: boolean; onJoin?: () => void }) {
  const { markets, occurrences } = useMarketData();
  const [preset, setPreset] = useState<DatePreset>('next-90');
  const [custom, setCustom] = useState(() => { const t = calgaryDay(new Date()); return { from: t, to: addDays(t, 30) }; });
  const [days, setDays] = useState<number[]>([]);
  const [allUndated, setAllUndated] = useState(false);
  const [type, setType] = useState('');
  const [indoorOnly, setIndoorOnly] = useState(false);

  const choosePreset = (p: DatePreset) => {
    setPreset(p);
    if (p !== 'custom') setDays(presetRange(p, new Date()).days);
  };
  const filter: MarketFitFilter = useMemo(() => {
    const range = preset === 'custom' ? { from: custom.from, to: custom.to < custom.from ? custom.from : custom.to } : presetRange(preset, new Date());
    return { from: range.from, to: range.to, days, type, indoorOnly, category };
  }, [preset, custom, days, type, indoorOnly, category]);
  const fits = useMemo(() => marketDaysFor(markets, occurrences, filter, new Date()), [markets, occurrences, filter]);
  const undated = useMemo(() => marketsWithoutDays(markets, fits, filter), [markets, fits, filter]);
  const groups = useMemo(() => {
    const out: Array<{ day: string; rows: MarketDayFit[] }> = [];
    for (const f of fits) { const last = out[out.length - 1]; if (last?.day === f.day) last.rows.push(f); else out.push({ day: f.day, rows: [f] }); }
    return out;
  }, [fits]);
  const applied = useMemo(() => new Map([...(apps ?? [])].reverse().map((a) => [a.marketId, a.status] as const)), [apps]);
  const dayWord = days.length === 0 || days.length === 7 ? 'any day' : days.length === 2 && days.includes(0) && days.includes(6) ? 'weekends' : days.map((d) => DAY_NAMES[d].slice(0, 3)).join(', ');

  return (
    <section className="vd-find" id="vd-find" aria-labelledby="vd-find-title">
      <div className="vd-find-head">
        <h2 id="vd-find-title">Find market days <span>that fit.</span></h2>
        <p>Pick when you’re free. We show the upcoming market days on CalgaryWatch in that window{signedIn && category ? `, with markets that suit ${category.toLowerCase()} first` : ''}.</p>
      </div>

      <div className="vd-filters">
        <fieldset className="vd-field">
          <legend>When you’re free</legend>
          <div className="vd-chips" role="radiogroup" aria-label="Dates">
            {DATE_PRESETS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={preset === p.id} className="vd-chip" onClick={() => choosePreset(p.id)}>{p.label}</button>
            ))}
          </div>
          {preset === 'custom' ? (
            <div className="vd-range">
              <label><span>From</span><input type="date" value={custom.from} min={calgaryDay(new Date())} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value || c.from }))} /></label>
              <label><span>To</span><input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value || c.to }))} /></label>
            </div>
          ) : null}
        </fieldset>
        <fieldset className="vd-field">
          <legend>Days you can do</legend>
          <div className="vd-days">
            {DAY_LETTERS.map((l, i) => (
              <button key={i} type="button" className="vd-day" aria-pressed={days.includes(i)} aria-label={DAY_NAMES[i]} onClick={() => setDays((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i].sort()))}>{l}</button>
            ))}
            {days.length ? <button type="button" className="vd-day-any" onClick={() => setDays([])}>Any day</button> : null}
          </div>
        </fieldset>
        <fieldset className="vd-field">
          <legend>Kind of market</legend>
          <div className="vd-chips">
            <button type="button" className="vd-chip" aria-pressed={type === ''} onClick={() => setType('')}>All markets</button>
            {TYPES.map((t) => <button key={t.id} type="button" className="vd-chip" aria-pressed={type === t.id} onClick={() => setType(type === t.id ? '' : t.id)}>{t.label}</button>)}
            <button type="button" className="vd-chip vd-chip-indoor" aria-pressed={indoorOnly} onClick={() => setIndoorOnly((v) => !v)}><Home size={15} aria-hidden="true" /> Indoors only</button>
          </div>
        </fieldset>
      </div>

      <p className="vd-count" aria-live="polite">
        <b>{fits.length}</b> upcoming market day{fits.length === 1 ? '' : 's'} you could apply for, {dayWord}, {fmtRange(filter.from, filter.to)}.
      </p>

      {groups.length ? (
        <ol className="vd-days-list">
          {groups.map((g) => (
            <li key={g.day} className="vd-dayrow">
              <div className="vd-daycap">
                <b>{dayNumber(g.day)}</b>
                <span>{weekdayLong.format(dayDate(g.day))}<small>{monthDay.format(dayDate(g.day))}</small></span>
              </div>
              <ul>
                {g.rows.map((f) => <DayCard key={f.occurrence.id} f={f} status={applied.get(f.market.id)} signedIn={signedIn} />)}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <div className="vd-empty">
          <CalendarDays size={22} aria-hidden="true" />
          <p><strong>No market days on file in that window.</strong> Try more days of the week or a longer range. Markets often post new dates in spring.</p>
        </div>
      )}

      {undated.length ? (
        <div className="vd-undated">
          <h3>No dates on file in that window</h3>
          <p>You can still apply to these. The organizer sees your details and the dates you can do.</p>
          <ul>
            {(allUndated ? undated : undated.slice(0, 6)).map((m) => (
              <li key={m.id}>
                <Link to={entityPath(m)}>{m.title}</Link>
                <Link className="vd-mini" to={`/apply/${encodeURIComponent(m.id)}`}>{applied.get(m.id) ? 'Applied' : 'Apply'} <ArrowUpRight size={14} aria-hidden="true" /></Link>
              </li>
            ))}
          </ul>
          {undated.length > 6 && !allUndated ? <button type="button" className="vd-text" onClick={() => setAllUndated(true)}>Show all {undated.length} markets</button> : null}
        </div>
      ) : null}
    </section>
  );
}

function DayCard({ f, status, signedIn }: { f: MarketDayFit; status?: VendorApplication['status']; signedIn: boolean }) {
  const where = [f.market.venue, f.market.neighbourhood].filter(Boolean).join(' · ') || f.market.address;
  return (
    <li className="vd-card" data-suits={f.suits || undefined}>
      <div className="vd-card-top">
        <Link to={entityPath(f.market)} className="vd-card-title">{f.market.title}</Link>
        <div className="vd-badges">
          {f.suits ? <span className="vd-badge vd-badge-sun">Suits what you sell</span> : null}
          {isIndoor(f.market) ? <span className="vd-badge">Indoors</span> : null}
        </div>
      </div>
      <p className="vd-card-meta"><Clock size={14} aria-hidden="true" /> {hours(f.occurrence)}<span className="vd-sep" /><MapPin size={14} aria-hidden="true" /> {where}</p>
      <div className="vd-card-actions">
        {status ? (
          <span className="vd-state" data-status={status}><Check size={15} strokeWidth={3} aria-hidden="true" /> {STATUS_LABEL[status]}</span>
        ) : signedIn ? (
          <Link className="vd-btn vd-btn-navy vd-btn-sm" to={`/apply/${encodeURIComponent(f.market.id)}`}>Apply with my profile <ArrowRight size={16} aria-hidden="true" /></Link>
        ) : (
          <Link className="vd-btn vd-btn-navy vd-btn-sm" to={`/apply/${encodeURIComponent(f.market.id)}`}>Apply <ArrowRight size={16} aria-hidden="true" /></Link>
        )}
        <Link className="vd-text" to={entityPath(f.market)}>See the market</Link>
      </div>
    </li>
  );
}

const STATUS_LABEL: Record<VendorApplication['status'], string> = { pending: 'Applied, waiting on the organizer', approved: 'Approved', declined: 'Not this time' };
const dayDate = (day: string) => new Date(`${day}T18:00:00Z`);
const dayNumber = (day: string) => String(Number(day.slice(8, 10)));
function fmtRange(from: string, to: string) {
  const a = monthDay.format(dayDate(from)); const b = monthDay.format(dayDate(to));
  return a === b ? a : `${a} to ${b}`;
}

/* ---------------------------------------------------------------- profile + applications */

type ProfileForm = Omit<VendorProfile, 'updatedAt'>;

function ProfileCard({ uid, profile, fallback, onSaved }: { uid: string; profile: VendorProfile | null | undefined; fallback: { name: string; email: string }; onSaved: (p: VendorProfile) => void }) {
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState<ProfileForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const start = () => {
    setF({
      businessName: profile?.businessName ?? '', category: profile?.category ?? '', description: profile?.description ?? '', website: profile?.website ?? '',
      instagram: profile?.instagram ?? '', contactName: profile?.contactName || fallback.name, email: profile?.email || fallback.email, phone: profile?.phone ?? '',
    });
    setEditing(true); setError(''); setSaved(false);
  };
  const save = async () => {
    if (!f) return;
    const problem = vendorProfileProblem({ ...f, updatedAt: 0 });
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    try { onSaved(await saveVendorProfile(uid, f)); setEditing(false); setSaved(true); }
    catch (e) { setError(e instanceof Error && e.message !== 'Unavailable' ? e.message : 'That didn’t save. Try again in a moment.'); }
    finally { setBusy(false); }
  };

  if (profile === undefined) return <section className="vd-panel vd-panel-loading" aria-busy="true"><h2>Your details</h2><p>Loading…</p></section>;

  if (editing && f) {
    const set = (k: keyof ProfileForm) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
    return (
      <section className="vd-panel" aria-labelledby="vd-profile-title">
        <h2 id="vd-profile-title">Your details</h2>
        <form className="vd-form" onSubmit={(e) => { e.preventDefault(); void save(); }} noValidate>
          <label><span>Business name</span><input value={f.businessName} onChange={set('businessName')} maxLength={120} /></label>
          <div className="vd-cats" role="radiogroup" aria-label="What you sell">
            {VENDOR_CATEGORIES.map((c) => <button key={c} type="button" role="radio" aria-checked={f.category === c} className="vd-chip vd-chip-sm" onClick={() => setF({ ...f, category: c })}>{c}</button>)}
          </div>
          <label><span>What you sell</span><textarea rows={3} value={f.description} onChange={set('description')} maxLength={1200} placeholder="Small-batch hot sauces made in Calgary" /></label>
          <label><span>Website <small>(optional)</small></span><input value={f.website} onChange={set('website')} maxLength={300} placeholder="https://" /></label>
          <label><span>Instagram <small>(optional)</small></span><input value={f.instagram} onChange={set('instagram')} maxLength={80} placeholder="@handle" /></label>
          <label><span>Your name</span><input value={f.contactName} onChange={set('contactName')} maxLength={80} autoComplete="name" /></label>
          <label><span>Email for organizers</span><input type="email" value={f.email} onChange={set('email')} maxLength={160} autoComplete="email" /></label>
          <label><span>Phone <small>(optional)</small></span><input type="tel" value={f.phone} onChange={set('phone')} maxLength={40} autoComplete="tel" /></label>
          {error ? <p className="vd-error" role="alert">{error}</p> : null}
          <div className="vd-form-actions">
            <button type="submit" className="vd-btn vd-btn-sun vd-btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Save details'}</button>
            <button type="button" className="vd-text" onClick={() => setEditing(false)}>Cancel</button>
          </div>
          <p className="vd-fine">Private to you. Markets only see these when you apply to them.</p>
        </form>
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="vd-panel vd-panel-sun" aria-labelledby="vd-profile-title">
        <h2 id="vd-profile-title">Save your details once</h2>
        <p>Add your business and every application is filled in for you. Or apply to a market and we’ll save them from that.</p>
        <button type="button" className="vd-btn vd-btn-navy vd-btn-sm" onClick={start}>Add my business <ArrowRight size={16} aria-hidden="true" /></button>
      </section>
    );
  }

  return (
    <section className="vd-panel" aria-labelledby="vd-profile-title">
      <div className="vd-panel-head">
        <h2 id="vd-profile-title">Your details</h2>
        <button type="button" className="vd-edit" onClick={start}><Pencil size={15} aria-hidden="true" /> Edit</button>
      </div>
      {saved ? <p className="vd-ok" role="status"><Check size={15} strokeWidth={3} aria-hidden="true" /> Saved. Your next application uses these.</p> : null}
      <dl className="vd-dl">
        <div><dt>Business</dt><dd>{profile.businessName}{profile.category ? <em>{profile.category}</em> : null}</dd></div>
        {profile.description ? <div><dt>What you sell</dt><dd>{profile.description}</dd></div> : null}
        <div><dt>Contact</dt><dd>{profile.contactName}<br />{profile.email}{profile.phone ? <><br />{profile.phone}</> : null}</dd></div>
        {profile.website || profile.instagram ? <div><dt>Links</dt><dd>{[profile.website, profile.instagram ? `@${profile.instagram}` : ''].filter(Boolean).join(' · ')}</dd></div> : null}
      </dl>
      <p className="vd-fine">Private to you. Markets only see these when you apply to them.</p>
    </section>
  );
}

function Applications({ apps }: { apps: Apps | null }) {
  return (
    <section className="vd-panel" aria-labelledby="vd-apps-title">
      <h2 id="vd-apps-title">Your applications</h2>
      {apps === null ? <p>Loading…</p> : apps.length === 0 ? (
        <p>None yet. Find a market day that fits and apply with your saved details.</p>
      ) : (
        <ul className="vd-apps">
          {apps.map((a) => (
            <li key={a.id}>
              <div>
                <strong>{a.marketTitle}</strong>
                <small>Sent {monthDay.format(new Date(a.createdAt))}</small>
              </div>
              <span className="vd-pill" data-status={a.status}>{a.status === 'pending' ? 'Waiting' : a.status === 'approved' ? 'Approved' : 'Not this time'}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="vd-fine">Organizers reply by email. Approved vendors show up in the market’s lineup on CalgaryWatch.</p>
    </section>
  );
}
