import { useCityPlan } from './CityPlan';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import type { AgendaDay, AgendaItem } from '../../lib/discoveryCalendar';
import type { DiscoveryEntity, Neighbourhood } from '../../types/discovery';
import type { LivePulse } from '../../hooks/useLivePulse';
import { entityPath, startClock } from '../../lib/discovery';
import { timeAgo, weekendDays, type ExampleReport } from '../../lib/homeClaims';
import { StreetBlade, StreetRadar } from './StreetRadar';
import { INCIDENT_CATEGORIES } from '../../constants';
import { calgaryDateTimeFormat } from '../../lib/calgaryTz';

const fmt = (opts: Intl.DateTimeFormatOptions) => calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', ...opts });
const dayShort = fmt({ weekday: 'short' });
const dayNum = fmt({ day: 'numeric' });
const clock = fmt({ hour: 'numeric', minute: '2-digit' });


/** Venue line, unless the title already names it. */
const placeOf = (item: AgendaItem) => (item.place && !item.title.toLowerCase().includes(item.place.toLowerCase()) ? item.place : '');

function firstOf(days: AgendaDay[], kind: AgendaItem['kind']) {
  for (const d of days) { const hit = d.items.find(i => i.kind === kind); if (hit) return hit; }
  return undefined;
}

/** Pin colours on the radar, same as the live map's categories. */
const LEGEND = INCIDENT_CATEGORIES.filter(c => c.value !== 'emergency');

/**
 * Community Watch in one picture: a radar centred where Calgary's quadrants
 * meet, carrying the live map's real pins from the last 24 hours, under a
 * street blade. No stock photo, and nothing on it is invented: with no pins
 * the radar simply sweeps an empty city.
 */
function WatchRadar({ pins, count, featured = false }: { pins: ExampleReport[]; count: string | null; featured?: boolean }) {
  const onRadar = pins.filter(p => Number.isFinite(p.lat)).length;
  return (
    <span className={`h-watch2${featured ? ' h-watch2-featured' : ''}`} aria-hidden="true">
      <StreetRadar pins={pins} />
      <StreetBlade />
      <span className="h-watch2-count"><span className="h-pulse" />{count ?? 'Live map'}</span>
      <span className="h-watch2-legend">{LEGEND.map(c => <i key={c.value} style={{ ['--c' as string]: c.color }}>{c.label}</i>)}</span>
      <span className="h-watch2-note">{onRadar ? `Last 24 h · plotted from Centre St & Centre Ave` : 'Centre St & Centre Ave, where the quadrants meet'}</span>
    </span>
  );
}

const QUAD_PIN: Record<string, [number, number]> = { NW: [62, 40], NE: [178, 40], SW: [62, 114], SE: [178, 114] };
const QUAD_RECT: Record<string, [number, number]> = { NW: [0, 0], NE: [120, 0], SW: [0, 75], SE: [120, 75] };


function QuadrantMap({ quadrant }: { quadrant?: string }) {
  const q = quadrant?.toUpperCase();
  const rect = q ? QUAD_RECT[q] : undefined;
  const [px, py] = (q && QUAD_PIN[q]) || [120, 75];
  return (
    <svg className="h-mini-map" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="h-streets" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16,0H0V16" /></pattern>
        <pattern id="h-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0,0V7" /></pattern>
      </defs>
      <rect width="240" height="150" className="h-mini-ground" />
      <rect width="240" height="150" fill="url(#h-streets)" />
      {rect ? <><rect x={rect[0]} y={rect[1]} width="120" height="75" className="h-mini-lit" /><rect x={rect[0]} y={rect[1]} width="120" height="75" fill="url(#h-hatch)" /></> : null}
      <path className="h-mini-bow" d="M-4,52 C30,46 60,74 96,70 S140,62 158,80 S188,124 244,138" />
      <path className="h-mini-axis" d="M120,0V150M0,75H240" />
      <text x="8" y="16">NW</text><text x="214" y="16">NE</text><text x="8" y="142">SW</text><text x="216" y="142">SE</text>
      <g transform={`translate(${px} ${py + 10})`}><g className="h-mini-pin">
        <path d="M0,0C-6,-8 -10,-13 -10,-19A10,10 0 1 1 10,-19C10,-13 6,-8 0,0Z" />
        <circle cy="-19" r="3.6" />
      </g></g>
    </svg>
  );
}

export function Envelope({ day = "MON" }: { day?: string }) {
  return (
    <svg className="h-envelope" viewBox="0 0 220 140" aria-hidden="true" focusable="false">
      <rect x="8" y="16" width="204" height="116" rx="10" className="h-env-body" />
      <path className="h-env-fold" d="M8,130L88,72M212,130L132,72" />
      <path className="h-env-flap" d="M10,22L110,86L210,22" />
      <rect x="168" y="26" width="32" height="38" rx="2" className="h-env-stamp" />
      <path className="h-env-tower" d="M184,58V40M180,40H188M181,44H187" />
      <g className="h-env-post" transform="rotate(-14 150 66)">
        <circle cx="150" cy="66" r="31" className="h-env-ring-outer" />
        <circle cx="150" cy="66" r="21" />
        <circle cx="150" cy="66" r="11" className="h-env-ring-home" />
        <text x="150" y="69.5" textAnchor="middle">{day}</text>
        <path className="h-env-cancel" d="M30,52q10,-6 20,0t20,0t20,0t20,0M30,64q10,-6 20,0t20,0t20,0t20,0M30,76q10,-6 20,0t20,0t20,0t20,0" />
      </g>
    </svg>
  );
}

/* ── Phone strips: one row per way in, a live mini-artwork on the left ── */

function MiniMarket({ day, time }: { day?: string; time?: string }) {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <rect width="96" height="96" fill="#fff5cc" />
      {Array.from({ length: 6 }, (_, i) => <rect key={i} x={i * 16} y="0" width="16" height="22" fill={i % 2 ? '#fff' : '#1554d1'} />)}
      {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${i * 16},21a8,8 0 0 0 16,0Z`} fill={i % 2 ? '#fff' : '#1554d1'} stroke="#151515" strokeWidth="2" />)}
      <path d="M0,21H96" stroke="#151515" strokeWidth="2" />
      <text x="48" y="64" textAnchor="middle" className="h-mini-big">{(day ?? 'MKT').toUpperCase()}</text>
      {time ? <text x="48" y="82" textAnchor="middle" className="h-mini-small">{time}</text> : null}
    </svg>
  );
}

function MiniTicket({ day, num }: { day?: string; num?: string }) {
  return (
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <rect width="96" height="96" fill="#bdf1f9" />
      <g transform="rotate(-8 48 50)">
        <path d="M18,20H78V42A7,7 0 0 0 78,56V80H18V56A7,7 0 0 0 18,42Z" fill="#1554d1" stroke="#151515" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M26,49H70" stroke="#fff" strokeWidth="1.5" strokeDasharray="3 3" opacity=".6" />
        <text x="48" y="37" textAnchor="middle" className="h-mini-small h-mini-light">{(day ?? 'NEXT').toUpperCase()}</text>
        <text x="48" y="74" textAnchor="middle" className="h-mini-big h-mini-light">{num ?? '→'}</text>
      </g>
    </svg>
  );
}

function Strip({ to, n, name, className, art, children }: { to: string; n: string; name: string; className: string; art: ReactNode; children: ReactNode }) {
  return (
    <li className={`h-strip ${className}`}>
      <Link to={to}>
        <span className="h-strip-art">{art}</span>
        <span className="h-strip-text">
          <small><strong>{n}　{name}</strong></small>
          {children}
        </span>
        <span className="h-strip-go" aria-hidden="true"><ArrowUpRight size={16} /></span>
      </Link>
    </li>
  );
}

/**
 * A one-glance tour of what the site holds, each card carrying a real,
 * current example: a market actually on this weekend, an event actually
 * listed, the newest public report placed at its real location. A card whose
 * example isn't available just describes the feature; nothing is filled in.
 */
export function WhatsHere({ days, entities, pulse }: { days: AgendaDay[]; entities: readonly DiscoveryEntity[]; pulse: LivePulse }) {
  const weekend = weekendDays(days);
  const weekendMarket = firstOf(weekend, 'market');
  const market = weekendMarket ?? firstOf(days, 'market');
  const event = firstOf(days, 'event');
  const eventDate = event ? new Date(Math.max(Date.now(), Date.parse(event.start))) : undefined;
  const hoods = entities.filter((e): e is Neighbourhood => e.kind === 'neighbourhood');
  const { area } = useCityPlan();
  const chosen = hoods.find(h => h.title === area);
  const hood = chosen ?? hoods[Number(days[0].date.slice(-2)) % hoods.length];
  const { example: report, status, total, capped, checkedAt } = pulse.reports;
  const liveCount = status === 'ready' && total ? `${total}${capped ? '+' : ''} report${total === 1 ? '' : 's'} · 24 h` : null;

  return (
    <section className="h-ways" aria-labelledby="h-ways-title">
      <div className="h-ways-head">
        <div className="city-line"><span>Discover Calgary</span><Link to="/search">Search <ArrowUpRight size={15}/></Link></div>
        <h2 id="h-ways-title">One city, <span>five ways in.</span></h2>
        <span className="h-ways-swipe" aria-hidden="true">Swipe →</span>
      </div>


      <ol className="h-strips">
        <Strip to={market ? market.to : '/markets'} n="01" name="Markets" className="h-strip-market"
          art={<MiniMarket day={market ? dayShort.format(new Date(market.start)) : undefined} time={market ? clock.format(new Date(market.start)) : undefined} />}>
          {market ? <><b>{market.title}</b><em>{weekendMarket ? 'This weekend' : 'Next up'}{placeOf(market) ? ` · ${placeOf(market)}` : ''}</em></> : <b>Browse every market</b>}
        </Strip>
        <Strip to={event ? event.to : '/events'} n="02" name="Events" className="h-strip-event"
          art={<MiniTicket day={eventDate ? dayShort.format(eventDate) : undefined} num={eventDate ? dayNum.format(eventDate) : undefined} />}>
          {event ? <><b>{event.title}</b><em>{Date.parse(event.start) < Date.now() ? "This week" : startClock(event.start, clock)}{placeOf(event) ? ` · ${placeOf(event)}` : ''}</em></> : <b>See what’s listed</b>}
        </Strip>
        <li className="h-street">
          <Link to="/community">
            <WatchRadar pins={pulse.reports.recent ?? []} count={liveCount} featured />
            <span className="h-street-text">
              <small><b className="h-street-n">03</b> <strong>Community Watch</strong> <span className="h-street-free">Free</span></small>
              <b className="h-street-title">What’s happening on <span>your street?</span></b>
              <span className="h-street-say">Check road closures, outages and reports from neighbours and city sources.</span>
              {report ? (
                <span className="h-street-latest">
                  <small><span className="h-pulse" aria-hidden="true" /> Latest{report.neighborhood && !report.title.includes(report.neighborhood) ? ` · ${report.neighborhood}` : ''} · {timeAgo(report.timestamp, checkedAt ?? report.timestamp)}</small>
                  <b>{report.title}</b>
                </span>
              ) : null}
              <span className="h-street-cta">Open Community Watch <ArrowUpRight size={17} /></span>
            </span>
          </Link>
        </li>
        <Strip to={hood ? entityPath(hood) : '/neighbourhoods'} n="04" name="Neighbourhoods" className="h-strip-hood" art={<QuadrantMap quadrant={hood?.quadrant} />}>
          <b>{hood ? hood.title : 'Explore by quadrant'}</b>
          <em>{hood ? `${chosen ? 'Your area' : 'Today’s pick'} · ${hood.quadrant}` : 'NW · NE · SW · SE'}</em>
        </Strip>
        <Strip to="/plans?email=monday#emails" n="05" name="Monday digest" className="h-strip-mail" art={<Envelope />}>
          <b>What was reported near home</b>
          <em>15-min walk · 3 km · 10 km</em>
        </Strip>
      </ol>
    </section>
  );
}
