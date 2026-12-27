import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUpRight, Gift, MapPin, Phone, Ticket } from 'lucide-react';
import { SiteLayout } from '../components/site/SiteLayout';
import { discoveryRepository } from '../data/discovery';
import { entityPath } from '../lib/discovery';
import { loadMetaPixel } from '../lib/metaPixel';
import { featureBySlug, trackFeatureLink, upcomingShows } from '../lib/features';
import NotFoundPage from './NotFoundPage';
import PubFeature from '../components/feature/PubFeature';
import LeadSheet from '../components/feature/LeadSheet';
import '../styles/feature-cave.css';

/** Little bulbs around a marquee sign. Purely decorative. */
function Bulbs({ n }: { n: number }) {
  return <span className="cc-bulbs" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={{ ['--i' as string]: i }} />)}</span>;
}

/** A vintage mic on a stand, drawn so it stays crisp at any size. */
function Mic() {
  return (
    <svg className="cc-mic" viewBox="0 0 120 360" aria-hidden="true">
      <defs>
        <linearGradient id="ccMicG" x1="0" x2="1"><stop offset="0" stopColor="#5b5b5b" /><stop offset=".45" stopColor="#e9e9e9" /><stop offset="1" stopColor="#3a3a3a" /></linearGradient>
      </defs>
      <rect x="36" y="8" width="48" height="78" rx="24" fill="url(#ccMicG)" />
      {Array.from({ length: 6 }, (_, i) => <line key={i} x1="40" x2="80" y1={22 + i * 10} y2={22 + i * 10} stroke="#2a2a2a" strokeWidth="2" opacity=".55" />)}
      <rect x="52" y="86" width="16" height="22" rx="4" fill="#2b2b2b" />
      <rect x="57" y="106" width="6" height="214" fill="url(#ccMicG)" />
      <ellipse cx="60" cy="330" rx="52" ry="12" fill="#1c1c1c" />
      <ellipse cx="60" cy="326" rx="52" ry="10" fill="#3a3a3a" />
    </svg>
  );
}

export default function FeaturePage() {
  const { slug } = useParams();
  const f = featureBySlug(slug);
  const profile = useMemo(() => (f ? discoveryRepository.list().find(e => e.id === f.entityId) : undefined), [f]);
  // Ad measurement: feature pages are ad landing pages, so they opt in to the Meta Pixel (GPC/DNT skip it).
  useEffect(() => { if (f) loadMetaPixel(); }, [f]);
  // An offer marked `lead` (group bookings) opens the opt-in form; tickets always stay direct.
  const [leadAt, setLeadAt] = useState<string | null>(null);
  const leadOffer = leadAt?.startsWith('offer-') ? f?.offers[Number(leadAt.slice(6))] : undefined;
  if (!f) return <NotFoundPage />;
  if (f.pub) return <PubFeature f={f} pub={f.pub} profile={profile} />;

  const out = (id: string) => () => trackFeatureLink(f, id);
  const shows = upcomingShows(f);
  const tickets = f.links.find(l => l.id === 'tickets')!;
  const xmas = f.shows.find(s => s.tag === 'Open Christmas Day');

  return (
    <SiteLayout>
      <article className="cc">
        <header className="cc-hero">
          <span className="cc-brick" aria-hidden="true" />
          <span className="cc-beam" aria-hidden="true" />
          <span className="cc-stage" aria-hidden="true" />
          <Mic />
          <div className="cw-wrap cc-hero-in">
            <p className="cc-label"><span>{f.label}</span><span>{f.season ?? 'Holiday 2026'}</span></p>
            <div className="cc-sign">
              <Bulbs n={22} />
              <img src={f.brand.logo} alt={f.brand.logoAlt} width={900} height={375} />
            </div>
            <p className="cc-kicker">{f.hero.kicker}</p>
            <h1>Holiday laughs <span>at the Cave</span></h1>
            <p className="cc-dek">{f.dek}</p>
            <div className="cc-ctas">
              <a className="cc-btn is-hot" href="#lineup">See December’s shows <ArrowDown size={18} aria-hidden="true" /></a>
              <a className="cc-btn" href={tickets.url} target="_blank" rel="noopener noreferrer" onClick={out('hero-tickets')}><Ticket size={18} aria-hidden="true" /> Tickets</a>
            </div>
            <ul className="cc-facts" aria-label="About The Comedy Cave">
              <li><b>25</b><span>years of stand-up</span></li>
              <li><b>6</b><span>nights a week</span></li>
              <li><b>75+</b><span>comedians a year</span></li>
            </ul>
          </div>
        </header>

        <section id="lineup" className="cc-board" aria-labelledby="lineup-h">
          <div className="cw-wrap">
            <p className="cc-eyebrow">Now playing</p>
            <h2 id="lineup-h" className="cc-letters"><span>December</span> <span>at the Cave</span></h2>
            <p className="cc-quote">“{f.hero.quote}” <small>{f.hero.quoteBy}</small></p>
            {shows.length ? (
              <ol className="cc-shows">
                {shows.map(s => (
                  <li key={s.act} className="cc-show">
                    {s.image ? <img src={s.image.src} alt={s.image.alt} width={640} height={800} loading="lazy" /> : null}
                    <div className="cc-show-copy">
                      <p className="cc-when">{s.when}{s.tag ? <em>{s.tag}</em> : null}</p>
                      <h3>{s.act}</h3>
                      <p>{s.line}</p>
                      <p className="cc-show-foot">
                        <span>{[s.time, s.price].filter(Boolean).join(' · ')}</span>
                        <a href={s.url} target="_blank" rel="noopener noreferrer" onClick={out(`show-${s.act}`)}>Tickets <ArrowUpRight size={16} aria-hidden="true" /></a>
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : <p className="cc-quote">December’s run is done. The next headliners are on <a href={tickets.url} target="_blank" rel="noopener noreferrer">Showpass</a>.</p>}
            <p className="cc-note">Mondays are The Workshop, the Cave’s curated open mic. Acts are subject to change.</p>
          </div>
        </section>

        {xmas && Date.parse(xmas.until) > Date.now() ? (
          <section className="cc-xmas" aria-labelledby="xmas-h">
            <div className="cw-wrap cc-xmas-in">
              <p className="cc-eyebrow">December 25</p>
              <h2 id="xmas-h">Yes, they’re open <span>on Christmas Day.</span></h2>
              <p>Presents opened, turkey carved, someone asleep on the couch: Local Showcase is on at 7:30 pm, and so is every night of the break.</p>
              <a className="cc-stub" href={xmas.url} target="_blank" rel="noopener noreferrer" onClick={out('christmas-day')}>
                <span><small>Admit one</small><b>Christmas Day</b><small>Local Showcase · 7:30 pm</small></span>
                <strong>{xmas.price}</strong>
              </a>
            </div>
          </section>
        ) : null}

        {f.nye ? (
        <section className="cc-nye" aria-labelledby="nye-h">
          <span className="cc-confetti" aria-hidden="true" />
          <div className="cw-wrap cc-nye-in">
            <figure className="cc-nye-photo">
              <img src={f.nye!.image} alt={`Comedian ${f.nye!.headliner}`} width={640} height={800} loading="lazy" />
              <figcaption>Headliner<b>{f.nye!.headliner}</b></figcaption>
            </figure>
            <div>
              <p className="cc-eyebrow">December 31</p>
              <h2 id="nye-h">{f.nye!.title}</h2>
              <p className="cc-nye-line">{f.nye!.headlinerLine}</p>
              <ul className="cc-nye-opts">
                {f.nye!.options.map(o => (
                  <li key={o.name}>
                    <a href={o.url} target="_blank" rel="noopener noreferrer" onClick={out(`nye-${o.time.slice(-4).trim()}`)}>
                      <span className="cc-nye-time">{o.time}</span>
                      <b>{o.name}</b>
                      <span>{o.detail}</span>
                      <strong>{o.price}</strong>
                    </a>
                  </li>
                ))}
              </ul>
              {f.nye!.after ? <p className="cc-nye-after"><b>{f.nye!.after.title}.</b> {f.nye!.after.detail}</p> : null}
            </div>
          </div>
        </section>
        ) : null}

        <section className="cc-gifts" aria-labelledby="gifts-h">
          <div className="cw-wrap">
            <p className="cc-eyebrow"><Gift size={16} aria-hidden="true" /> Under the tree</p>
            <h2 id="gifts-h">Give a night out, <span>not another mug.</span></h2>
            <ul className="cc-offers">
              {f.offers.map((o, i) => (
                <li key={o.title} className={i === 0 ? 'is-lead' : undefined}>
                  <p className="cc-offer-price">{o.price}</p>
                  <h3>{o.title}</h3>
                  <p>{o.detail}</p>
                  {o.lead && f.leads
                    ? <button type="button" onClick={() => { trackFeatureLink(f, `offer-${i}`); setLeadAt(`offer-${i}`); }}>{o.cta} <ArrowUpRight size={16} aria-hidden="true" /></button>
                    : <a href={o.url} target="_blank" rel="noopener noreferrer" onClick={out(`offer-${i}`)}>{o.cta} <ArrowUpRight size={16} aria-hidden="true" /></a>}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="cc-visit" aria-labelledby="visit-h">
          <div className="cw-wrap cc-visit-in">
            <div>
              <p className="cc-eyebrow">Find the Cave</p>
              <h2 id="visit-h">{f.visit.address}</h2>
              <p>{f.visit.area}. {f.visit.hours}</p>
              <p className="cc-visit-acts">
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.visit.mapQuery)}`} target="_blank" rel="noopener noreferrer" onClick={out('directions')}><MapPin size={17} aria-hidden="true" /> Directions</a>
                <a href={`tel:${f.visit.phone.replace(/\D/g, '')}`} onClick={out('phone')}><Phone size={17} aria-hidden="true" /> {f.visit.phone}</a>
              </p>
              <ul className="cc-links">
                {f.links.map(l => <li key={l.id}><a href={l.url} target="_blank" rel="noopener noreferrer" onClick={out(l.id)}>{l.label} <ArrowUpRight size={15} aria-hidden="true" /></a></li>)}
              </ul>
            </div>
            <img className="cc-badge" src={f.brand.badge} alt="" width={388} height={388} loading="lazy" />
          </div>
          <div className="cw-wrap cc-fine">
            <p>{f.disclosure}</p>
            <p>Sources: {f.sources.map((s, i) => <span key={s.id}>{i ? ' · ' : ''}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.publisher}, {s.label}</a></span>)}</p>
            <nav className="cc-more" aria-label="More from CalgaryWatch">
              {profile ? <Link to={entityPath(profile)}>{profile.title} on CalgaryWatch Local</Link> : null}
              <Link to="/events">Everything on in Calgary this week</Link>
              <Link to="/date-night">Date night ideas</Link>
            </nav>
          </div>
        </section>
        {f.leads ? <LeadSheet f={f} open={leadAt !== null} at={leadAt ?? ''} onClose={() => setLeadAt(null)} context={leadOffer ? { title: leadOffer.title, price: leadOffer.price } : undefined} /> : null}
      </article>
    </SiteLayout>
  );
}
