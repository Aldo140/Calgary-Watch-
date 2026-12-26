import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeftRight, ArrowUpRight, Camera, Phone, Thermometer, Wind } from 'lucide-react';
import { SiteLayout } from '../components/site/SiteLayout';
import { LevelPill, RouteStrip, Shield, corridorSnap, snapshotAge, statusLine } from '../components/highways/HighwayParts';
import { useHighways, type HighwaysState } from '../hooks/useHighways';
import {
  ALBERTA_511_CAMERAS,
  ALBERTA_511_MAP,
  CORRIDORS,
  HIGHWAYS_PATH,
  LEVEL_CLASS,
  agoLabel,
  corridorById,
  corridorPath,
  driveTime,
  stopNear,
  type Corridor,
} from '../lib/highways';
import '../styles/highways.css';

const KIND_LABEL = { closure: 'Closure', collision: 'Collision', roadwork: 'Roadwork', other: 'Notice' } as const;

function Freshness({ state }: { state: HighwaysState }) {
  const age = snapshotAge(state);
  if (state.status === 'loading') return <p className="hw-fresh">Checking 511 Alberta…</p>;
  if (!age) return <p className="hw-fresh hw-late">Live conditions aren’t loading right now. The <a href={ALBERTA_511_MAP} target="_blank" rel="noopener noreferrer">511 Alberta map</a> has them.</p>;
  return <p className={`hw-fresh${age.stale ? ' hw-late' : ''}`}>{age.stale ? 'These may be out of date. ' : ''}From {age.text}. We check about every 15 minutes.</p>;
}

function BeforeYouGo({ corridor }: { corridor?: Corridor }) {
  return (
    <section className="cw-wrap hw-sec" aria-labelledby="hw-go-title">
      <div className="hw-head"><h2 id="hw-go-title">Before you <mark>drive.</mark></h2></div>
      <ul className="hw-go">
        <li><a href={ALBERTA_511_MAP} target="_blank" rel="noopener noreferrer"><b>511 Alberta map</b><span>The province’s live map, with plows and message signs.</span><ArrowUpRight size={16} aria-hidden="true" /></a></li>
        <li><a href={ALBERTA_511_CAMERAS} target="_blank" rel="noopener noreferrer"><b><Camera size={15} aria-hidden="true" /> Highway cameras</b><span>See the road itself before you leave.</span><ArrowUpRight size={16} aria-hidden="true" /></a></li>
        <li><a href="tel:511"><b><Phone size={15} aria-hidden="true" /> Call 511</b><span>Road reports by phone, anywhere in Alberta.</span></a></li>
        {corridor?.bc ? <li><a href={corridor.bc.url} target="_blank" rel="noopener noreferrer"><b>DriveBC</b><span>{corridor.bc.note}</span><ArrowUpRight size={16} aria-hidden="true" /></a></li> : null}
      </ul>
      <p className="hw-note">Conditions come from Alberta Transportation’s 511 service and can lag what’s on the road. In a storm, slow down and give plows room. If 511 says travel is not recommended, wait it out.</p>
    </section>
  );
}

function RouteCard({ c, state }: { c: Corridor; state: HighwaysState }) {
  const line = statusLine(state, c);
  return (
    <li>
      <Link to={corridorPath(c)} className={`hw-card hw-tone-${line.level < 0 ? 'none' : line.level}`}>
        <span className="hw-card-top">
          <span className="hw-shields">{c.shields.map(n => <Shield key={n} n={n} />)}</span>
          <span className="hw-card-dist"><b>{c.km}</b><small>km</small></span>
        </span>
        <h3>{c.title}</h3>
        <LevelPill level={line.level} />
        <p className="hw-card-line">{line.text}</p>
        <RouteStrip corridor={c} snap={corridorSnap(state, c)} compact />
        <span className="hw-card-go">About {driveTime(c.minutes)} · Full report <ArrowUpRight size={15} aria-hidden="true" /></span>
      </Link>
    </li>
  );
}

function Overview({ state }: { state: HighwaysState }) {
  return (
    <>
      <section className="hw-hero" aria-labelledby="hw-title">
        <div className="cw-wrap">
          <p className="hw-kicker">Live from 511 Alberta</p>
          <h1 id="hw-title">Highways out of <mark>Calgary.</mark></h1>
          <p className="hw-lead">Road conditions, closures and temperatures on the drives Calgarians make most: Edmonton, Banff, Lethbridge, Medicine Hat, Drumheller and the mountain parkways. One look before you leave.</p>
          <Freshness state={state} />
        </div>
      </section>
      <section className="cw-wrap hw-sec" aria-labelledby="hw-routes-title">
        <div className="hw-head"><h2 id="hw-routes-title">Pick your <mark>route.</mark></h2><p>Worst reported stretch first on each card. Tap for every stretch, closure and temperature.</p></div>
        <ul className="hw-cards">{CORRIDORS.map(c => <RouteCard key={c.id} c={c} state={state} />)}</ul>
      </section>
      <BeforeYouGo />
    </>
  );
}

function Detail({ corridor: c, state, reverse }: { corridor: Corridor; state: HighwaysState; reverse: boolean }) {
  const snap = corridorSnap(state, c);
  const line = statusLine(state, c);
  const order = <T extends { at: number }>(xs: T[]) => (reverse ? [...xs].sort((a, b) => b.at - a.at) : xs);
  const title = reverse ? `${c.to} to Calgary` : c.title;
  const segments = order(snap?.segments ?? []);
  const events = snap?.events ?? [];
  const weather = order(snap?.weather ?? []);
  const now = Date.now();
  return (
    <>
      <section className={`hw-hero hw-hero-route hw-tone-${line.level < 0 ? 'none' : line.level}`} aria-labelledby="hw-title">
        <div className="cw-wrap">
          <p className="hw-crumb"><Link to={HIGHWAYS_PATH}>Highways out of Calgary</Link></p>
          <div className="hw-route-head">
            <span className="hw-shields">{c.shields.map(n => <Shield key={n} n={n} size={52} />)}</span>
            <h1 id="hw-title">{title}</h1>
          </div>
          <p className="hw-route-meta">{c.km} km · about {driveTime(c.minutes)} in good conditions · {c.route}</p>
          <div className="hw-now">
            <LevelPill level={line.level} />
            <p>{line.text}</p>
          </div>
          <Link className="hw-flip" to={`${corridorPath(c)}${reverse ? '' : '?from=far'}`} replace><ArrowLeftRight size={15} aria-hidden="true" /> {reverse ? c.title : `${c.to} to Calgary`}</Link>
          <Freshness state={state} />
        </div>
      </section>

      <section className="cw-wrap hw-sec" aria-labelledby="hw-strip-title">
        <div className="hw-head"><h2 id="hw-strip-title">The whole <mark>drive.</mark></h2></div>
        <div className="hw-strip-box">
          <RouteStrip corridor={c} snap={snap} reverse={reverse} />
          <ul className="hw-legend" aria-label="Legend">
            {([0, 1, 2, 3] as const).map(l => <li key={l}><span className={`hw-key hw-${LEVEL_CLASS[l]}`} />{['Good', 'Use caution', 'Poor', 'Closed or not advised'][l]}</li>)}
            <li><span className="hw-key hw-none" />No report</li>
          </ul>
        </div>
      </section>

      {events.length ? (
        <section className="cw-wrap hw-sec" aria-labelledby="hw-events-title">
          <div className="hw-head"><h2 id="hw-events-title">Closures and <mark>collisions.</mark></h2></div>
          <ul className="hw-events">
            {events.map(e => (
              <li key={e.id} className={e.fullClosure ? 'hw-ev-closed' : undefined}>
                <span className="hw-ev-kind"><AlertTriangle size={15} aria-hidden="true" /> {e.fullClosure ? 'Full closure' : KIND_LABEL[e.kind]}</span>
                <b>{e.road}{e.direction ? `, ${e.direction.toLowerCase()}` : ''} near {stopNear(c, e.at)}</b>
                {e.text ? <p>{e.text}</p> : null}
                {e.updatedAt ? <small>Updated {agoLabel(e.updatedAt, now)}</small> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="cw-wrap hw-sec" aria-labelledby="hw-segs-title">
        <div className="hw-head"><h2 id="hw-segs-title">Stretch by <mark>stretch.</mark></h2><p>{reverse ? `From ${c.to} toward Calgary.` : `From Calgary toward ${c.to}.`} As Alberta’s road crews last reported them.</p></div>
        {segments.length ? (
          <ol className="hw-segs">
            {segments.map(s => (
              <li key={s.id} className={`hw-seg hw-seg-${LEVEL_CLASS[s.level]}`}>
                <span className="hw-seg-where"><b>{s.where || stopNear(c, s.at)}</b><small>{s.road}{s.updatedAt ? ` · ${agoLabel(s.updatedAt, now)}` : ''}</small></span>
                <span className="hw-seg-cond"><LevelPill level={s.level}>{s.condition}</LevelPill>{s.secondary.length || s.visibility ? <small>{[...s.secondary, s.visibility ? `Visibility: ${s.visibility}` : ''].filter(Boolean).join(' · ')}</small> : null}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="hw-empty">{state.status === 'loading' ? 'Checking 511 Alberta…' : 'No stretch-by-stretch report for this route right now. Alberta posts winter road reports mainly from October to April; the 511 map shows the latest.'}</p>
        )}
      </section>

      {weather.length ? (
        <section className="cw-wrap hw-sec" aria-labelledby="hw-wx-title">
          <div className="hw-head"><h2 id="hw-wx-title">Temperatures <mark>on the road.</mark></h2><p>From road weather stations beside the highway. Pavement at or below 0 °C with moisture means ice.</p></div>
          <ul className="hw-wx">
            {weather.map((w, i) => (
              <li key={i} className={w.pavement !== undefined && w.pavement <= 0 ? 'hw-wx-ice' : undefined}>
                <span className="hw-wx-where">Near {stopNear(c, w.at)}</span>
                <b><Thermometer size={16} aria-hidden="true" /> {Math.round(w.air ?? 0)}°</b>
                {w.pavement !== undefined ? <span>Road {Math.round(w.pavement)}°</span> : null}
                {w.wind !== undefined ? <span><Wind size={14} aria-hidden="true" /> {w.wind} km/h</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {c.tip ? <section className="cw-wrap hw-sec"><p className="hw-tip"><b>Good to know.</b> {c.tip}</p></section> : null}
      <BeforeYouGo corridor={c} />
      <section className="cw-wrap hw-sec" aria-labelledby="hw-more-title">
        <div className="hw-head"><h2 id="hw-more-title">Other <mark>routes.</mark></h2></div>
        <ul className="hw-cards hw-cards-small">{CORRIDORS.filter(x => x.id !== c.id).map(x => <RouteCard key={x.id} c={x} state={state} />)}</ul>
      </section>
    </>
  );
}

/** /highways and /highways/:route — live 511 Alberta conditions between Calgary and nearby cities. */
export default function HighwaysPage() {
  const { route } = useParams();
  const [params] = useSearchParams();
  const state = useHighways();
  const corridor = corridorById(route);
  return (
    <SiteLayout>
      <div className="hw">
        {route && !corridor ? (
          <section className="hw-hero"><div className="cw-wrap"><h1 id="hw-title">We don’t cover that <mark>route</mark> yet.</h1><p className="hw-lead"><Link to={HIGHWAYS_PATH}>See every highway out of Calgary</Link>.</p></div></section>
        ) : corridor ? <Detail corridor={corridor} state={state} reverse={params.get('from') === 'far'} /> : <Overview state={state} />}
      </div>
    </SiteLayout>
  );
}
