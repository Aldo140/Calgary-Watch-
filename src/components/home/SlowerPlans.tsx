import { Envelope } from './WhatsHere';
import { useAuth } from '../FirebaseProvider';
import { usePlansProfile } from '../../lib/plans';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, MapPin } from 'lucide-react';
import type { Business, DiscoveryEntity, Guide } from '../../types/discovery';
import { entityPath } from '../../lib/discovery';
import { SavePick, useCityPlan } from './CityPlan';
import { Scribble } from './HomeYours';

const features = [
  { slug: 'higher-ground-cafe-kensington', area: 'Kensington', id: 'kensington', alt: 'Kensington storefront', credit: 'Higher Ground Café', ext: 'jpg', mark: 'png', text: 'A stop on 10th Street for organic coffee, comfort food and a catch-up with friends.' },
  { slug: 'theatre-calgary', area: 'Downtown', id: 'downtown', alt: 'Max Bell Theatre', credit: 'Jeff Yee · Theatre Calgary', ext: 'jpg', mark: 'png', text: 'See a play at the Max Bell Theatre, just off Olympic Plaza.' },
  { slug: 'lukes-drug-mart-bridgeland', area: 'Bridgeland', id: 'bridgeland', alt: 'Bridgeland archive', credit: 'Lukes Drug Mart', ext: 'webp', mark: 'webp', text: 'An independent pharmacy where you can browse vinyl, grab an espresso and try the soft serve.' },
];

function LocalPlaces({ places }: { places: Business[] }) {
  const { area } = useCityPlan();
  const [selected, select] = useState(() => {
    try { return sessionStorage.getItem('cw-home-spotlight') || ''; } catch { return ''; }
  });
  const choices = features.flatMap(f => {
    const place = places.find(p => p.slug === f.slug);
    return place ? [{ ...f, place }] : [];
  });
  const entry = choices.find(f => f.area === selected || (!selected && area.startsWith(f.area))) ?? choices[0];
  if (!entry) return null;
  const { place, id } = entry;
  const title = place.title.split(' — ')[0];
  const src = '/images/city-home/' + id;
  return (
    <section id="local">
      <div className="city-line"><span>Neighbourhood spotlight</span><Link to="/local">All local <ArrowUpRight size={15}/></Link></div>
      <h2>Calgary <Scribble>locals.</Scribble></h2>
      <div className="city-tabs" aria-label="Choose a neighbourhood" role="group">
        {choices.map(c => <button key={c.id} aria-pressed={entry.id === c.id} onClick={() => { select(c.area); try { sessionStorage.setItem("cw-home-spotlight", c.area); } catch { /* in-memory only */ } }}>{c.area}</button>)}
      </div>
      <article key={id} className="city-place" aria-live="polite">
        <figure>
          <img loading="lazy" src={src+'.'+entry.ext} alt={entry.alt}/>
          <img loading="lazy" src={src+'-mark.'+entry.mark} alt=""/>
          <figcaption>{entry.alt} · {entry.credit}</figcaption>
        </figure>
        <div>
          <div className="city-line"><span>{entry.area}{place.partner && ' · Sponsored'}</span>
            <SavePick item={{ title, to: entityPath(place), note: entry.area }}/></div>
          <h3>{title}</h3><p>{entry.text}</p>
          <small><MapPin size={15}/>{place.address}</small>
          <div className="city-line">
            <Link to={entityPath(place)} className="city-button">View place <ArrowRight size={18}/></Link>
            <img loading="lazy" width="92" height="92" src={src+'.svg'} alt=""/>
          </div>
        </div>
      </article>
    </section>
  );
}

export function SlowerPlans({ entities }: { entities: readonly DiscoveryEntity[] }) {
  const { area } = useCityPlan();
  const guides = entities.filter((e): e is Guide => e.kind === 'guide');
  const places = entities.filter((e): e is Business => e.kind === 'business');
  const lead = guides.find(g => g.slug === 'a-day-along-the-bow-river') ?? guides[0];
  return <>
    <LocalPlaces key={area} places={places}/>
    {lead && <section id="guides">
      <div className="city-line"><span>Self-guided days</span><Link to="/guides">All guides <ArrowUpRight size={15}/></Link></div>
      <h2>For a <Scribble>slower day.</Scribble></h2>
      <div className="city-guides">
        <Link className="city-cover" to={entityPath(lead)}>
          <img src="/images/photo/calgary4.webp" loading="lazy" alt=""/>
          <strong>{lead.title}</strong><ArrowRight/>
        </Link>
        <div>
          {guides.filter(g => g !== lead).slice(0, 3).map(g => <div className="city-saved" key={g.id}>
            <Link to={entityPath(g)}><strong>{g.title}</strong><small>{g.summary}</small></Link>
            <SavePick item={{title:g.title, to:entityPath(g), note:'Self-guided day'}}/>
          </div>)}
          <Link to="/neighbourhoods" className="h-link">Explore neighbourhoods <ArrowUpRight size={16}/></Link>
        </div>
      </div>
    </section>}
  </>;
}

export function MondayDigest() {
  const { user } = useAuth();
  const profile = usePlansProfile(user?.uid);
  const [thursday, select] = useState(false);
  return (
    <section className="h-digest" aria-labelledby="h-digest-title">
      <figure><img src="/images/illustration/calgarywatch-brief-v1.webp" alt="" loading="lazy" width="1280" height="853"/>
        <Envelope day={thursday ? "THU" : "MON"}/></figure>
      <div>
        <p className="h-eyebrow">Two free emails</p>
        <h2 id="h-digest-title">Monday for your block. Thursday for your weekend.</h2>
        <div className="city-tabs" role="group" aria-label="Email preview">
          <button aria-pressed={!thursday} onClick={() => select(false)}>Monday</button>
          <button aria-pressed={thursday} onClick={() => select(true)}>Thursday</button>
        </div>
        <p aria-live="polite">{thursday ? 'Up to eight events that fit your interests, nearest first.' : 'What was reported within a 15-minute walk, 3 km and 10 km of home.'}</p>
        {profile && <p>Monday {profile.weeklyDigestOptIn ? "on" : "off"} · Thursday {profile.eventsDigestOptIn ? "on" : "off"}</p>}
        <Link className="h-btn" to={'/plans?email=' + (thursday ? 'thursday' : 'monday') + '#emails'}>{user ? "Manage your emails" : "Choose your emails"} <ArrowUpRight size={18}/></Link>
      </div>
    </section>
  );
}
