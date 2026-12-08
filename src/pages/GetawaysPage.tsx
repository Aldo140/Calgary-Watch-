import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Info, Mail, MapPin, Route, Sparkles } from 'lucide-react';
import { SiteLayout } from '../components/site/SiteLayout';
import { GETAWAY_MOODS, type GetawayMood, type GetawayTrip } from '../content/getaways';
import { activeGetawayFeatured, driveLabel, getawayListings, liveTrips, tripsForMood } from '../lib/getaways';
import '../styles/getaways.css';

type Filter = GetawayMood | 'All' | 'Under 2 hours';
const FILTERS: Filter[] = ['All', 'Under 2 hours', ...GETAWAY_MOODS];
const CONTACT = 'aldo@calgarywatch.ca';

/** Night drive west: skyline, the road, three ranges and a green highway sign. */
function NightDrive({ trips }: { trips: GetawayTrip[] }) {
  const sign = [...trips].filter(t => ['banff', 'golden', 'fernie'].includes(t.slug)).sort((a, b) => a.km - b.km);
  return (
    <svg className="ga-art" viewBox="0 0 420 340" role="img" aria-label="A road from the Calgary skyline into the mountains, under a green highway sign">
      <defs>
        <linearGradient id="ga-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0b1b3d" /><stop offset=".7" stopColor="#123a5c" /><stop offset="1" stopColor="#1f5a6e" /></linearGradient>
        <linearGradient id="ga-aurora" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#00e0b0" stopOpacity="0" /><stop offset=".45" stopColor="#00e0b0" stopOpacity=".55" /><stop offset="1" stopColor="#7cf2ff" stopOpacity="0" /></linearGradient>
        <radialGradient id="ga-beam" cx="0" cy=".5" r="1"><stop offset="0" stopColor="#fff5cc" stopOpacity=".55" /><stop offset="1" stopColor="#fff5cc" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="420" height="340" rx="28" fill="url(#ga-sky)" />
      <path className="ga-aurora" d="M-10,96C70,40 150,120 230,70S370,40 430,82L430,120C360,84 300,110 230,112S80,80 -10,136Z" fill="url(#ga-aurora)" />
      {[[30, 34], [96, 22], [176, 40], [262, 24], [330, 52], [392, 30], [60, 70], [300, 90]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.4 : 2.1} className="ga-star" style={{ animationDelay: `${i * .4}s` }} />)}
      <path className="ga-range-far" d="M0,210L46,150L74,176L120,112L160,168L196,128L238,182L282,118L318,160L356,104L420,176V340H0Z" />
      <path className="ga-snow" d="M120,112L106,132L116,128L124,136L132,126ZM282,118L268,140L280,134L288,142L296,132ZM356,104L342,124L354,120L362,128L370,118Z" />
      <path className="ga-range-mid" d="M0,240L60,186L96,214L150,170L204,226L250,184L300,232L352,190L420,238V340H0Z" />
      <path className="ga-range-near" d="M0,300L40,262L84,286L140,252L200,296L420,268V340H0Z" />
      {[[22, 300], [52, 290], [356, 286], [384, 292], [404, 282]].map(([x, y], i) => <path key={i} className="ga-pine" d={`M${x},${y - 26}L${x - 9},${y}H${x + 9}Z`} />)}
      <g className="ga-city">
        <path d="M8,330V300H22V286H36V306H46V272H62V296H72V282H86V330Z" />
        <path className="ga-tower" d="M100,330V268" />
        <path className="ga-tower-pod" d="M92,268H108L105,258H95Z" />
        <path className="ga-tower" d="M100,258V246" />
        {[[14, 308], [28, 294], [28, 304], [50, 280], [54, 292], [66, 300], [76, 290], [78, 306], [40, 314]].map(([x, y], i) => <rect key={i} x={x} y={y} width="3.5" height="3.5" className="ga-window" />)}
      </g>
      <path className="ga-road" d="M96,340C150,318 210,312 236,290S262,256 300,246" />
      <path className="ga-road-line" d="M96,340C150,318 210,312 236,290S262,256 300,246" />
      <g className="ga-car">
        <path d="M-9,-4H9L11,3H-11Z" />
        <path d="M10,-3L40,-12V12L10,3Z" fill="url(#ga-beam)" className="ga-beam" />
      </g>
      <g className="ga-sign" transform="translate(222 150) rotate(-3)">
        <path className="ga-post" d="M24,96V150M128,96V150" />
        <rect x="0" y="0" width="152" height="100" rx="10" className="ga-sign-face" />
        <rect x="5" y="5" width="142" height="90" rx="7" className="ga-sign-rule" />
        {sign.map((t, i) => (
          <g key={t.slug}>
            <text x="16" y={32 + i * 26}>{t.place.toUpperCase()}</text>
            <text x="136" y={32 + i * 26} textAnchor="end">{t.km}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

function TripCard({ trip, index }: { trip: GetawayTrip; index: number }) {
  return (
    <li className="ga-trip" id={`trip-${trip.slug}`} style={{ ['--t' as string]: trip.tone }}>
      <header className="ga-sign-head">
        <span className="ga-shield" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
        <span className="ga-sign-name"><h3>{trip.place}</h3><small>{trip.area}</small></span>
        <span className="ga-sign-dist"><b>{trip.km}</b><small>km</small></span>
      </header>
      <div className="ga-trip-body">
        <p className="ga-drive"><Route size={14} aria-hidden="true" /> About {driveLabel(trip.minutes)} · {trip.route}</p>
        <p className="ga-hook">{trip.hook}</p>
        <p className="ga-why">{trip.body}</p>
        {trip.things.length ? (
          <ul className="ga-things">
            {trip.things.map(x => (
              <li key={x.title}>
                <a href={x.url} target="_blank" rel="noopener noreferrer">
                  <span className="ga-thing-top"><b>{x.title}</b>{x.when ? <em>{x.when}</em> : null}</span>
                  <span>{x.detail}</span>
                  <ArrowUpRight size={15} aria-hidden="true" className="ga-ext" />
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        {trip.tip ? <p className="ga-tip"><Sparkles size={15} aria-hidden="true" /> {trip.tip.text}</p> : null}
        {trip.heads ? <p className="ga-heads"><Info size={14} aria-hidden="true" /> {trip.heads}</p> : null}
        <p className="ga-moods">{trip.moods.map(m => <span key={m}>{m}</span>)}</p>
        <p className="ga-src">Checked with: {trip.sources.map((s, i) => <span key={s.url}>{i ? ' · ' : ''}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></span>)}</p>
      </div>
    </li>
  );
}

/**
 * /getaways: Getaways from Calgary. Winter trips within a few hours' drive,
 * from official sources, plus labelled Featured partners and free listings
 * for out-of-town businesses once they say yes.
 */
export default function GetawaysPage() {
  const now = new Date();
  const trips = useMemo(() => liveTrips(now), []); // eslint-disable-line react-hooks/exhaustive-deps
  const featured = useMemo(() => activeGetawayFeatured(now), []); // eslint-disable-line react-hooks/exhaustive-deps
  const listings = getawayListings();
  const [filter, setFilter] = useState<Filter>('All');
  const shown = tripsForMood(trips, filter);
  const maxMin = Math.max(...trips.map(t => t.minutes));

  return (
    <SiteLayout>
      <div className="ga">
        <section className="ga-hero" aria-labelledby="ga-title">
          <div className="cw-wrap ga-hero-grid">
            <div className="ga-hero-copy">
              <p className="ga-kicker">Getaways from Calgary · Winter 2027</p>
              <h1 id="ga-title">Get out of <mark>Calgary.</mark></h1>
              <p className="ga-lead">Hot pools, ski hills, ice carving and a lit-up Japanese garden, all within a day’s drive. Every opening time and date below is checked with the place’s own website, and the trips are ours, never paid for.</p>
              <div className="ga-jump">
                <a href="#ga-trips">See the trips</a>
                <a href="#ga-ruler">How far is it?</a>
                <a href="#ga-road">Before you drive</a>
              </div>
            </div>
            <NightDrive trips={trips} />
          </div>
        </section>

        <section className="cw-wrap ga-sec" id="ga-ruler" aria-labelledby="ga-ruler-title">
          <div className="ga-head">
            <h2 id="ga-ruler-title">From downtown, <mark>by the clock.</mark></h2>
            <p>Rough drive times in good conditions. Winter roads can double them, so check 511 Alberta or DriveBC first.</p>
          </div>
          <div className="ga-ruler-scroll">
            <ol className="ga-ruler">
              <li className="ga-stop ga-stop-home" style={{ ['--x' as string]: '0%' }}><span><b>Calgary</b><small>0 km</small></span></li>
              {trips.map((t, i) => (
                <li key={t.slug} className={`ga-stop ga-row-${i % 3}`} style={{ ['--x' as string]: `${(t.minutes / maxMin) * 100}%`, ['--t' as string]: t.tone }}>
                  <a href={`#trip-${t.slug}`} onClick={() => setFilter('All')}><b>{t.place}</b><small>{driveLabel(t.minutes)}</small></a>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {featured.length ? (
          <section className="cw-wrap ga-sec" aria-labelledby="ga-feat-title">
            <div className="ga-head">
              <h2 id="ga-feat-title">Featured <mark>getaways.</mark></h2>
              <p>Paid placements from businesses outside Calgary, labelled as such. Facts come from their own websites.</p>
            </div>
            <ul className="ga-feat">
              {featured.map(f => (
                <li key={f.featureSlug}>
                  <Link to={`/feature/${f.featureSlug}`}>
                    {f.image ? <img src={f.image.src} alt={f.image.alt} loading="lazy" /> : null}
                    <span className="ga-feat-label">Featured partner</span>
                    <h3>{f.name}</h3>
                    <span className="ga-feat-town"><MapPin size={14} aria-hidden="true" /> {f.town}</span>
                    <p>{f.line}</p>
                    <span className="ga-go">See the feature <ArrowUpRight size={15} aria-hidden="true" /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="cw-wrap ga-sec" id="ga-trips" aria-labelledby="ga-trips-title">
          <div className="ga-head">
            <h2 id="ga-trips-title">The trips, <mark>nearest first.</mark></h2>
            <p>Pick a mood. Dated events drop off this page by themselves once they’re over.</p>
          </div>
          <div className="ga-filters" role="group" aria-label="Filter trips">
            {FILTERS.filter(f => f === 'All' || tripsForMood(trips, f).length).map(f => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
            ))}
          </div>
          <ol className="ga-trips">{shown.map(t => <TripCard key={t.slug} trip={t} index={trips.indexOf(t)} />)}</ol>
        </section>

        {listings.length ? (
          <section className="cw-wrap ga-sec" id="ga-places" aria-labelledby="ga-places-title">
            <div className="ga-head">
              <h2 id="ga-places-title">Places that <mark>welcome Calgarians.</mark></h2>
              <p>Free listings from businesses in getaway towns. Each line is from their own website.</p>
            </div>
            <ul className="ga-places">
              {listings.map(l => (
                <li key={l.name}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer">
                    <span className="ga-place-kind">{l.kind}</span>
                    <b>{l.name}</b>
                    <small><MapPin size={13} aria-hidden="true" /> {l.town}</small>
                    <span>{l.line}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="cw-wrap ga-sec" id="ga-road" aria-labelledby="ga-road-title">
          <div className="ga-head">
            <h2 id="ga-road-title">Before you <mark>drive.</mark></h2>
            <p>Three things that catch Calgarians out every winter.</p>
          </div>
          <ul className="ga-road-notes">
            <li>
              <b>Park passes</b>
              <p>Stopping in Banff, Yoho or Kootenay national parks needs a Parks Canada pass. Kananaskis Country has its own Conservation Pass.</p>
              <a href="https://parks.canada.ca/voyage-travel/admission" target="_blank" rel="noopener noreferrer">Parks Canada admission <ArrowUpRight size={14} aria-hidden="true" /></a>
            </li>
            <li>
              <b>BC winter tires</b>
              <p>Most BC highways need winter tires or chains from October 1 to March 31, and to April 30 on many mountain passes.</p>
              <a href="https://www.drivebc.ca/" target="_blank" rel="noopener noreferrer">DriveBC <ArrowUpRight size={14} aria-hidden="true" /></a>
            </li>
            <li>
              <b>Road reports</b>
              <p>Check closures and conditions the morning you leave. The Trans-Canada through the mountains can close for avalanche control.</p>
              <a href="https://511.alberta.ca/" target="_blank" rel="noopener noreferrer">511 Alberta <ArrowUpRight size={14} aria-hidden="true" /></a>
            </li>
          </ul>
        </section>

        <section className="cw-wrap ga-sec">
          <div className="ga-biz">
            <div>
              <p className="ga-biz-kicker">For businesses outside Calgary</p>
              <h2>Calgarians are planning their winter weekends here.</h2>
              <p>Places in getaway towns can be listed here for free. A Featured partner month adds a feature page and the top spot in this section, always labelled as paid.</p>
            </div>
            <div className="ga-biz-actions">
              <a href={`mailto:${CONTACT}?subject=${encodeURIComponent('Getaways from Calgary listing')}`}><Mail size={17} aria-hidden="true" /> Get listed</a>
              <Link to="/partners">How we work with businesses <ArrowUpRight size={15} aria-hidden="true" /></Link>
            </div>
          </div>
        </section>

        <section className="cw-wrap ga-sec ga-how">
          <p><strong>How we pick.</strong> The trips are CalgaryWatch’s own, written from each place’s official website, Parks Canada or Alberta Parks, and linked so you can check. Nobody paid to be in them, and we don’t write about visits we didn’t make. Drive times are rough, in good conditions. <Link to="/date-night">Staying in town? Date night ideas</Link>.</p>
        </section>
      </div>
    </SiteLayout>
  );
}
