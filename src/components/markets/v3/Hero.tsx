import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Navigation, Plus, Search, X } from 'lucide-react';
import type { Market, MarketOccurrence } from '../../../types/discovery';
import { entityPath } from '../../../lib/discovery';
import { clock, countdown, dayNum, directionsUrl, hasFreeParking, hours, isIndoor, isOpen, quadrantOf, season, shortClock, statusLine, weekdayShort } from '../../../lib/marketDays';
import { openLeft } from '../MarketsPhone';
import { describeSky } from '../../../lib/weatherCodes';
import { moonPhase } from '../../../lib/sky';
import { calgaryDateTimeFormat } from '../../../lib/calgaryTz';
import { useSkyOverlayRegistration } from '../../../lib/skyOverlay';
import { TEAR } from '../../home/HomeHero';
import type { MarketsCtx } from './useMarkets';
import {
  HeroMountains, HeroNightSky, HeroSkyline, LightTether, MarketStall, MarketTowBanner, PlazaCrowd, Snowfall, StringLights,
  type HeroVariant, type StallGoods, type StallHue, type StallState,
} from './assets/hero-art';
import '../../../styles/markets-v3/hero.css';

const HOUR = 3_600_000;
const HUE_CYCLE: StallHue[] = ['yellow', 'cyan', 'red', 'blue', 'yellow'];
const shortDate = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', weekday: 'short', month: 'short', day: 'numeric' });
const monthNum = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', month: 'numeric' });

type Pick = { market: Market; next: MarketOccurrence };

/** What a stall displays, from the market's own tags. */
function goodsOf(m: Market): StallGoods {
  const t = [...m.tags, ...m.categories, ...m.amenities].join(' ').toLowerCase();
  if (season(m) === 'Holiday' || /christmas|holiday/.test(t)) return 'holiday';
  if (/food hall|food truck|street food|night market/.test(t)) return 'food';
  if (/makers|artisan|artist|craft/.test(t)) return 'craft';
  if (/bak/.test(t)) return 'bakery';
  return 'produce';
}

function stallState(next: MarketOccurrence | undefined, now: Date): StallState {
  if (!next) return 'closed';
  if (isOpen(next, now)) return 'open';
  return Date.parse(next.start) - now.getTime() < 24 * HOUR ? 'soon' : 'later';
}

/** "Opens in 11 h 9 min", only inside a day. */
function opensIn(next: MarketOccurrence, now: Date) {
  const ms = Date.parse(next.start) - now.getTime();
  if (ms <= 0 || ms >= 24 * HOUR) return null;
  const h = Math.floor(ms / HOUR), m = Math.round((ms % HOUR) / 60_000);
  return `Opens in ${h ? `${h} h` : ''}${h && m ? ' ' : ''}${m || !h ? `${m} min` : ''}`;
}

/** Dev server only: ?now=ISO to review open/closed states, ?wx=snow for snowfall. */
function devOverrides(): { now?: Date; wx?: string } {
  if (!import.meta.env?.DEV || typeof window === 'undefined') return {};
  const q = new URLSearchParams(window.location.search);
  const at = q.get('now') ? Date.parse(q.get('now')!) : NaN;
  return { now: Number.isFinite(at) ? new Date(at) : undefined, wx: q.get('wx') ?? undefined };
}

function useVariant(): HeroVariant {
  const get = () => (typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches ? 'desk' : 'phone');
  const [v, setV] = useState<HeroVariant>(get);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px)');
    const on = () => setV(mq.matches ? 'desk' : 'phone');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return v;
}

/** Pointer + scroll parallax, written to CSS vars on the hero (no re-renders). */
function useParallax(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0, px = 0, py = 0;
    const apply = () => {
      raf = 0;
      el.style.setProperty('--px', px.toFixed(3));
      el.style.setProperty('--py', py.toFixed(3));
      el.style.setProperty('--sy', Math.min(1, Math.max(0, window.scrollY / Math.max(1, el.offsetHeight))).toFixed(3));
    };
    const req = () => { if (!raf) raf = requestAnimationFrame(apply); };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      px = (e.clientX - r.left) / r.width - .5; py = (e.clientY - r.top) / r.height - .5; req();
    };
    el.addEventListener('pointermove', onMove);
    window.addEventListener('scroll', req, { passive: true });
    return () => { el.removeEventListener('pointermove', onMove); window.removeEventListener('scroll', req); cancelAnimationFrame(raf); };
  }, [ref]);
}

function HeroSearch({ query }: { query: string }) {
  const [value, setValue] = useState(query);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  useEffect(() => setValue(query), [query]);
  const go = (q: string) => {
    const params = new URLSearchParams(search);
    if (q.trim()) params.set('q', q.trim()); else params.delete('q');
    navigate(`${pathname}${params.size ? `?${params}` : ''}`, { replace: true });
  };
  return (
    <form className="mk3h-search" role="search" onSubmit={e => { e.preventDefault(); go(value); }}>
      <Search size={19} aria-hidden="true" />
      <label className="cw-sr" htmlFor="mk3h-q">Search markets</label>
      <input id="mk3h-q" type="search" value={value} onChange={e => setValue(e.target.value)} placeholder="Bakery, antiques, NW…" enterKeyHint="search" autoComplete="off" />
      {value ? <button type="button" className="mk3h-search-clear" aria-label="Clear search" onClick={() => { setValue(''); go(''); }}><X size={16} /></button> : null}
      <button type="submit" className="mk3h-search-go" aria-label="Search"><ArrowRight size={19} /></button>
    </form>
  );
}

/** The answer card: open now (and for how long) or the next market day, one tap to directions. */
function LiveCard({ pick, now, index, total, onStep, x, query, period }: {
  pick?: Pick; now: Date; index: number; total: number; onStep: (d: 1 | -1) => void; x: number; query: string; period?: string;
}) {
  if (!pick) {
    return (
      <article className="mk3h-card is-empty" style={{ ['--x' as string]: `${x}%` } as CSSProperties}>
        <p className="mk3h-status"><span className="mk3h-pill is-quiet">{query ? 'No match' : 'Quiet for now'}</span></p>
        <h2 className="mk3h-card-title">
          {query ? <>No market matches “{query}”.</> : period ? 'No market dates this weekend yet.' : 'No market dates on the calendar yet.'}
        </h2>
        <p className="mk3h-card-when">{query ? 'Try a neighbourhood or a kind of stall.' : 'Organizers post new dates all the time. Check back, or tell us about one we’re missing.'}</p>
        <div className="mk3h-actions">
          {period || query ? <Link className="mk3h-btn is-primary" to="/markets">All markets <ArrowRight size={17} aria-hidden="true" /></Link> : null}
          <Link className="mk3h-btn" to="/submit?type=market"><Plus size={17} aria-hidden="true" /> Add one</Link>
        </div>
      </article>
    );
  }
  const { market, next } = pick;
  const open = isOpen(next, now);
  const left = open ? openLeft(next, now) : null;
  const soon = !open ? opensIn(next, now) : null;
  const q = quadrantOf(market);
  const photo = market.image ?? market.images?.[0];
  const tags = [isIndoor(market) ? 'Indoors' : null, hasFreeParking(market) ? 'Free parking' : null, market.petFriendly ? 'Dogs welcome' : null].filter(Boolean).slice(0, 2) as string[];
  return (
    <article className={`mk3h-card${open ? ' is-open' : ''}${photo ? ' has-photo' : ''}`} style={{ ['--x' as string]: `${x}%` } as CSSProperties} aria-labelledby="mk3h-card-title">
      <LightTether live={open} />
      <div className="mk3h-status">
        {open
          ? <span className="mk3h-pill is-open"><span className="mk3h-dot" aria-hidden="true" />Open now</span>
          : <span className="mk3h-pill">{soon ?? countdown(next, now)}</span>}
        <span className="mk3h-status-text">{open ? left!.text : soon ? '' : index === 0 ? 'Next market day' : 'Coming up'}</span>
        {total > 1 ? (
          <span className="mk3h-pager">
            <button type="button" onClick={() => onStep(-1)} aria-label="Previous market"><ChevronLeft size={18} /></button>
            <span aria-live="polite">{index + 1}<i>/</i>{total}</span>
            <button type="button" onClick={() => onStep(1)} aria-label="Next market"><ChevronRight size={18} /></button>
          </span>
        ) : null}
      </div>
      <div className="mk3h-card-main" key={market.id}>
        {photo ? (
          <figure className="mk3h-photo">
            <img src={photo.src} alt={photo.alt} loading="lazy" decoding="async" />
            {photo.credit ? <figcaption>{photo.credit.replace(/^(Image|Photo):\s*/i, '')}</figcaption> : null}
          </figure>
        ) : null}
        <h2 className="mk3h-card-title" id="mk3h-card-title"><Link to={entityPath(market)}>{market.title}</Link></h2>
        <p className="mk3h-card-when">{open ? `Today · ${hours(next)}` : statusLine(next, now)}</p>
        <p className="mk3h-card-where">
          {market.venue && !market.title.includes(market.venue) ? `${market.venue} · ` : ''}{market.neighbourhood}{q ? <b>{q}</b> : null}
          {tags.map(t => <span key={t} className="mk3h-tag">{t}</span>)}
        </p>
        {open && left ? (
          <div className="mk3h-day" aria-label={`${Math.round(left.done * 100)}% of today’s market hours gone`}>
            <span style={{ transform: `scaleX(${left.done})` }} />
            <small>{shortClock(next.start)}</small><small>{shortClock(next.end)}</small>
          </div>
        ) : null}
      </div>
      <div className="mk3h-actions">
        <a className="mk3h-btn is-primary" href={directionsUrl(market)} target="_blank" rel="noopener noreferrer"><Navigation size={17} aria-hidden="true" /> Directions</a>
        <Link className="mk3h-btn" to={entityPath(market)}>Details <ArrowRight size={17} aria-hidden="true" /></Link>
      </div>
    </article>
  );
}

/**
 * /markets hero. Residents first: the first screen says whether a market is
 * open right now, what's next, one tap to directions, and search. The stalls
 * in the scene are the markets coming up; tap one and the card follows it.
 */
export function MarketsHero({ ctx }: { ctx: MarketsCtx }) {
  useSkyOverlayRegistration();
  const ref = useRef<HTMLElement>(null);
  const variant = useVariant();
  useParallax(ref);
  const dev = useMemo(devOverrides, []);
  const now = dev.now ?? ctx.tick;

  // The header floats over the night sky, so it takes light ink.
  useEffect(() => {
    const site = ref.current?.closest('.cw-site');
    site?.setAttribute('data-sky-tone', 'light');
    return () => site?.removeAttribute('data-sky-tone');
  }, []);

  // Open markets first, then soonest; at most five stalls.
  const picks: Pick[] = useMemo(() => {
    const list = ctx.markets.map(m => ({ market: m, next: ctx.nextOf.get(m.id) })).filter((p): p is Pick => !!p.next);
    return [...list.filter(p => isOpen(p.next, now)), ...list.filter(p => !isOpen(p.next, now))].slice(0, 5);
  }, [ctx.markets, ctx.nextOf, now]);
  const openCount = ctx.markets.filter(m => isOpen(ctx.nextOf.get(m.id), now)).length;

  const [selId, setSelId] = useState<string | null>(null);
  const selIndex = Math.max(0, picks.findIndex(p => p.market.id === selId));
  const sel = picks[selIndex];
  const step = (d: 1 | -1) => picks.length && setSelId(picks[(selIndex + d + picks.length) % picks.length].market.id);

  const current = ctx.weather.current;
  const sky = current ? describeSky(current.code, current.isDay) : null;
  const snowing = dev.wx === 'snow' || sky?.icon === 'snow';
  const month = Number(monthNum.format(now));
  const winter = month >= 11 || month <= 3;

  const stallCount = picks.length || 4;
  const x = ((selIndex + .5) / stallCount) * 100;
  const weekendPath = ctx.period ? `/markets${ctx.params.size ? `?${ctx.params}` : ''}` : `/markets/this-weekend${ctx.params.size ? `?${ctx.params}` : ''}`;
  const n = ctx.markets.length;

  return (
    <section className={`mk3-hero${openCount ? ' is-live' : ''}`} ref={ref} aria-labelledby="mk3h-title">
      <div className="mk3h-bg" aria-hidden="true">
        <div className="mk3h-layer is-sky"><HeroNightSky variant={variant} moonPhase={moonPhase(now)} /></div>
        {snowing ? <Snowfall intensity={1} /> : null}
        {variant === 'desk' ? <MarketTowBanner text="Market days" /> : null}
      </div>

      <header className="mk3h-head">
        <p className="mk3h-chips">
          <span className="mk3h-live"><span className="mk3h-dot is-red" aria-hidden="true" />Live · {clock.format(now)}</span>
          <span className="mk3h-date">{shortDate.format(now)}</span>
          {current && sky ? <span className="mk3h-date">{Math.round(current.temp)}° {sky.label.toLowerCase()}</span> : null}
          {openCount ? <span className="mk3h-open-count"><span className="mk3h-dot" aria-hidden="true" />{openCount} open now</span> : null}
        </p>
        <h1 id="mk3h-title">
          {ctx.period ? <>Markets <em>this weekend.</em></> : <>Market days <em>in Calgary.</em></>}
        </h1>
        <p className="mk3h-lede">
          {n
            ? <>{ctx.period ? `${n} ${n === 1 ? 'market has' : 'markets have'} dates this weekend.` : `${n} ${n === 1 ? 'market' : 'markets'}, ${ctx.fortnight} market ${ctx.fortnight === 1 ? 'day' : 'days'} in the next two weeks.`} Every date comes straight from the organizer.</>
            : <>Every date here comes straight from the organizer.</>}
        </p>
      </header>

      <div className="mk3h-scene">
        <div className="mk3h-layer is-mtn"><HeroMountains variant={variant} /></div>
        <div className="mk3h-layer is-city"><HeroSkyline variant={variant} /></div>
        {variant === 'phone' ? <MarketTowBanner text="Market days" /> : null}
        <div className="mk3h-plaza" aria-hidden="true" />
        <PlazaCrowd busy={openCount > 0} />
        <div className="mk3h-stallrow">
          <StringLights swoops={Math.max(2, stallCount - 1)} lit={picks.length > 0} sag={variant === 'desk' ? 22 : 14} />
          <ul className="mk3h-stalls" style={{ ['--n' as string]: stallCount } as CSSProperties} aria-label={picks.length ? 'Markets coming up: pick one' : undefined}>
            {picks.length ? picks.map((p, i) => {
              const state = stallState(p.next, now);
              const on = i === selIndex;
              return (
                <li key={p.market.id}>
                  <button type="button" className={`mk3h-stall${on ? ' is-sel' : ''} is-${state}`} aria-pressed={on} onClick={() => setSelId(p.market.id)}
                    aria-label={`${p.market.title}: ${statusLine(p.next, now)}`}>
                    <span className="mk3h-sign">{state === 'open' ? 'Open' : `${weekdayShort.format(new Date(p.next.start))} ${dayNum.format(new Date(p.next.start))}`}</span>
                    <MarketStall hue={HUE_CYCLE[i]} goods={goodsOf(p.market)} state={state} selected={on} snowy={winter || snowing} steam={state === 'open' || (on && winter)} />
                  </button>
                </li>
              );
            }) : Array.from({ length: 4 }, (_, i) => (
              <li key={i} aria-hidden="true"><span className="mk3h-stall is-closed"><MarketStall hue={HUE_CYCLE[i]} goods="produce" state="closed" snowy={winter || snowing} /></span></li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mk3h-liveslot">
        <LiveCard pick={sel} now={now} index={selIndex} total={picks.length} onStep={step} x={x} query={ctx.query} period={ctx.period} />
      </div>

      <div className="mk3h-tools">
        <div className="mk3h-searchrow">
          <HeroSearch query={ctx.query} />
          <Link to="/submit?type=market" className="mk3h-add"><Plus size={18} aria-hidden="true" /><span>Add a market</span></Link>
        </div>
        <nav className="mk3h-when" aria-label="Which days">
          <Link to={ctx.period ? weekendPath : `/markets${ctx.params.size ? `?${ctx.params}` : ''}`} aria-current={!ctx.period ? 'page' : undefined}>All market days</Link>
          <Link to={ctx.period ? `/markets/this-weekend${ctx.params.size ? `?${ctx.params}` : ''}` : weekendPath} aria-current={ctx.period ? 'page' : undefined}>This weekend</Link>
          {n ? <button type="button" onClick={ctx.toList}>See all {n} <ArrowRight size={15} aria-hidden="true" /></button> : null}
        </nav>
        <p className="mk3h-note">{n && !ctx.period ? `${ctx.fortnight} market ${ctx.fortnight === 1 ? 'day' : 'days'} in the next two weeks. ` : ''}Every date comes straight from the organizer.</p>
      </div>

      <svg className="mk3h-tear" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d={TEAR} transform="translate(0 -5)" className="mk3h-tear-shade" />
        <path d={TEAR} className="mk3h-tear-paper" />
      </svg>
    </section>
  );
}
