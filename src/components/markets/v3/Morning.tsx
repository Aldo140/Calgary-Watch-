import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Baby, Car, Check, Dog, Navigation, Snowflake, Ticket, TrainFront, type LucideIcon } from 'lucide-react';
import type { MarketsCtx } from './useMarkets';
import type { Market } from '../../../types/discovery';
import { directionsUrl, isIndoor, nextOpen, season, statusLine, weekdayLong } from '../../../lib/marketDays';
import { entityPath } from '../../../lib/discovery';
import { pickWhenAt } from '../../../lib/eventPicks';
import { describeSky } from '../../../lib/weatherCodes';
import { SkyGlyph } from '../../home/WeekPlanner';
import { MorningHoodMap, MorningScene, MorningSky, MorningTote, type MorningMode, type MorningSkyKind, type PackId } from './assets/morning-art';
import '../../../styles/markets-v3/morning.css';

const listed = (m: Market) => [...m.tags, ...m.amenities];
const has = (m: Market, re: RegExp) => listed(m).find(t => re.test(t));

/** Each chip only matches on something the listing actually says, and quotes it back as the reason. */
const NEEDS: { id: MorningMode; label: string; Icon: LucideIcon; lead: string; why: (m: Market) => string | null }[] = [
  {
    id: 'cold', label: 'Cold day', Icon: Snowflake, lead: 'Listed as indoors or a food hall.',
    why: m => !(isIndoor(m) || has(m, /indoor/i)) || has(m, /outdoor/i) ? null : has(m, /food hall/i) ? 'Listed as a food hall' : 'Listed as indoors',
  },
  {
    id: 'dog', label: 'Bringing the dog', Icon: Dog, lead: 'Only markets whose listing says dogs are welcome. Many don’t say, so ask before you bring yours elsewhere.',
    why: m => m.petFriendly ? 'Listing says dogs are welcome' : null,
  },
  {
    id: 'nocar', label: 'No car', Icon: TrainFront, lead: 'Listings that spell out the CTrain or bus. Every other market has a transit route button too.',
    why: m => m.transit ?? null,
  },
  {
    id: 'parking', label: 'Free parking', Icon: Car, lead: 'Listings that mention free parking.',
    why: m => /free/i.test(m.parking ?? '') ? m.parking! : has(m, /free parking/i) ? 'Free parking is listed' : null,
  },
  {
    id: 'kids', label: 'Kids coming', Icon: Baby, lead: 'Listed as family friendly.',
    why: m => {
      if (!m.familyFriendly) return null;
      const extra = m.amenities.find(a => /kids|family/i.test(a));
      return extra ? `Family friendly, with ${extra.toLowerCase()} listed` : 'Listed as family friendly';
    },
  },
  {
    id: 'free', label: 'Free to get in', Icon: Ticket, lead: 'Listings that say admission is free.',
    why: m => has(m, /free admission|^free$/i) ? 'Free admission is listed' : null,
  },
];

const PACK: { id: PackId; label: string; note: string; only?: MorningMode }[] = [
  { id: 'cash', label: 'A bit of cash', note: 'Not every small stall takes cards.' },
  { id: 'coffee', label: 'Coffee first', note: 'Or find one once you’re there.' },
  { id: 'cooler', label: 'Cooler bag', note: 'For anything that should stay cold.' },
  { id: 'layers', label: 'Toque and mitts', note: 'Parking lots are colder than they look.' },
  { id: 'water', label: 'Water bottle', note: 'Handy with kids or on a warm day.' },
  { id: 'dogkit', label: 'Leash and bags', note: 'Water for the dog too.', only: 'dog' },
  { id: 'fare', label: 'Transit fare', note: 'Check Calgary Transit before you head out.', only: 'nocar' },
];

const transitUrl = (m: Market) => {
  const to = m.coordinates ? `${m.coordinates.lat},${m.coordinates.lng}` : [m.venue, m.address].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to)}&travelmode=transit`;
};

export function MarketsMorning({ ctx }: { ctx: MarketsCtx }) {
  const { everyMarket, occurrences, now, tick, days, weather, guide, weekendEvents, hoods, communities } = ctx;

  // The coming Saturday and Sunday (only what's left of it if the weekend has started).
  const weekend = useMemo(() => {
    const out: typeof days = [];
    for (const d of days) {
      const name = weekdayLong.format(d.date);
      if (name === 'Saturday' || name === 'Sunday') out.push(d);
      if (name === 'Sunday') break;
    }
    return out;
  }, [days]);

  const forecasts = weekend.map(d => d.forecast).filter(f => !!f).map(f => f!);
  const roughDay = weekend.find(d => d.sky?.rough);
  const wet = forecasts.some(f => describeSky(f.code).wet && (f.precipChance ?? 0) >= 50);
  const coldest = forecasts.length ? Math.min(...forecasts.map(f => f.max)) : null;
  const warmest = forecasts.length ? Math.max(...forecasts.map(f => f.max)) : null;
  const month = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Edmonton', month: 'numeric' }).format(now));
  const winter = month >= 11 || month <= 3;

  const kind: MorningSkyKind = !forecasts.length ? 'unknown'
    : forecasts.some(f => describeSky(f.code).icon === 'snow') ? 'snow'
    : wet ? 'rain'
    : coldest! <= -5 ? 'cold'
    : forecasts.every(f => f.code <= 2) ? 'sun' : 'cloud';

  const advice = !forecasts.length
    ? winter ? 'No forecast just now. It’s winter, so dress warm and give yourself extra time on the roads.' : 'No forecast just now. A light layer rarely hurts in Calgary.'
    : coldest! <= -15 ? 'Properly cold. Stick to indoor markets, plug in if you can and dress for the walk from the car.'
    : coldest! <= -5 ? 'Cold out. An indoor market is the comfortable pick, and mitts help when you’re carrying bags.'
    : wet ? kind === 'snow' ? 'Snow is likely. Leave a little early and wear boots with grip.' : 'Rain is likely. Bring a shell and keep paper bags covered.'
    : warmest! >= 22 ? 'Warm one. Bring water, a hat and a cooler bag for anything perishable.'
    : 'Nothing rough in the forecast. A good weekend to get out, maybe on foot.';

  const [picked, setPicked] = useState<MorningMode | null>(null);
  const mode: MorningMode = picked ?? (roughDay || winter ? 'cold' : 'parking');
  const need = NEEDS.find(n => n.id === mode)!;

  /** Matching markets with dates coming up; if there are none, non-holiday ones that match, flagged as undated. */
  const matches = useMemo(() => {
    const all = everyMarket
      .map(market => ({ market, why: need.why(market), next: nextOpen(market, occurrences, now) }))
      .filter(x => !!x.why);
    const dated = all.filter(x => x.next).sort((a, b) => Date.parse(a.next!.start) - Date.parse(b.next!.start));
    // A finished holiday market is no help; a seasonal or year-round one still is.
    return dated.length ? dated : all.filter(x => season(x.market) !== 'Holiday');
  }, [everyMarket, occurrences, now, need]);
  const [more, setMore] = useState(false);
  const shown = more ? matches : matches.slice(0, 3);
  const choose = (id: MorningMode) => { setPicked(id); setMore(false); };

  const [ticked, setTicked] = useState<PackId[]>([]);
  const packList = PACK.filter(p => !p.only || p.only === mode);
  const packed = ticked.filter(id => packList.some(p => p.id === id));
  const toggle = (id: PackId) => setTicked(t => (t.includes(id) ? t.filter(x => x !== id) : [...t, id]));

  const quadrants = [...new Set(hoods.map(h => h.quadrant.toUpperCase()))];

  return (
    <section className="mk3-morning" aria-labelledby="mk3-morning-title" data-mode={mode}>
      <div className="mk3m-wrap">
        <header className="mk3m-head">
          <h2 id="mk3-morning-title">Make a <mark>good morning</mark> of it.</h2>
          <p>Check the weekend, pick what matters to you, pack the bag and go.</p>
        </header>

        <div className="mk3m-weather" data-reveal>
          <div className="mk3m-weather-top">
            <h3>{weekend.length === 1 ? `${weekdayLong.format(weekend[0].date)}’s weather` : 'This weekend’s weather'}</h3>
            <MorningSky kind={kind} className="mk3m-sky" />
          </div>
          {forecasts.length ? (
            <ul className="mk3m-days">
              {weekend.map(d => d.sky ? (
                <li key={d.key}>
                  <b>{weekdayLong.format(d.date)}</b>
                  <span><SkyGlyph icon={d.sky.icon} size={22} /> <strong>{d.sky.max}°</strong> <small>low {d.sky.min}°</small></span>
                  <small>{d.sky.label}</small>
                </li>
              ) : null)}
            </ul>
          ) : weather.status === 'loading' ? <p className="mk3m-muted">Checking the forecast…</p> : null}
          <p className="mk3m-advice">{advice}</p>
          {roughDay && mode !== 'cold' ? <button type="button" className="mk3m-weather-btn" onClick={() => choose('cold')}>Show me indoor markets</button> : null}
        </div>

        <div className="mk3m-planner" data-reveal>
          <div className="mk3m-planner-head">
            <h3>What matters this time?</h3>
            <MorningScene mode={mode} className="mk3m-scene" />
          </div>
          <div className="mk3m-chips" role="group" aria-label="What matters this time">
            {NEEDS.map(({ id, label, Icon }) => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => choose(id)}>
                <Icon size={18} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
          <p className="mk3m-lead" aria-live="polite">
            <strong>{matches.length} {matches.length === 1 ? 'market' : 'markets'}.</strong> {need.lead}
          </p>
          {matches.length ? (
            <ul className="mk3m-results" key={mode}>
              {shown.map(({ market, why, next }, i) => (
                <li key={market.id} style={{ animationDelay: `${Math.min(i, 5) * 60}ms` }}>
                  <h4><Link to={entityPath(market)}>{market.title}</Link></h4>
                  <p className="mk3m-when">{next ? statusLine(next, tick) : 'No dates listed yet. Check with the organizer.'}</p>
                  <p className="mk3m-why"><Check size={16} aria-hidden="true" /> <span>{why}</span></p>
                  <div className="mk3m-actions">
                    <a className="is-go" href={mode === 'nocar' ? transitUrl(market) : directionsUrl(market)} target="_blank" rel="noopener noreferrer">
                      {mode === 'nocar' ? <TrainFront size={16} aria-hidden="true" /> : <Navigation size={16} aria-hidden="true" />}
                      {mode === 'nocar' ? 'Transit route' : 'Directions'}
                    </a>
                    <Link to={entityPath(market)}>Details <ArrowRight size={16} aria-hidden="true" /></Link>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="mk3m-none">No listing says that yet. Try another pick, or check with a market directly.</p>}
          {matches.length > 3 ? (
            <button type="button" className="mk3m-more" aria-expanded={more} onClick={() => setMore(v => !v)}>
              {more ? 'Show fewer' : `Show all ${matches.length}`}
            </button>
          ) : null}
        </div>

        <div className="mk3m-pack" data-reveal>
          <h3>Pack the bag</h3>
          <MorningTote packed={packed} total={packList.length} className="mk3m-tote" />
          <p className="mk3m-count" aria-live="polite">
            {packed.length === packList.length ? 'All set. Have a good one.' : `${packed.length} of ${packList.length} in the bag`}
          </p>
          <ul>
            {packList.map(p => (
              <li key={p.id}>
                <button type="button" aria-pressed={packed.includes(p.id)} onClick={() => toggle(p.id)}>
                  <i aria-hidden="true"><Check size={16} strokeWidth={3} /></i>
                  <span><b>{p.label}</b><small>{p.note}</small></span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="mk3m-around">
          <div className="mk3m-events" data-reveal>
            <h3>Pair it with something on</h3>
            {weekendEvents.length ? (
              <ul>
                {weekendEvents.map(e => (
                  <li key={e.id}>
                    <Link to={entityPath(e)}>
                      <time dateTime={e.start}>{pickWhenAt(e, now.getTime())}</time>
                      <b>{e.title}</b>
                      {e.pricing === 'free' ? <span>Free</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mk3m-muted">Nothing else listed for the weekend yet.</p>}
            <Link className="mk3m-link" to="/events/this-weekend">Everything this weekend <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>

          {guide ? (
            <div className="mk3m-guide" data-reveal>
              <h3><Link to={entityPath(guide)}>{guide.title}</Link></h3>
              <p>{guide.summary}</p>
              {guide.tips?.length ? <ul>{guide.tips.slice(0, 2).map(t => <li key={t}>{t}</li>)}</ul> : null}
              <Link className="mk3m-link" to={entityPath(guide)}>Read the guide <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          ) : null}

          {hoods.length || communities.length ? (
            <div className="mk3m-hoods" data-reveal>
              <MorningHoodMap quadrants={quadrants} className="mk3m-map" />
              <div>
                <h3>Know the neighbourhood</h3>
                {hoods.length ? (
                  <p className="mk3m-pills">{hoods.map(h => <Link key={h.id} to={entityPath(h)}>{h.title} <small>{h.quadrant}</small></Link>)}</p>
                ) : null}
                {communities.length ? (
                  <>
                    <p className="mk3m-muted">Heading somewhere new? See what neighbours have been reporting to 311 around the market.</p>
                    <p className="mk3m-pills is-plain">{communities.map(c => <Link key={c.slug} to={`/check-your-community/${c.slug}`}>{c.name} <ArrowUpRight size={14} aria-hidden="true" /></Link>)}</p>
                  </>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
