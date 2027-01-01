import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUp, BadgeCheck, CalendarDays, Car, ChevronDown, ChevronLeft, ChevronRight, Dog, House, LocateFixed, Map as MapIcon, Navigation, Search, Trees, TrainFront, Umbrella, Users, X } from 'lucide-react';
import type { Market, MarketOccurrence } from '../../../types/discovery';
import { entityPath } from '../../../lib/discovery';
import {
  MARKET_TYPES, coordsApprox, countdown, dayKey, dayNum, daysUntil, directionsUrl, hasFreeParking, hours, isIndoor, isOpen, marketCoords, monthDay,
  quadrantOf, season, shortClock, upcoming, weekdayLong, weekdayShort,
} from '../../../lib/marketDays';
import { distanceLabel } from '../../../lib/nearMe';
import { isOwnerVerified } from '../../../lib/verified';
import { openLeft } from '../MarketsPhone';
import { DAY_MS, rough, type MarketsCtx } from './useMarkets';
import { BrowseEmpty, BrowseMap, BrowseStatus, FortnightStrip, MarketEmblem, type FortnightDay, type StatusState } from './assets/browse-art';
import '../../../styles/markets-v3/browse.css';

const FOLD = 8;

type Row = { market: Market; on?: MarketOccurrence; next?: MarketOccurrence };

/** A photo or poster the organizer gave us. Only credited ones count; the path is made local so it loads on any host. */
function photoOf(m: Market) {
  const p = [m.image, ...(m.images ?? [])].find(i => i?.src && i.credit);
  return p ? { ...p, src: p.src.replace(/^https:\/\/(www\.)?calgarywatch\.ca(?=\/)/, '') } : undefined;
}

/** The organizer's own picture with its credit; the drawn emblem if there's none or it fails to load. */
function MarketVisual({ market, open, hot, variant = 'banner' }: { market: Market; open: boolean; hot?: boolean; variant?: 'banner' | 'thumb' }) {
  const photo = photoOf(market);
  const [broken, setBroken] = useState('');
  if (!photo || broken === photo.src) return <MarketEmblem market={market} open={open} hot={hot} variant={variant} />;
  return (
    <figure className={`br-photo br-photo-${variant}`}>
      <img className="br-photo-back" src={photo.src} alt="" aria-hidden="true" loading="lazy" />
      <img className="br-photo-main" src={photo.src} alt={photo.alt} loading="lazy" onError={() => setBroken(photo.src)} />
      {variant === 'banner' ? <figcaption>{photo.credit}</figcaption> : null}
    </figure>
  );
}

/** The live line on a card: open and closing, opening later today, or how far off. */
function statusOf(next: MarketOccurrence | undefined, now: Date): { state: StatusState; label: string; progress?: number } {
  if (!next) return { state: 'none', label: 'Dates to come' };
  if (isOpen(next, now)) { const left = openLeft(next, now); return { state: 'open', label: left.text, progress: left.done }; }
  if (Date.parse(next.end) <= now.getTime()) return { state: 'done', label: 'Finished for today' };
  if (daysUntil(next.start, now) <= 0) {
    const mins = Math.max(1, Math.round((Date.parse(next.start) - now.getTime()) / 60_000));
    const h = Math.floor(mins / 60), m = mins % 60;
    return { state: 'today', label: h ? `Opens in ${h} h${m ? ` ${m} min` : ''}` : `Opens in ${m} min` };
  }
  return { state: 'later', label: countdown(next, now) };
}

const placeOf = (m: Market) => m.neighbourhood ?? (m.venue && !m.title.includes(m.venue) ? m.venue : undefined);

function Card({ row, n, ctx, hot, onHot, roughDay }: { row: Row; n: number; ctx: MarketsCtx; hot: boolean; onHot: (id: string) => void; roughDay: boolean }) {
  const { market: m, on } = row;
  const now = ctx.tick;
  const next = on ?? row.next;
  const open = isOpen(next, now);
  const status = statusOf(next, now);
  const dates = upcoming(m, ctx.occurrences, now).filter(o => !o.cancelled);
  const onDays = new Set(dates.map(o => dayKey.format(new Date(o.start))));
  const fortnight: FortnightDay[] = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now.getTime() + i * DAY_MS);
    const wd = weekdayShort.format(d);
    const key = dayKey.format(d);
    return { key, letter: wd[0], num: dayNum.format(d), on: onDays.has(key), today: i === 0, weekend: wd === 'Sat' || wd === 'Sun' };
  });
  const onNames = fortnight.filter(d => d.on).map(d => { const at = new Date(now.getTime() + fortnight.indexOf(d) * DAY_MS); return `${weekdayShort.format(at)} ${monthDay.format(at)}`; });
  const q = quadrantOf(m);
  const km = ctx.kmTo(m);
  const indoor = isIndoor(m);
  const outdoor = !indoor && [...m.tags, ...m.amenities].some(t => /outdoor|open.air/i.test(t));
  const kind = season(m);
  const when = !next ? 'No dates listed yet'
    : `${daysUntil(next.start, now) === 0 ? 'Today' : daysUntil(next.start, now) === 1 ? 'Tomorrow' : weekdayLong.format(new Date(next.start))}, ${monthDay.format(new Date(next.start))} · ${hours(next)}`;
  return (
    <li className={`bc${open ? ' is-open' : ''}${hot ? ' is-hot' : ''}`} data-market={m.id} style={{ ['--i' as string]: Math.min(n - 1, 7) }}
      onPointerEnter={() => onHot(m.id)} onPointerLeave={() => onHot('')} onFocus={() => onHot(m.id)}>
      <div className={`bc-art${photoOf(m) ? ' has-photo' : ''}`}>
        <MarketVisual market={m} open={open} hot={hot} />
        <BrowseStatus {...status} />
        {marketCoords(m) ? <span className="bc-n" title={`Pin ${n} on the map`} aria-hidden="true">{n}</span> : null}
      </div>
      <div className="bc-body">
        <h4><Link className="bc-link" to={entityPath(m)}>{m.title}</Link></h4>
        {isOwnerVerified(m) ? <p className="bc-verified"><BadgeCheck size={16} aria-hidden="true" />Verified by the organizer</p> : null}
        <p className="bc-when">{when}</p>
        <p className="bc-where">
          {placeOf(m) ? <span>{placeOf(m)}</span> : null}{q ? <b>{q}</b> : null}
          {km !== undefined ? <em>{coordsApprox(m) ? 'about ' : ''}{distanceLabel(km)} away</em> : null}
        </p>
        <ul className="bc-facts">
          {roughDay && indoor ? <li className="is-pick"><Umbrella size={14} aria-hidden="true" />Good pick for the weather</li> : null}
          {indoor ? <li><House size={14} aria-hidden="true" />Indoors</li> : null}
          {outdoor ? <li><Trees size={14} aria-hidden="true" />Outdoors</li> : null}
          {hasFreeParking(m) ? <li><Car size={14} aria-hidden="true" />Free parking</li> : null}
          {m.petFriendly ? <li><Dog size={14} aria-hidden="true" />Dogs welcome</li> : null}
          {m.familyFriendly ? <li><Users size={14} aria-hidden="true" />Family friendly</li> : null}
          {kind ? <li><CalendarDays size={14} aria-hidden="true" />{kind}</li> : null}
        </ul>
        {m.transit ? <p className="bc-transit"><TrainFront size={15} aria-hidden="true" /><span>{m.transit}</span></p> : null}
        {onNames.length ? (
          <div className="bc-fortnight" role="img" aria-label={`Market days in the next two weeks: ${onNames.join(', ')}`}>
            <FortnightStrip days={fortnight} />
          </div>
        ) : <p className="bc-nodates">Nothing in the next two weeks.</p>}
        <div className="bc-actions">
          <a className="bc-btn is-go" href={directionsUrl(m)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${m.title}`}><Navigation size={16} aria-hidden="true" />Directions</a>
          <Link className="bc-btn" to={entityPath(m)} aria-label={`Details for ${m.title}`}>Details<ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </div>
    </li>
  );
}

function SearchBox({ query }: { query: string }) {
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
    <form className="br-search" role="search" onSubmit={e => { e.preventDefault(); go(value); (document.activeElement as HTMLElement | null)?.blur(); }}>
      <Search size={18} aria-hidden="true" />
      <label className="br-sr" htmlFor="br-q">Search markets</label>
      <input id="br-q" type="search" value={value} onChange={e => setValue(e.target.value)} placeholder="Bakery, antiques, NW…" enterKeyHint="search" />
      {value ? <button type="button" aria-label="Clear search" onClick={() => { setValue(''); go(''); }}><X size={18} /></button> : null}
    </form>
  );
}

/** Full-screen map: tap a pin, or step through with the arrows. */
function MapSheet({ rows, ctx, openIds, start, onClose }: { rows: Row[]; ctx: MarketsCtx; openIds: Set<string>; start: string; onClose: () => void }) {
  const [id, setId] = useState(start || rows[0]?.market.id || '');
  const box = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const at = Math.max(0, rows.findIndex(r => r.market.id === id));
  const row = rows[at];
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    const opener = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    close.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab') return;
      const els = [...(box.current?.querySelectorAll<HTMLElement>('button, a[href], [tabindex="0"]') ?? [])];
      if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', key);
    return () => { document.body.style.overflow = prevOverflow; window.removeEventListener('keydown', key); opener?.focus?.(); };
  }, [onClose]);
  if (!row) return null;
  const m = row.market;
  const next = row.on ?? row.next;
  const step = (d: number) => setId(rows[(at + d + rows.length) % rows.length].market.id);
  const km = ctx.kmTo(m);
  return (
    <div className="br-sheet" ref={box} role="dialog" aria-modal="true" aria-label="Map of markets">
      <header className="br-sheet-head">
        <p>{rows.length} {rows.length === 1 ? 'market' : 'markets'} on the map</p>
        <button ref={close} type="button" className="br-sheet-x" onClick={onClose} aria-label="Close the map"><X size={20} /></button>
      </header>
      <div className="br-sheet-map"><BrowseMap markets={rows.map(r => r.market)} openIds={openIds} hotId={m.id} onPick={setId} /></div>
      <div className="br-sheet-card" aria-live="polite">
        <div className="br-sheet-info" key={m.id}>
          <div className="br-sheet-thumb"><MarketVisual market={m} variant="thumb" open={isOpen(next, ctx.tick)} /><b aria-hidden="true">{at + 1}</b></div>
          <div>
            <BrowseStatus {...statusOf(next, ctx.tick)} />
            <Link to={entityPath(m)} className="br-sheet-name">{m.title}</Link>
            <p>{[next ? `${weekdayShort.format(new Date(next.start))} ${monthDay.format(new Date(next.start))}, ${hours(next)}` : null, km !== undefined ? `${distanceLabel(km)} away` : placeOf(m), quadrantOf(m), marketCoords(m) ? null : 'not on the map'].filter(Boolean).join(' · ')}</p>
            {photoOf(m) ? <p className="br-sheet-credit">{photoOf(m)!.credit}</p> : null}
          </div>
        </div>
        <div className="br-sheet-actions">
          <button type="button" className="br-round" onClick={() => step(-1)} aria-label="Previous market" disabled={rows.length < 2}><ChevronLeft size={20} /></button>
          <a className="bc-btn is-go" href={directionsUrl(m)} target="_blank" rel="noopener noreferrer"><Navigation size={16} aria-hidden="true" />Directions</a>
          <Link className="bc-btn" to={entityPath(m)}>Details</Link>
          <button type="button" className="br-round" onClick={() => step(1)} aria-label="Next market" disabled={rows.length < 2}><ChevronRight size={20} /></button>
        </div>
      </div>
    </div>
  );
}

function useWide() {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px)');
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

/** Find my market: filter, sort by distance, read the facts, see it on the map. */
export function MarketsBrowse({ ctx }: { ctx: MarketsCtx }) {
  const { markets, dayOn, day, setDay, here, locating, locate, kmTo, tick, type, period, query, params, occurrences, listedIds, activeType, weather } = ctx;
  const wide = useWide();
  // Hover or focus lights a card and its pin; a tapped pin stays lit after the pointer moves on.
  const [hover, setHot] = useState('');
  const [picked, setPicked] = useState('');
  const hot = hover || picked;
  const [showAll, setShowAll] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [inView, setInView] = useState(false);
  const results = useRef<HTMLDivElement>(null);
  const closeSheet = useCallback(() => setSheet(false), []);
  useEffect(() => { setShowAll(false); setHot(''); setPicked(''); }, [period, type, query, day]);
  useEffect(() => {
    const el = results.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: '-30% 0px -55% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // Cards scrolled out of view pause their emblem motion, so long lists stay light on phones.
  useEffect(() => {
    const el = results.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-off', !e.isIntersecting)), { rootMargin: '120px 0px' });
    el.querySelectorAll('.bc').forEach(c => io.observe(c));
    return () => io.disconnect();
  });

  const nextAt = (m: Market) => upcoming(m, occurrences, tick).find(o => !o.cancelled);
  const shown: Row[] = dayOn
    ? [...new Map(dayOn.on.filter(x => listedIds.has(x.market.id)).map(x => [x.market.id, { market: x.market, on: x.o, next: x.o }])).values()]
      .sort((a, b) => (here ? (kmTo(a.market) ?? Infinity) - (kmTo(b.market) ?? Infinity) : 0))
    : markets.map(market => ({ market, next: nextAt(market) }));
  const weekEnd = tick.getTime() + 7 * DAY_MS;
  const startOf = (r: Row) => Date.parse(r.next?.start ?? '9999');
  // Closest-first and a picked day are one list; otherwise the list reads by when.
  const groups = (dayOn || here ? [{ id: 'one', label: '', rows: shown }] : [
    { id: 'open', label: 'Open now', rows: shown.filter(r => isOpen(r.next, tick)) },
    { id: 'week', label: 'This week', rows: shown.filter(r => r.next && !isOpen(r.next, tick) && startOf(r) < weekEnd) },
    { id: 'later', label: 'Coming up', rows: shown.filter(r => r.next && !isOpen(r.next, tick) && startOf(r) >= weekEnd) },
    { id: 'tbd', label: 'Dates to come', rows: shown.filter(r => !r.next) },
  ]).filter(g => g.rows.length);
  // Pin numbers follow the order the cards are read in.
  const ordered = groups.flatMap(g => g.rows);
  const numberOf = new Map(ordered.map((r, i) => [r.market.id, i + 1]));
  const folded = !dayOn && !showAll && ordered.length > FOLD + 2;
  const visible = new Set((folded ? ordered.slice(0, FOLD) : ordered).map(r => r.market.id));
  const openIds = new Set(ordered.filter(r => isOpen(r.next, tick)).map(r => r.market.id));

  const pickPin = (id: string) => {
    if (!visible.has(id)) setShowAll(true);
    setPicked(id);
    window.setTimeout(() => results.current?.querySelector(`[data-market="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }), 30);
  };

  const inPeriod = ctx.items.filter((e): e is Market => e.kind === 'market');
  const typeLink = (id: string) => {
    const p = new URLSearchParams(params);
    if (id && id !== type) p.set('type', id); else p.delete('type');
    return `${period ? `/markets/${period}` : '/markets'}${p.size ? `?${p}` : ''}`;
  };
  const search = params.size ? `?${params}` : '';
  const dayName = dayOn ? `${dayOn.label === 'Today' || dayOn.label === 'Tomorrow' ? dayOn.label : weekdayLong.format(dayOn.date)}, ${monthDay.format(dayOn.date)}` : '';
  const forecast = dayOn ? weather.daily[dayKey.format(dayOn.date)] : undefined;
  const count = `${ordered.length} ${ordered.length === 1 ? 'market' : 'markets'}`;
  const openCount = openIds.size;

  return (
    <div className="mk3-browse" ref={ctx.browseRef}>
      <section aria-labelledby="br-title" className="br-wrap">
        <header className="br-head">
          <h2 id="br-title">Find your <mark>market.</mark></h2>
          <p>{openCount ? `${openCount} open right now. ` : ''}Hours, parking and transit at a glance, with dates from each organizer.</p>
        </header>

        <div className="br-controls">
          <div className="br-row">
            <nav className="br-when" aria-label="When">
              <Link to={`/markets${search}`} aria-current={!period ? 'page' : undefined}>All markets</Link>
              <Link to={`/markets/this-weekend${search}`} aria-current={period === 'this-weekend' ? 'page' : undefined}>This weekend</Link>
            </nav>
            <button type="button" className="br-near" onClick={locate} aria-pressed={!!here} disabled={locating === 'busy'}>
              {here ? <X size={17} aria-hidden="true" /> : <LocateFixed size={17} aria-hidden="true" />}
              {here ? 'Sorted by distance' : locating === 'busy' ? 'Finding you…' : 'Closest to me'}
            </button>
            <SearchBox query={query} />
          </div>
          <nav className="br-chips" aria-label="Filter by type">
            <Link to={typeLink('')} aria-current={!type ? 'true' : undefined}>Everything<small>{inPeriod.length}</small></Link>
            {MARKET_TYPES.map(t => ({ ...t, c: inPeriod.filter(t.test).length })).filter(t => t.c || t.id === type).map(t => (
              <Link key={t.id} to={typeLink(t.id)} aria-current={type === t.id ? 'true' : undefined}>{t.label}<small>{t.c}</small></Link>
            ))}
          </nav>
          {locating === 'denied' ? <p className="br-note" role="status">Location is off for this site, so the list stays soonest first. You can turn it on in your browser settings.</p> : null}
        </div>

        {dayOn ? (
          <div className="br-day" role="status">
            <CalendarDays size={22} aria-hidden="true" />
            <p><strong>{dayName}</strong><span>{count}{rough(forecast) ? '. Looks wet or cold, so indoor picks are marked.' : ''}</span></p>
            <button type="button" onClick={() => setDay('')}><X size={16} aria-hidden="true" />Every day</button>
          </div>
        ) : null}

        <div className="br-main">
          <div className="br-results" ref={results}>
            {ordered.length ? (
              <div key={`${day}-${type}-${query}-${period}-${here ? 'near' : 'soon'}`}>
                {groups.map(g => {
                  const rows = g.rows.filter(r => visible.has(r.market.id));
                  if (!rows.length) return null;
                  return (
                    <div key={g.id} className={`br-group br-group-${g.id}`}>
                      <h3 className={g.label ? undefined : 'br-sr'}>
                        {g.id === 'open' ? <i aria-hidden="true" /> : null}
                        {g.label || (here ? 'Closest to you' : `On ${dayName}`)} <small>{g.rows.length}</small>
                      </h3>
                      <ol className="br-cards">
                        {rows.map(r => <Card key={r.market.id} row={r} n={numberOf.get(r.market.id)!} ctx={ctx} hot={hot === r.market.id} onHot={setHot} roughDay={!!dayOn && rough(forecast)} />)}
                      </ol>
                    </div>
                  );
                })}
                {folded ? (
                  <button type="button" className="br-more" onClick={() => setShowAll(true)}>
                    Show {ordered.length - FOLD} more markets<ChevronDown size={18} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="br-empty">
                <BrowseEmpty reason={dayOn ? 'day' : query ? 'search' : 'filter'} />
                {dayOn ? (
                  <>
                    <p><strong>No markets listed for that day{activeType ? ' with this filter' : ''}.</strong></p>
                    <button type="button" className="bc-btn is-go" onClick={() => setDay('')}>See every day</button>
                  </>
                ) : (
                  <>
                    <p><strong>{query ? `Nothing listed matches “${query}” yet.` : period ? 'No markets match for this weekend.' : 'No markets match that right now.'}</strong> We only list dates we’ve checked with the organizer.</p>
                    <div><Link className="bc-btn is-go" to="/markets">See every market</Link><Link className="bc-btn" to="/submit?type=market">Add a missing one</Link></div>
                  </>
                )}
              </div>
            )}
          </div>
          {wide && ordered.length ? (
            <aside className="br-side" aria-label="Where the markets are">
              <BrowseMap markets={ordered.map(r => r.market)} openIds={openIds} hotId={hot} onPick={pickPin} onHover={setHot} />
              <p className="br-key"><span><i className="is-open" />Open now</span><span><i />Not open yet</span><span><i className="is-hot" />Selected</span></p>
              <Link className="br-live" to="/map">See what’s around them on the Live map<ArrowRight size={16} aria-hidden="true" /></Link>
            </aside>
          ) : null}
        </div>
      </section>

      {!wide && ordered.length ? createPortal(
        <div className={`br-dock${inView && !sheet ? ' is-shown' : ''}`}>
          <button type="button" className="br-dock-top" onClick={ctx.toList} aria-label="Back to the filters">
            <ArrowUp size={16} aria-hidden="true" />
            <span><b>{openCount ? `${openCount} open now` : count}</b><small>{openCount ? `${ordered.length} in all` : dayOn ? dayName : activeType ? activeType.label : 'Filters'}</small></span>
          </button>
          <button type="button" className="br-dock-near" onClick={locate} aria-pressed={!!here} aria-label={here ? 'Back to soonest first' : 'Sort closest to me'}><LocateFixed size={19} aria-hidden="true" /></button>
          <button type="button" className="br-dock-map" onClick={() => setSheet(true)}><MapIcon size={18} aria-hidden="true" />Map</button>
        </div>, document.body,
      ) : null}
      {sheet && !wide ? createPortal(<MapSheet rows={ordered} ctx={ctx} openIds={openIds} start={hot} onClose={closeSheet} />, document.body) : null}
    </div>
  );
}
