import { useState, type MouseEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUpRight, Beer, Car, Clock, Flame, Gift, Heart, MapPin, Shield, Mic2, Moon, Phone, Smile, Sun, Target, Trophy, Truck, Users, UtensilsCrossed, Circle, Wine, Bike, Gauge, Mail } from 'lucide-react';
import { SiteLayout } from '../site/SiteLayout';
import { entityPath } from '../../lib/discovery';
import { trackFeatureLink } from '../../lib/features';
import type { Feature, PubFeature as PubData } from '../../content/features';
import type { DiscoveryEntity } from '../../types/discovery';
import LeadSheet from './LeadSheet';
import { NudgePill, useFeatureNudge, useNow } from './LiveNudge';
import { PerkBand } from './PerkPass';
import { activePerk } from '../../lib/featureClock';
import '../../styles/feature-pub.css';

const PERK_ICONS = [Car, Target, Circle, Trophy, Moon, Smile];
const ICONS = { car: Car, target: Target, circle: Circle, trophy: Trophy, moon: Moon, smile: Smile, wine: Wine, gift: Gift, users: Users, utensils: UtensilsCrossed, beer: Beer, sun: Sun, shield: Shield, flame: Flame, heart: Heart, bike: Bike, gauge: Gauge };

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Calgary's day of the week, so "Tonight" is right for readers anywhere. */
function todayInCalgary(now = new Date()): string {
  try { return new Intl.DateTimeFormat('en-CA', { weekday: 'long', timeZone: 'America/Edmonton' }).format(now); } catch { return DAYS[now.getDay()]; }
}

/** A paid neighbourhood pub Feature: the week's deals on a chalkboard, the big night, what's new on the menu. */
export default function PubFeature({ f, pub, profile }: { f: Feature; pub: PubData; profile?: DiscoveryEntity }) {
  const out = (id: string) => () => trackFeatureLink(f, id);
  const today = todayInCalgary();
  const tonight = pub.deals.find(d => d.day === today);
  const c = pub.copy ?? {};
  const NightIcon = c.nightIcon === 'glass' ? Wine : c.nightIcon === 'flame' ? Flame : c.nightIcon === 'bike' ? Bike : Mic2;
  const phone = f.visit.phone.replace(/\D/g, '');
  const email = f.links.find(l => l.id === 'email');
  // With a lead form, the main call to action opens it instead of leaving the page.
  const [leadAt, setLeadAt] = useState<string | null>(null);
  const live = useFeatureNudge(f, true);
  const now = useNow();
  const [params] = useSearchParams();
  const preview = params.get('preview') === 'perk';
  const perk = now != null ? activePerk(f, now, preview) : undefined;
  const order = (id: string) => (e: MouseEvent) => {
    if (f.leads) { e.preventDefault(); setLeadAt(id); }
    trackFeatureLink(f, id);
  };

  return (
    <SiteLayout>
      <article className={pub.theme && pub.theme !== 'pub' ? `cp cp--${pub.theme}` : 'cp'}>
        <header className="cp-hero">
          <img className="cp-hero-img" src={pub.hero.image} alt={pub.hero.alt} width={1600} height={728} fetchPriority="high" />
          <div className="cw-wrap cp-hero-in">
            <p className="cp-label"><span>{f.label}</span><span>{f.season}</span></p>
            {live ? (
              <a className="cp-live" href={pub.order.url} target="_blank" rel="noopener noreferrer" onClick={order('live-pill')} aria-live="polite">
                <NudgePill n={live.n} when={live.when} />
              </a>
            ) : null}
            <img className="cp-logo" src={f.brand.logo} alt={f.brand.logoAlt} width={140} height={140} />
            <p className="cp-kicker">{f.hero.kicker}</p>
            <h1>{pub.hero.title} <span>{pub.hero.titleAccent}</span></h1>
            <p className="cp-dek">{f.dek}</p>
            <div className="cp-ctas">
              <a className="cp-btn is-hot" href="#deals">{c.dealsCta ?? 'This week’s deals'} <ArrowDown size={18} aria-hidden="true" /></a>
              <a className="cp-btn" href={pub.order.url} target="_blank" rel="noopener noreferrer" onClick={order('hero-order')}>{pub.theme === 'ride' ? <Bike size={18} aria-hidden="true" /> : <UtensilsCrossed size={18} aria-hidden="true" />} {pub.order.label}</a>
            </div>
            <ul className="cp-facts" aria-label={`About ${f.name}`}>
              {pub.facts.map(x => <li key={x.small}><b>{x.big}</b><span>{x.small}</span></li>)}
            </ul>
          </div>
        </header>

        {perk ? <PerkBand f={f} perk={perk} preview={preview && !perk.live} /> : null}

        <section id="deals" className="cp-board" aria-labelledby="deals-h">
          <div className="cw-wrap">
            <div className="cp-slate">
              <p className="cp-eyebrow">{c.dealsEyebrow ?? 'Daily deals'}</p>
              <h2 id="deals-h">{c.dealsTitle ?? 'Every day’s'} <span>{c.dealsAccent ?? 'a deal.'}</span></h2>
              {tonight && pub.clock?.kind !== 'classes' ? <p className="cp-tonight"><b>{c.todayLabel ?? 'Today'}, {tonight.day}:</b> {tonight.deal}{live?.n.tone === 'live' ? <span className="cp-tonight-when"> · {live.when}</span> : null}</p> : null}
              {pub.clock?.kind === 'classes' && live ? <p className="cp-tonight"><b>{live.n.label}:</b> {live.n.line.split(' · ')[0]}, {live.when}</p> : null}
              <ol className="cp-days">
                {pub.deals.map(d => (
                  <li key={d.day} className={d.day === today ? 'is-today' : undefined}>
                    <span className="cp-day">{d.day}</span>
                    <span className="cp-dots" aria-hidden="true" />
                    <span className="cp-deal">{d.deal}</span>
                  </li>
                ))}
              </ol>
              <p className="cp-note">{c.dealsNote ?? 'Deals as the pub posts them. Dine in or take out; ask your server for details.'}</p>
            </div>
          </div>
        </section>

        <section className="cp-night" aria-labelledby="night-h">
          <div className="cw-wrap cp-night-in">
            <div className="cp-night-photos">
              <figure className="cp-night-photo">
                <img src={pub.night.image} alt={pub.night.alt} width={960} height={1200} loading="lazy" />
                {pub.night.image2 ? null : <figcaption>pick your song</figcaption>}
              </figure>
              {pub.night.image2 ? (
                <figure className="cp-night-photo is-second">
                  <img src={pub.night.image2.src} alt={pub.night.image2.alt} width={1200} height={900} loading="lazy" />
                  <figcaption>{pub.night.image2.caption}</figcaption>
                </figure>
              ) : null}
            </div>
            <div>
              <p className="cp-eyebrow"><NightIcon size={16} aria-hidden="true" /> {pub.night.eyebrow}</p>
              <h2 id="night-h">{pub.night.title} <span>{pub.night.titleAccent}</span></h2>
              <p>{pub.night.detail}</p>
              <p className="cp-stamp">{pub.night.when}</p>
              {pub.night.dates?.length ? (
                <div className="cp-dates">
                  <ul aria-label={c.datesLabel ?? 'Karaoke dates'}>
                    {pub.night.dates.map(d => <li key={d}>{d}</li>)}
                  </ul>
                  {pub.night.datesNote ? <p>{pub.night.datesNote}</p> : null}
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {pub.quote ? (
          <section className="cp-quote" aria-label={`In ${pub.quote.by}’s words`}>
            <div className="cw-wrap">
              <blockquote>
                <p>{pub.quote.text}</p>
                <footer>{pub.quote.by}</footer>
              </blockquote>
              {pub.quote.voices?.length ? (
                <ul className="cp-voices">
                  {pub.quote.voices.map(v => <li key={v.by}><p>“{v.text}”</p><span>{v.by}</span></li>)}
                </ul>
              ) : null}
            </div>
          </section>
        ) : null}

        {pub.climb ? <Climb climb={pub.climb} /> : null}

        {pub.perks?.length ? (
          <section className="cp-perks" aria-labelledby="perks-h">
            <div className="cw-wrap">
              <p className="cp-eyebrow">{c.perksEyebrow ?? 'Good to know'}</p>
              <h2 id="perks-h">{c.perksTitle ?? 'More than'} <span>{c.perksAccent ?? 'a pub night.'}</span></h2>
              <ul className="cp-perk-grid">
                {pub.perks.map((p, i) => {
                  const Icon = pub.perkIcons?.[i] ? ICONS[pub.perkIcons[i]] : PERK_ICONS[i % PERK_ICONS.length];
                  return <li key={p.title}><Icon size={26} aria-hidden="true" /><h3>{p.title}</h3><p>{p.detail}</p></li>;
                })}
              </ul>
            </div>
          </section>
        ) : null}

        <section className="cp-menu" aria-labelledby="menu-h">
          <div className="cw-wrap">
            <p className="cp-eyebrow">{c.menuEyebrow ?? 'New on the menu'}</p>
            <h2 id="menu-h">{c.menuTitle ?? 'Something new'} <span>{c.menuAccent ?? 'to try in January.'}</span></h2>
            <ul className="cp-dishes">
              {pub.menu.map((m, i) => (
                <li key={m.title}><span className="cp-num">{String(i + 1).padStart(2, '0')}</span>{m.price ? <b className="cp-price">{m.price}</b> : null}<h3>{m.title}</h3><p>{m.detail}</p></li>
              ))}
            </ul>
            {pub.gallery?.length ? (
              <ul className="cp-gallery">
                {pub.gallery.map(g => <li key={g.src}><img src={g.src} alt={g.alt} width={640} height={800} loading="lazy" /><span>{g.caption}</span></li>)}
              </ul>
            ) : null}
            <p className="cp-menu-note">{pub.menuNote}</p>
            {pub.delivery?.length ? (
              <div className="cp-delivery">
                <p className="cp-eyebrow"><Truck size={16} aria-hidden="true" /> Delivers near you</p>
                <ul aria-label="Neighbourhoods the pub delivers to">{pub.delivery.map(n => <li key={n}>{n}</li>)}</ul>
              </div>
            ) : null}
            <a className="cp-btn is-hot" href={pub.order.url} target="_blank" rel="noopener noreferrer" onClick={order('menu-order')}>{pub.order.label} <ArrowUpRight size={18} aria-hidden="true" /></a>
          </div>
        </section>

        <section className="cp-visit" aria-labelledby="visit-h">
          <div className="cw-wrap cp-visit-in">
            <div>
              <p className="cp-eyebrow">{c.visitEyebrow ?? 'Find the pub'}</p>
              <h2 id="visit-h">{f.visit.address}</h2>
              <p><Clock size={16} aria-hidden="true" /> {f.visit.hours} {f.visit.area}.</p>
              <p className="cp-visit-acts">
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.visit.mapQuery)}`} target="_blank" rel="noopener noreferrer" onClick={out('directions')}><MapPin size={17} aria-hidden="true" /> Directions</a>
                {phone ? <a href={`tel:${phone}`} onClick={out('phone')}><Phone size={17} aria-hidden="true" /> {f.visit.phone}</a> : null}
              </p>
              <ul className="cp-links">
                {f.links.map(l => <li key={l.id}><a href={l.url} target="_blank" rel="noopener noreferrer" onClick={l.id === 'tickets' ? order(l.id) : out(l.id)}>{l.label} <ArrowUpRight size={15} aria-hidden="true" /></a></li>)}
              </ul>
            </div>
            <img className="cp-badge" src={f.brand.badge} alt="" width={260} height={260} loading="lazy" />
          </div>
          <div className="cw-wrap cp-fine">
            <p>{f.disclosure}</p>
            <p>Sources: {f.sources.map((s, i) => <span key={s.id}>{i ? ' · ' : ''}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.publisher}, {s.label}</a></span>)}</p>
            <nav className="cp-more" aria-label="More from CalgaryWatch">
              {profile ? <Link to={entityPath(profile)}>{profile.title} on CalgaryWatch Local</Link> : null}
              <Link to="/events">Everything on in Calgary this week</Link>
              <Link to="/date-night">Date night ideas</Link>
            </nav>
          </div>
        </section>
        <nav className="cp-dock" aria-label={`Quick actions for ${f.name}`}>
          <a href={pub.order.url} target="_blank" rel="noopener noreferrer" onClick={order('dock-order')}>{pub.theme === 'ride' ? <Bike size={18} aria-hidden="true" /> : <UtensilsCrossed size={18} aria-hidden="true" />} {c.dockOrder ?? 'Order'}</a>
          {phone ? <a href={`tel:${phone}`} onClick={out('dock-phone')}><Phone size={18} aria-hidden="true" /> Call</a>
            : email ? <a href={email.url} onClick={out('dock-email')}><Mail size={18} aria-hidden="true" /> Email</a> : null}
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.visit.mapQuery)}`} target="_blank" rel="noopener noreferrer" onClick={out('dock-directions')}><MapPin size={18} aria-hidden="true" /> Directions</a>
        </nav>
        {f.leads ? <LeadSheet f={f} open={leadAt !== null} at={leadAt ?? ''} onClose={() => setLeadAt(null)} /> : null}
      </article>
    </SiteLayout>
  );
}

/** A course profile drawn from the business's own grade numbers (e.g. "+5/7/9% hills with -5% downhills"). */
function Climb({ climb }: { climb: NonNullable<PubData['climb']> }) {
  const W = 1000, H = 260, pad = 24;
  const total = climb.grades.reduce((a, g) => a + g.km, 0);
  let x = 0, y = 0, minY = 0, maxY = 0;
  const pts: [number, number][] = [[0, 0]];
  for (const g of climb.grades) { x += g.km; y += g.km * 1000 * g.pct / 100; pts.push([x, y]); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const sx = (k: number) => pad + (k / total) * (W - pad * 2);
  const sy = (m: number) => H - pad - ((m - minY) / (maxY - minY || 1)) * (H - pad * 2 - 40);
  const line = pts.map(([k, m], i) => `${i ? 'L' : 'M'}${sx(k).toFixed(1)} ${sy(m).toFixed(1)}`).join(' ');
  const area = `${line} L${sx(total).toFixed(1)} ${H} L${sx(0).toFixed(1)} ${H} Z`;
  return (
    <section className="cp-climb" aria-labelledby="climb-h">
      <div className="cw-wrap">
        <div className="cp-climb-head">
          <div>
            <p className="cp-eyebrow"><Gauge size={16} aria-hidden="true" /> {climb.eyebrow}</p>
            <h2 id="climb-h">{climb.title} <span>{climb.titleAccent}</span></h2>
            <p className="cp-climb-detail">{climb.detail}</p>
          </div>
          {climb.image ? <img className="cp-climb-img" src={climb.image.src} alt={climb.image.alt} width={1000} height={750} loading="lazy" /> : null}
        </div>
        <figure className="cp-profile">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Course profile: ${climb.grades.map(g => `${g.pct > 0 ? '+' : ''}${g.pct}%`).join(', ')}`}>
            <defs>
              <linearGradient id="cp-climb-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity=".55" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={area} fill="url(#cp-climb-fill)" />
            <path className="cp-profile-line" d={line} fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" pathLength={1} />
            {climb.grades.map((g, i) => {
              const [k0, m0] = pts[i]; const [k1, m1] = pts[i + 1];
              const cx = sx((k0 + k1) / 2), cy = Math.min(sy(m0), sy(m1)) - 16;
              return <text key={i} x={cx} y={cy} textAnchor="middle" className={g.pct > 0 ? 'is-up' : 'is-down'}>{g.pct > 0 ? '+' : ''}{g.pct}%</text>;
            })}
          </svg>
          <figcaption>{climb.note}</figcaption>
        </figure>
        <ul className="cp-climb-stats">
          {climb.stats.map(st => <li key={st.small}><b>{st.big}</b><span>{st.small}</span></li>)}
        </ul>
      </div>
    </section>
  );
}
