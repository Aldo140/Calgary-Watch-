import { useMemo, useState } from 'react';
import { Accessibility, Bike, Bus, CalendarPlus, Car, Check, ChevronLeft, ChevronRight, Copy, Dog, Download, ExternalLink, Footprints, Home, MapPin, Navigation, Ticket, Users, type LucideIcon } from 'lucide-react';
import type { MarketCtx } from './useMarketDetail';
import type { Market, MarketOccurrence } from '../../../types/discovery';
import { countdown, dayKey, dayNum, directionsUrl, hours, isIndoor, isOpen, marketCoords, monthShort, shortClock, weekdayLong, weekdayShort } from '../../../lib/marketDays';
import { calgaryDateTimeFormat } from '../../../lib/calgaryTz';
import { icsFile } from '../../../lib/calendarFile';
import { describeSky, type SkyIcon } from '../../../lib/weatherCodes';
import type { DailyForecast } from '../../../hooks/useCalgaryWeather';
import { MarketMap } from '../MarketMap';
import { CalendarPageArt, TravelArt, VisitWeatherArt, type TravelMode, type VisitMood } from './assets/visit-art';
import '../../../styles/markets.css';
import '../../../styles/market-page/visit.css';

const tz = 'America/Edmonton';
const longDate = calgaryDateTimeFormat('en-CA', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric' });
const monthName = calgaryDateTimeFormat('en-CA', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const FOLD = 4;

function moodOf(icon: SkyIcon, max: number): VisitMood {
  if (icon === 'rain' || icon === 'drizzle') return 'rain';
  if (icon === 'snow' || icon === 'storm' || icon === 'fog') return icon;
  if (max <= -5) return 'cold';
  if (icon === 'sun' || icon === 'moon') return 'clear';
  return icon === 'partly' ? 'partly' : 'cloud';
}

/** What the listing actually says about the roof. Unknown stays unknown. */
function shelterOf(m: Market): 'indoor' | 'outdoor' | 'both' | 'unknown' {
  const text = [...m.tags, ...m.amenities, m.venue, m.summary, m.description].filter(Boolean).join(' ');
  // A market that moves in and out with the seasons: we can't say which applies to a given date.
  if (/\b(indoor|outdoor) season\b/i.test(text)) return 'unknown';
  const inside = isIndoor(m) || /\bindoors?\b|covered|heated/i.test(text);
  // "outdoor campfires" at an indoor market isn't an outdoor market.
  const outside = /\boutdoor (\w+ )?market\b|open[- ]air/i.test(text);
  return inside && outside ? 'both' : inside ? 'indoor' : outside ? 'outdoor' : 'unknown';
}

function advice(f: DailyForecast, shelter: ReturnType<typeof shelterOf>) {
  const { wet, icon } = describeSky(f.code);
  const likely = wet && (f.precipChance ?? 0) >= 40;
  const wear = f.max <= -15 ? 'Full winter kit: parka, toque and warm mitts.'
    : f.max <= -5 ? 'Bundle up with a toque and mitts.'
    : f.max <= 5 ? 'Wear a warm coat.'
    : f.max <= 17 ? 'Bring an extra layer.'
    : 'Light clothes will do. Pack water and sunscreen.';
  const sky = likely ? (icon === 'snow' ? ' Snow is likely, so leave extra travel time.' : ' Rain is likely, so bring a jacket with a hood.') : '';
  const roof = shelter === 'indoor' ? 'It’s indoors, so this is mostly about the trip in.'
    : shelter === 'outdoor' ? 'It’s outdoors, so dress for the whole visit.'
    : shelter === 'both' ? 'There are indoor and outdoor parts.'
    : '';
  return { wear: wear + sky, roof };
}

/** "YYYY-MM" to its grid: leading blanks, then each day's key. */
function monthGrid(month: string) {
  const [y, m] = month.split('-').map(Number);
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const len = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { lead, days: Array.from({ length: len }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`), title: monthName.format(new Date(Date.UTC(y, m - 1, 15))) };
}

function saveIcs(event: Parameters<typeof icsFile>[0], name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([icsFile(event)], { type: 'text/calendar;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const stateOf = (o: MarketOccurrence, ctx: MarketCtx) => (o.cancelled ? 'cancelled' : isOpen(o, ctx.tick) ? 'open' : o.id === ctx.next?.id ? 'next' : 'later') as 'cancelled' | 'open' | 'next' | 'later';

function Dates({ ctx }: { ctx: MarketCtx }) {
  const { market, dates, next, tick, pattern, weather, organizerSite, official, confirmed } = ctx;
  const byDay = useMemo(() => {
    const map = new Map<string, MarketOccurrence[]>();
    for (const o of dates) { const k = dayKey.format(new Date(o.start)); map.set(k, [...(map.get(k) ?? []), o]); }
    return map;
  }, [dates]);
  const months = useMemo(() => [...new Set([...byDay.keys()].map(k => k.slice(0, 7)))].sort(), [byDay]);
  const first = next ?? dates[0];
  const [picked, setPicked] = useState('');
  const [month, setMonth] = useState('');
  const [all, setAll] = useState(false);

  if (!first) {
    const site = organizerSite ?? official?.url;
    return (
      <div className="mpv-none">
        <CalendarPageArt state="none" size={104} />
        <div>
          <h3>No dates posted yet</h3>
          <p>We only list dates we can confirm. {site ? 'The organizer’s page has the latest.' : 'Check back soon.'}</p>
          {site ? <a className="mpv-btn is-sun" href={site} target="_blank" rel="noopener noreferrer">{organizerSite ? 'Check the organizer’s site' : `Check ${official!.name}`}<ExternalLink size={17} aria-hidden="true" /></a> : null}
        </div>
      </div>
    );
  }

  const key = byDay.has(picked) ? picked : dayKey.format(new Date(first.start));
  const shownMonth = months.includes(month) ? month : key.slice(0, 7);
  const grid = monthGrid(shownMonth);
  const at = months.indexOf(shownMonth);
  const today = dayKey.format(tick);
  const todays = byDay.get(key)!;
  const sel = todays.find(o => !o.cancelled) ?? todays[0];
  const state = stateOf(sel, ctx);
  const date = new Date(sel.start);
  const forecast = sel.cancelled ? undefined : weather.daily[key];
  const sky = forecast ? describeSky(forecast.code) : null;
  const note = forecast ? advice(forecast, shelterOf(market)) : null;
  const progress = state === 'open' ? Math.min(1, Math.max(0, (tick.getTime() - Date.parse(sel.start)) / (Date.parse(sel.end) - Date.parse(sel.start)))) : 0;

  const pick = (k: string) => { setPicked(k); setMonth(k.slice(0, 7)); };
  const list = all ? dates : dates.slice(0, dates.length <= FOLD + 1 ? dates.length : FOLD);

  return (
    <div className="mpv-when">
      <div className="mpv-cal">
        <div className="mpv-cal-head">
          <h3 aria-live="polite">{grid.title}</h3>
          {months.length > 1 ? (
            <div>
              <button type="button" onClick={() => setMonth(months[at - 1])} disabled={at <= 0} aria-label="Earlier month"><ChevronLeft size={20} aria-hidden="true" /></button>
              <button type="button" onClick={() => setMonth(months[at + 1])} disabled={at >= months.length - 1} aria-label="Later month"><ChevronRight size={20} aria-hidden="true" /></button>
            </div>
          ) : null}
        </div>
        <div className="mpv-week" aria-hidden="true">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
        <div className="mpv-grid" key={shownMonth}>
          {Array.from({ length: grid.lead }, (_, i) => <span key={`b${i}`} />)}
          {grid.days.map(k => {
            const on = byDay.get(k);
            const n = Number(k.slice(8));
            const cls = [k === today && 'is-today', k < today && 'is-past'].filter(Boolean).join(' ');
            if (!on) return <span key={k} className={cls || undefined}>{n}</span>;
            const off = on.every(o => o.cancelled);
            const live = on.some(o => !o.cancelled && isOpen(o, tick));
            const isNext = on.some(o => o.id === next?.id);
            return (
              <button
                key={k} type="button" onClick={() => pick(k)} aria-pressed={k === key}
                className={[cls, 'is-on', off && 'is-off', live && 'is-live', isNext && 'is-next'].filter(Boolean).join(' ')}
                aria-label={`${longDate.format(new Date(on[0].start))}, ${off ? 'cancelled' : `${hours(on[0])}${live ? ', open now' : isNext ? ', next market day' : ''}`}`}
              >{n}</button>
            );
          })}
        </div>
        {pattern?.weekly ? <p className="mpv-usual">Usually <b>{pattern.dayText}</b>, <b>{pattern.hours}</b></p> : null}
      </div>

      <div className={`mpv-day is-${state}`} aria-live="polite">
        <div className="mpv-day-top" key={sel.id}>
          <CalendarPageArt weekday={weekdayShort.format(date)} day={dayNum.format(date)} month={monthShort.format(date)} state={state} size={92} />
          <div>
            <p className="mpv-chip">
              {state === 'open' ? <span className="mpv-pulse" aria-hidden="true" /> : null}
              {state === 'cancelled' ? 'Cancelled' : state === 'open' ? 'Open now' : state === 'next' ? `Next up: ${countdown(sel, tick).toLowerCase()}` : countdown(sel, tick)}
            </p>
            <h3>{longDate.format(date)}</h3>
            <p className="mpv-hours">{todays.map(o => hours(o)).join(' and ')}</p>
          </div>
        </div>
        {state === 'open' ? (
          <div className="mpv-live">
            <span><i style={{ transform: `scaleX(${progress})` }} /></span>
            <p>Closes at {shortClock(sel.end)}</p>
          </div>
        ) : null}
        {state === 'cancelled' ? (
          <p className="mpv-day-note">This date is off. {next ? <button type="button" onClick={() => pick(dayKey.format(new Date(next.start)))}>See the next one</button> : null}</p>
        ) : (
          <div className="mpv-day-actions">
            <a className="mpv-btn is-sun" href={ctx.googleCal(sel)} target="_blank" rel="noopener noreferrer"><CalendarPlus size={18} aria-hidden="true" />Add to Google Calendar</a>
            <button type="button" className="mpv-btn is-line" onClick={() => saveIcs(ctx.calFor(sel), `${market.slug}-${key}.ics`)}><Download size={18} aria-hidden="true" />Apple or Outlook</button>
          </div>
        )}
        {forecast && note && sky ? (
          <div className="mpv-wx">
            <VisitWeatherArt mood={moodOf(sky.icon, forecast.max)} size={68} />
            <div>
              <p className="mpv-wx-temp"><b>{Math.round(forecast.max)}°</b> <span>low {Math.round(forecast.min)}°, {sky.label.toLowerCase()}{forecast.precipChance != null && forecast.precipChance >= 20 ? `, ${forecast.precipChance}% chance of precipitation` : ''}</span></p>
              <p><b>{note.wear}</b> {note.roof}</p>
            </div>
          </div>
        ) : weather.status === 'ready' && state !== 'cancelled' ? <p className="mpv-wx-later">The forecast appears here within a week of the date.</p> : null}
      </div>

      {dates.length > 1 ? (
        <div className="mpv-list">
          <h3>{confirmed === dates.length ? `${dates.length} upcoming dates` : `${confirmed} dates on, ${dates.length - confirmed} cancelled`}</h3>
          <ol>
            {list.map((o, i) => {
              const d = new Date(o.start), s = stateOf(o, ctx);
              const newMonth = i === 0 || monthShort.format(d) !== monthShort.format(new Date(list[i - 1].start));
              const k = dayKey.format(d);
              return (
                <li key={o.id} className={`is-${s}${k === key ? ' is-picked' : ''}`}>
                  {all && newMonth && months.length > 1 ? <h4>{monthName.format(new Date(`${k}T12:00:00Z`))}</h4> : null}
                  <div>
                    <button type="button" onClick={() => pick(k)}>
                      <span className="mpv-list-date"><small>{monthShort.format(d)}</small><b>{dayNum.format(d)}</b></span>
                      <span><strong>{weekdayLong.format(d)}</strong><small>{s === 'cancelled' ? <del>{hours(o)}</del> : hours(o)}</small></span>
                      {s !== 'later' ? <em>{s === 'cancelled' ? 'Cancelled' : s === 'open' ? 'Open now' : 'Next'}</em> : null}
                    </button>
                    {o.cancelled ? null : <a href={ctx.googleCal(o)} target="_blank" rel="noopener noreferrer" aria-label={`Add ${longDate.format(d)} to Google Calendar`}><CalendarPlus size={19} aria-hidden="true" /></a>}
                  </div>
                </li>
              );
            })}
          </ol>
          {dates.length > FOLD + 1 ? (
            <button type="button" className="mpv-btn is-line mpv-more" aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? 'Show fewer dates' : `See all ${dates.length} dates`}</button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const MODES: { id: TravelMode; label: string; icon: LucideIcon }[] = [
  { id: 'driving', label: 'Drive', icon: Car },
  { id: 'transit', label: 'Transit', icon: Bus },
  { id: 'walking', label: 'Walk', icon: Footprints },
  { id: 'bicycling', label: 'Bike', icon: Bike },
];

/** Good-to-know facts, only the ones the listing states. */
function goodToKnow(m: Market): { icon: LucideIcon; title: string; detail: string }[] {
  const out: { icon: LucideIcon; title: string; detail: string }[] = [];
  const has = (re: RegExp) => m.amenities.find(a => re.test(a));
  const shelter = shelterOf(m);
  if (shelter !== 'unknown') out.push({ icon: Home, title: shelter === 'indoor' ? 'Indoors' : shelter === 'outdoor' ? 'Outdoors' : 'Indoors and out', detail: shelter === 'outdoor' ? 'Dress for the weather' : shelter === 'indoor' ? 'Under a roof' : 'Some of each' });
  const entry = has(/admission|ticket/i);
  if (entry) out.push({ icon: Ticket, title: cap(entry), detail: /free/i.test(entry) ? 'No ticket needed' : 'Check the organizer for prices' });
  const service = has(/service dog/i);
  if (service) out.push({ icon: Dog, title: cap(service), detail: 'Leave pets at home' });
  else if (m.petFriendly !== undefined) out.push({ icon: Dog, title: m.petFriendly ? 'Dogs welcome' : 'No dogs', detail: m.petFriendly ? 'Bring them on a leash' : 'Leave pets at home' });
  const kids = has(/kid|family|child/i);
  if (m.familyFriendly || kids) out.push({ icon: Users, title: 'Good for families', detail: kids ? cap(kids) : 'Listed as family friendly' });
  if (has(/accessib/i) || m.tags.some(t => /accessible/i.test(t))) out.push({ icon: Accessibility, title: 'Accessible', detail: 'Listed as accessible' });
  return out;
}

function GettingThere({ ctx }: { ctx: MarketCtx }) {
  const { market, quadrant } = ctx;
  const [mode, setMode] = useState<TravelMode>(market.transit && !market.parking ? 'transit' : 'driving');
  const [copied, setCopied] = useState(false);
  const away = market.tags.includes('outside-calgary');
  const at = marketCoords(market);
  const onMap = !away && !!at && at[0] > 50.88 && at[0] < 51.2 && at[1] > -114.27 && at[1] < -113.92;
  const address = market.address;
  const dest = market.coordinates ? `${market.coordinates.lat},${market.coordinates.lng}` : [market.venue, address].filter(Boolean).join(', ');
  const url = mode === 'driving' ? directionsUrl(market) : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=${mode}`;
  const parking = market.parking ?? (market.amenities.some(a => /free parking/i.test(a)) ? 'Free parking is listed for this market.' : market.amenities.some(a => /parking/i.test(a)) ? 'Parking is listed for this market.' : null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* blocked */ }
  };
  const info: Record<TravelMode, [string, string]> = {
    driving: ['Parking', parking ?? 'Parking details aren’t listed yet. Check posted signs when you arrive.'],
    transit: ['CTrain and bus', market.transit ?? 'No transit notes yet. The trip planner shows the buses and trains for your start point.'],
    walking: ['On foot', `Get the walking route to ${market.venue || market.title}${market.neighbourhood ? ` in ${market.neighbourhood}` : ''}.`],
    bicycling: ['By bike', 'Get a bike route from where you are. Bike parking isn’t listed.'],
  };
  const good = goodToKnow(market);

  return (
    <div className={`mpv-there${onMap ? '' : ' no-map'}`} data-reveal>
      <header>
        <h2 id="mpv-there-title">Getting there</h2>
        <div className="mpv-address">
          <MapPin size={22} aria-hidden="true" />
          <p>{market.venue ? <strong>{market.venue}</strong> : null}<span>{address}</span>{away ? <span>Outside Calgary</span> : market.neighbourhood ? <span>{market.neighbourhood}{quadrant ? `, ${quadrant}` : ''}</span> : null}</p>
          <button type="button" onClick={() => void copy()} aria-label="Copy address">{copied ? <Check size={19} aria-hidden="true" /> : <Copy size={19} aria-hidden="true" />}</button>
          <span className="mpv-sr" role="status">{copied ? 'Address copied' : ''}</span>
        </div>
      </header>

      <div className="mpv-travel">
        <div className="mpv-modes" role="group" aria-label="How are you getting there?">
          {MODES.map(m => (
            <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}><m.icon size={20} aria-hidden="true" />{m.label}</button>
          ))}
        </div>
        <div className="mpv-mode" key={mode}>
          <TravelArt mode={mode} active size={168} />
          <h3>{info[mode][0]}</h3>
          <p>{info[mode][1]}</p>
          <a className="mpv-btn is-sun" href={url} target="_blank" rel="noopener noreferrer"><Navigation size={18} aria-hidden="true" />{mode === 'transit' ? 'Plan a transit trip' : 'Get directions'}</a>
        </div>
      </div>

      {onMap ? <div className="mpv-map"><MarketMap markets={[market]} focusId={market.id} /></div> : null}

      {good.length ? (
        <ul className="mpv-good" aria-label="Good to know">
          {good.map((g, i) => (
            <li key={g.title} style={{ ['--i' as string]: i }}><g.icon size={24} aria-hidden="true" /><strong>{g.title}</strong><span>{g.detail}</span></li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Plan the visit: which day, what the weather's doing, and how to get there. */
export function MarketVisit({ ctx }: { ctx: MarketCtx }) {
  return (
    <section className="mp-visit" id="visit" aria-labelledby="mpv-title">
      <div className="mpv-wrap">
        <div data-reveal>
          <h2 id="mpv-title">{ctx.dates.length ? <>Pick your <mark>day</mark></> : <>Plan your <mark>visit</mark></>}</h2>
          <Dates key={ctx.market.id} ctx={ctx} />
        </div>
        <GettingThere key={ctx.market.id} ctx={ctx} />
      </div>
    </section>
  );
}
