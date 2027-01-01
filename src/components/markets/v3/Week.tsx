import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ChevronDown, Umbrella, X } from 'lucide-react';
import type { MarketsCtx } from './useMarkets';
import { entityPath } from '../../../lib/discovery';
import { hours, isIndoor, isOpen, monthDay, monthShort, dayNum, shortName, weekdayLong, weekdayShort } from '../../../lib/marketDays';
import { calgaryDateTimeFormat } from '../../../lib/calgaryTz';
import type { SkyIcon } from '../../../lib/weatherCodes';
import { WeekQuietDay, WeekSkyArt, WeekStallIcon, type WeekMood } from './assets/week-art';
import '../../../styles/markets-v3/week.css';

const DESK = '(min-width: 900px)';

function useDesk() {
  const [desk, setDesk] = useState(() => window.matchMedia?.(DESK).matches === true);
  useEffect(() => {
    const mq = window.matchMedia?.(DESK);
    if (!mq) return;
    const on = () => setDesk(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return desk;
}

const hm = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Calgary clock time as a decimal hour, for placing a market on the day's hour bar. */
const hourOf = (d: string | Date) => { const [h, m] = hm.format(new Date(d)).split(':').map(Number); return h + m / 60; };
const hourLabel = (h: number) => (h === 12 ? 'Noon' : h === 24 ? 'Midnight' : h < 12 ? `${h} a.m.` : `${h - 12} p.m.`);

function moodOf(icon: SkyIcon | undefined, max: number | undefined, night: boolean): WeekMood {
  if (!icon) return 'unknown';
  if (icon === 'rain' || icon === 'drizzle') return 'rain';
  if (icon === 'snow' || icon === 'storm' || icon === 'fog') return icon;
  if (max !== undefined && max <= -5) return 'cold';
  if (night || icon === 'moon') return 'night';
  if (icon === 'sun') return 'clear';
  return icon === 'partly' ? 'partly' : 'cloud';
}

/**
 * The seven days under the hero: which have a market, when, and what the
 * weather's doing. Phones get a stacked week that opens one day at a time;
 * wide screens get the whole week side by side.
 */
export function MarketsWeek({ ctx }: { ctx: MarketsCtx }) {
  const { days, day, setDay, pickDay, dayOn, tick, listedIds, weather, toList } = ctx;
  const desk = useDesk();
  const week = days.map(d => ({ ...d, on: d.on.filter(x => listedIds.has(x.market.id)) }));
  const active = week.filter(d => d.on.length);

  // Phone: one day open at a time. null = follow the default (today, or the next day with a market).
  const [opened, setOpened] = useState<string | null>(null);
  const openKey = opened ?? (day || active[0]?.key || '');

  // Rows below the opened day glide to their new place (transform only).
  const list = useRef<HTMLOListElement>(null);
  const tops = useRef<number[] | null>(null);
  useLayoutEffect(() => {
    const from = tops.current;
    tops.current = null;
    if (!from || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    Array.from(list.current?.children ?? []).forEach((el, i) => {
      const dy = from[i] - (el as HTMLElement).offsetTop;
      if (dy) (el as HTMLElement).animate?.([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.9,.25,1)' });
    });
  }, [openKey]);
  const toggle = (key: string) => {
    tops.current = Array.from(list.current?.children ?? []).map(el => (el as HTMLElement).offsetTop);
    setOpened(openKey === key ? '' : key);
  };

  // Hovering or focusing a market lights up its other days.
  const [lit, setLit] = useState('');

  const spans = week.flatMap(d => d.on.map(({ o }) => { const s = hourOf(o.start); return [s, Math.max(s + 0.5, hourOf(o.end) || 24)]; }));
  const from = Math.floor(Math.min(8, ...spans.map(s => s[0])));
  const to = Math.ceil(Math.max(20, ...spans.map(s => s[1])));
  const pct = (h: number) => ((Math.min(to, Math.max(from, h)) - from) / (to - from)) * 100;

  const pickedName = dayOn ? weekdayLong.format(dayOn.date) : '';

  return (
    <section className={`mk3-week${day ? ' has-pick' : ''}`} aria-labelledby="mk3-week-title">
      <div className="mk3-week-wrap">
        <header className="mk3-week-head">
          <h2 id="mk3-week-title">Your market <mark>week</mark></h2>
          <p>
            {active.length
              ? `Markets on ${active.length} of the next 7 days. ${desk ? 'Pick a day to narrow the list.' : 'Tap a day for hours.'}`
              : 'No market dates are listed for the next seven days.'}
            {weather.status === 'error' ? ' The forecast isn’t available right now.' : ''}
          </p>
        </header>

        <div role="status">
          {day && dayOn ? (
            <div className="mk3-week-picked">
              <span>Showing <strong>{pickedName}, {monthDay.format(dayOn.date)}</strong> in the list</span>
              <button type="button" onClick={toList}><ArrowDown size={16} aria-hidden="true" />See it</button>
              <button type="button" onClick={() => setDay('')}><X size={16} aria-hidden="true" />All days</button>
            </div>
          ) : null}
        </div>

        {!active.length ? (
          <div className="mk3-week-quiet">
            <WeekQuietDay />
            <p>Organizers haven’t posted dates for this week. Later dates are in the list.</p>
            <button type="button" onClick={toList}>See all markets</button>
          </div>
        ) : null}

        <ol className="mk3-week-days" ref={list} style={{ gridTemplateColumns: desk ? week.map(d => (d.on.length ? 'minmax(0, 1.45fr)' : 'minmax(0, .85fr)')).join(' ') : undefined }}>
          {week.map((d, i) => {
            const n = d.on.length;
            const picked = day === d.key;
            const open = !desk && !!n && openKey === d.key;
            const night = i === 0 && weather.current?.isDay === false;
            const mood = moodOf(d.sky?.icon, d.sky?.max, night);
            const indoor = d.on.filter(x => isIndoor(x.market)).length;
            const bad = !!d.sky?.rough;
            const chance = d.forecast?.precipChance;
            const name = i < 2 ? d.label : weekdayLong.format(d.date);
            const weekend = ['Sat', 'Sun'].includes(weekdayShort.format(d.date));
            const why = d.sky?.icon === 'snow' ? 'Snow likely' : d.sky && d.sky.max <= -5 ? 'Bitter cold' : 'Wet one';
            const cls = [i === 0 && 'is-today', !n && 'is-empty', open && 'is-open', picked && 'is-picked', bad && 'is-rough', weekend && 'is-weekend'].filter(Boolean).join(' ');

            const face = (
              <>
                <span className="mk3-week-date"><small>{weekdayShort.format(d.date)}</small><b>{dayNum.format(d.date)}</b><i>{monthShort.format(d.date)}</i></span>
                <WeekSkyArt mood={mood} active={open || picked} size={desk ? 56 : 46} />
                <span className="mk3-week-what">
                  <strong>{name}</strong>
                  <span className="mk3-week-sum">{n === 0 ? 'No markets listed' : n === 1 ? (desk ? '1 market' : shortName(d.on[0].market)) : `${n} markets`}</span>
                  {bad && indoor ? <span className="mk3-week-flag"><Umbrella size={12} aria-hidden="true" />{indoor} indoors</span> : null}
                </span>
                {d.sky ? (
                  <span className="mk3-week-temp">
                    <b>{d.sky.max}°</b><small>{d.sky.min}°</small>
                    <em>{d.sky.label}{chance != null && chance >= 30 ? ` ${chance}%` : ''}</em>
                  </span>
                ) : null}
                {n && !desk ? <ChevronDown className="mk3-week-chev" size={20} aria-hidden="true" /> : null}
              </>
            );

            return (
              <li key={d.key} className={cls || undefined}>
                <h3>
                  {n ? (
                    <button
                      type="button"
                      className="mk3-week-face"
                      aria-expanded={desk ? undefined : open}
                      aria-pressed={desk ? picked : undefined}
                      aria-controls={desk ? undefined : `mk3-day-${d.key}`}
                      onClick={() => (!desk ? toggle(d.key) : picked ? setDay('') : pickDay(d.key))}
                    >{face}</button>
                  ) : <span className="mk3-week-face">{face}</span>}
                </h3>
                {n ? (
                  <div className="mk3-week-panel" id={`mk3-day-${d.key}`} hidden={!desk && !open}>
                    {bad ? <p className="mk3-week-why"><Umbrella size={14} aria-hidden="true" />{why}. {indoor ? 'Indoor markets are marked.' : 'None of these is listed as indoors, so bundle up.'}</p> : null}
                    <ul>
                      {d.on.map(({ o, market }, j) => {
                        const live = !o.cancelled && isOpen(o, tick);
                        const done = Date.parse(o.end) <= tick.getTime();
                        const inside = isIndoor(market);
                        const s = hourOf(o.start);
                        const e = Math.max(s + 0.5, hourOf(o.end) || 24);
                        return (
                          <li key={o.id} style={{ '--i': j } as React.CSSProperties} className={[live && 'is-live', done && 'is-done', lit === market.id && 'is-lit', bad && inside && 'is-shelter'].filter(Boolean).join(' ') || undefined}>
                            <Link to={entityPath(market)} onMouseEnter={() => setLit(market.id)} onMouseLeave={() => setLit('')} onFocus={() => setLit(market.id)} onBlur={() => setLit('')}>
                              <WeekStallIcon size={desk ? 24 : 34} indoor={inside} live={live} />
                              <span className="mk3-week-name">
                                <strong>{desk ? shortName(market) : market.title}</strong>
                                <small>{hours(o)}{live ? <em>Open now</em> : done ? <em>Done for today</em> : null}</small>
                                {bad && inside ? <span className="mk3-week-flag"><Umbrella size={12} aria-hidden="true" />Indoors</span> : null}
                              </span>
                              <span className="mk3-week-bar" aria-hidden="true">
                                <i style={{ left: `${pct(s)}%`, width: `${pct(e) - pct(s)}%` }} />
                                {i === 0 ? <u style={{ left: `${pct(hourOf(tick))}%` }} /> : null}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                    {desk ? null : (
                      <>
                        <p className="mk3-week-axis" aria-hidden="true"><span>{hourLabel(from)}</span><span>{hourLabel(to)}</span></p>
                        <button type="button" className="mk3-week-go" onClick={() => pickDay(d.key)}>
                          {n === 1 ? 'Show this market in the list' : `Show these ${n} in the list`}<ArrowDown size={18} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

