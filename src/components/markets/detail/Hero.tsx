import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, Check, ChevronLeft, ExternalLink, MapPin, Maximize2, Navigation, Share2, X } from 'lucide-react';
import type { MarketCtx } from './useMarketDetail';
import type { Market, MarketOccurrence } from '../../../types/discovery';
import {
  countdown, dayNum, directionsUrl, hours, isIndoor, isOpen, monthDay, monthShort, nextOpen, relativeDay, shortClock, shortName, weekdayLong, weekdayShort,
} from '../../../lib/marketDays';
import { openLeft } from '../MarketsPhone';
import { listingImageSrc } from '../../../lib/organizations';
import { calgaryDateTimeFormat } from '../../../lib/calgaryTz';
import { describeSky } from '../../../lib/weatherCodes';
import { moonPhase } from '../../../lib/sky';
import { useSkyOverlayRegistration } from '../../../lib/skyOverlay';
import { TEAR } from '../../home/HomeHero';
import { emblemKind } from '../v3/assets/browse-art';
import { PlazaCrowd, Snowfall } from '../v3/assets/hero-art';
import {
  FrontGlow, HeroHorizon, HeroSky, MarketFront, PartnerSeal,
  type FrontGoods, type FrontHue, type FrontStyle, type HeroPhase, type HeroVariant, type LightState,
} from './assets/hero-art';
import '../../../styles/market-page/hero.css';

const HOUR = 3_600_000;
const tz = 'America/Edmonton';
const hourOf = calgaryDateTimeFormat('en-CA', { timeZone: tz, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
const monthOf = calgaryDateTimeFormat('en-CA', { timeZone: tz, month: 'numeric' });
const monthLong = calgaryDateTimeFormat('en-CA', { timeZone: tz, month: 'long', year: 'numeric' });
const fullDay = calgaryDateTimeFormat('en-CA', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric' });

/** Calgary sunrise and sunset by month, local clock hours (approximate, enough to pick a sky). */
const SUN: [number, number][] = [[8.5, 16.8], [7.9, 17.6], [7.6, 19.2], [6.9, 20.3], [5.9, 21.1], [5.3, 21.8], [5.6, 21.6], [6.4, 20.8], [7.3, 19.6], [8, 18.4], [7.8, 16.8], [8.5, 16.4]];

function phaseAt(now: Date): HeroPhase {
  const [h, m] = hourOf.format(now).split(':').map(Number);
  const t = h + m / 60;
  const [rise, set] = SUN[(Number(monthOf.format(now)) || 1) - 1];
  if (Math.abs(t - set) < .6 || Math.abs(t - rise) < .5) return 'dusk';
  return t > rise && t < set ? 'day' : 'night';
}

const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const HUES: FrontHue[] = ['yellow', 'cyan', 'red', 'blue', 'green'];

/** Which front we draw for this market, from its own tags, venue and title. */
function frontOf(m: Market): { style: FrontStyle; goods: FrontGoods; noun: string } {
  const kind = emblemKind(m);
  const indoor = isIndoor(m) || m.tags.some(t => /indoor/i.test(t));
  const quonset = /quonset/i.test(`${m.venue} ${m.title}`);
  switch (kind) {
    case 'lights': return { style: quonset ? 'quonset' : indoor ? 'chalet' : 'gate', goods: 'holiday', noun: /craft/i.test(m.title) ? 'holiday craft fair' : 'holiday market' };
    case 'night': return { style: 'gate', goods: 'food', noun: 'night market' };
    case 'vintage': return { style: quonset ? 'quonset' : 'hall', goods: 'vintage', noun: 'flea market' };
    case 'produce': return { style: quonset ? 'quonset' : indoor ? 'barn' : 'gate', goods: 'produce', noun: 'farmers’ market' };
    case 'craft': return { style: quonset ? 'quonset' : indoor || /makers/i.test(m.title) ? 'gallery' : 'gate', goods: 'craft', noun: 'makers market' };
    case 'hall': return { style: quonset ? 'quonset' : 'hall', goods: 'food', noun: /food hall/i.test(m.tags.join(' ')) ? 'food hall and market' : 'public market' };
    case 'winter': return { style: indoor ? 'chalet' : 'gate', goods: 'general', noun: 'winter market' };
    default: return { style: quonset ? 'quonset' : indoor ? 'hall' : 'gate', goods: 'general', noun: 'market' };
  }
}

/** The name that fits a sign: "Chinook Blast", "Festive Foothills", "Little Modern". */
function signName(m: Market) {
  const base = shortName(m);
  let t = base.replace(/\s+by\s+.*$/i, '').replace(/\s+[—–-]\s+.*$/, '').replace(/\s+20\d\d$/, '').trim();
  if (t.length > 24 && / at /.test(t)) t = t.split(' at ')[0];
  t = t.replace(/\s+(?:Weekend|Holiday|Christmas|Craft|Art|Artisan|Winter|Night|Makers)?\s*(?:Market|Fair)$/i, '').replace(/\s+(?:Christmas|Holiday|Art|Craft|Winter)$/i, '').trim();
  return t.length >= 3 ? t : base;
}

/** "Opens in 11 h 9 min", only inside a day. */
function opensIn(next: MarketOccurrence, now: Date) {
  const ms = Date.parse(next.start) - now.getTime();
  if (ms <= 0 || ms >= 24 * HOUR) return null;
  const h = Math.floor(ms / HOUR), m = Math.round((ms % HOUR) / 60_000);
  return `Opens in ${h ? `${h} h` : ''}${h && m ? ' ' : ''}${m || !h ? `${m} min` : ''}`;
}

/** Dev server only: ?now=ISO to review open and closed states, ?partner=1|0, ?wx=snow. */
function devOverrides(): { now?: Date; partner?: boolean; wx?: string } {
  if (!import.meta.env?.DEV || typeof window === 'undefined') return {};
  const q = new URLSearchParams(window.location.search);
  const at = q.get('now') ? Date.parse(q.get('now')!) : NaN;
  return { now: Number.isFinite(at) ? new Date(at) : undefined, partner: q.has('partner') ? q.get('partner') !== '0' : undefined, wx: q.get('wx') ?? undefined };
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

/** Pointer + scroll parallax written to CSS vars on the hero (no re-renders). */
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

/** Add to calendar: .ics for Apple and Outlook, or Google Calendar. */
function CalendarButton({ ctx, next, day }: { ctx: MarketCtx; next: MarketOccurrence; day: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="mph-calwrap" ref={wrap}>
      <button type="button" className="mph-btn is-side" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(o => !o)}>
        <CalendarPlus size={19} aria-hidden="true" /><span>Calendar</span>
      </button>
      {open ? (
        <div className="mph-calmenu" role="group" aria-label={`Add ${day} to your calendar`}>
          <p>Add {day}</p>
          <button type="button" onClick={() => { ctx.download(); setOpen(false); }}>Apple or Outlook</button>
          <a href={ctx.googleCal(next)} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>Google Calendar <ExternalLink size={14} aria-hidden="true" /></a>
        </div>
      ) : null}
    </div>
  );
}

/** The organizer's photo, framed like a print pinned to the scene; tap to see it whole. Credit always printed. */
function PhotoPrint({ src, alt, credit }: { src: string; alt: string; credit: string }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const by = credit.replace(/^(Image|Photo):\s*/i, '');
  return (
    <>
      <figure className="mph-print">
        <button type="button" className="mph-print-btn" onClick={() => dlg.current?.showModal()} aria-label={`See the full image: ${alt}`}>
          <span className="mph-print-img"><img src={src} alt="" aria-hidden="true" className="is-fill" /><img src={src} alt={alt} decoding="async" fetchPriority="high" /></span>
          <Maximize2 className="mph-print-zoom" size={16} aria-hidden="true" />
        </button>
        <figcaption>Photo: {by}</figcaption>
      </figure>
      <dialog className="mph-lightbox" ref={dlg} onClick={e => { if (e.target === dlg.current) dlg.current?.close(); }} aria-label={alt}>
        <img src={src} alt={alt} />
        <p>Photo: {by}</p>
        <button type="button" onClick={() => dlg.current?.close()} aria-label="Close"><X size={20} /></button>
      </dialog>
    </>
  );
}

/**
 * The top of every market page. Answers in one look: is it open right now
 * (live, ticking), the next date and hours, where, and one tap to get there,
 * save it or share it. The scene is this market's own front with its name in
 * lights; the lights come on when it's open. Claimed markets wear the
 * CalgaryWatch Partner seal.
 */
export function MarketHero({ ctx }: { ctx: MarketCtx }) {
  useSkyOverlayRegistration();
  const ref = useRef<HTMLElement>(null);
  const variant = useVariant();
  useParallax(ref);
  const dev = useMemo(devOverrides, []);
  const { market } = ctx;
  const now = dev.now ?? ctx.tick;
  const next = dev.now ? nextOpen(market, ctx.occurrences, now) : ctx.next;
  const open = isOpen(next, now);
  const verified = dev.partner ?? ctx.verified;

  useEffect(() => {
    const site = ref.current?.closest('.cw-site');
    site?.setAttribute('data-sky-tone', 'light');
    return () => site?.removeAttribute('data-sky-tone');
  }, []);

  const soon = next && !open ? opensIn(next, now) : null;
  const state: LightState = !next ? 'none' : open ? 'open' : soon ? 'soon' : 'later';
  const phase = phaseAt(now);
  const front = frontOf(market);
  const hue = HUES[hash(market.id) % HUES.length];
  const current = ctx.weather.current;
  const snowing = dev.wx === 'snow' || (current ? describeSky(current.code, current.isDay).icon === 'snow' : false);
  const month = Number(monthOf.format(now));
  const snowyGround = snowing || front.goods === 'holiday' || month === 12 || month <= 2;

  const q = ctx.quadrant;
  const outside = market.tags.some(t => /outside-calgary/i.test(t));
  const kicker = [ctx.kind === 'Holiday' ? null : ctx.kind, front.noun].filter(Boolean).join(' ');
  const kickerText = kicker.charAt(0).toUpperCase() + kicker.slice(1) + (isIndoor(market) || market.tags.some(t => /indoor/i.test(t)) ? ', indoors' : '');
  const venue = market.venue && !market.title.toLowerCase().includes(market.venue.toLowerCase()) ? market.venue : null;
  const name = shortName(market);
  const sign = signName(market);
  const titleLen = market.title.length;

  const left = open && next ? openLeft(next, now) : null;
  const start = next ? new Date(next.start) : null;
  const rel = next ? relativeDay(next.start, now) : '';
  const nearDay = rel === 'Today' || rel === 'Tomorrow';
  const more = Math.max(0, ctx.confirmed - 1);
  const cancelledFirst = ctx.dates[0]?.cancelled && (!next || Date.parse(ctx.dates[0].start) < Date.parse(next.start)) ? ctx.dates[0] : null;
  const chalk = !next || !start ? undefined : open ? ['Open', 'now'] : rel === 'Today' ? ['Today', shortClock(next.start)] : [weekdayShort.format(start), monthDay.format(start)];

  const pill = !next
    ? { tone: 'quiet', text: ctx.dates.length ? 'Dates cancelled' : 'No dates posted yet' }
    : open ? { tone: 'open', text: 'Open now' }
    : soon ? { tone: 'soon', text: soon }
    : { tone: 'later', text: rel === 'Tomorrow' ? 'Opens tomorrow' : `Next open ${countdown(next, now).toLowerCase()}` };
  const statusLine = open ? left!.text : null;

  const photo = ctx.photo ?? (ctx.art?.credit ? ctx.art : null);
  const since = market.ownerVerifiedAt ? monthLong.format(new Date(market.ownerVerifiedAt)) : null;
  const runBy = ctx.org?.title || market.organizer;

  return (
    <section
      ref={ref}
      className={`mp-hero is-${state} is-${phase}${verified ? ' is-partner' : ''}${photo ? ' has-photo' : ''}${snowyGround ? ' is-snowy' : ''}`}
      aria-labelledby="mph-title"
      style={{ ['--mph-hue' as string]: `var(--mph-${hue})` } as CSSProperties}
    >
      <div className="mph-bg" aria-hidden="true">
        <div className="mph-layer is-sky"><HeroSky phase={phase} variant={variant} moonPhase={moonPhase(now)} /></div>
        {snowing ? <Snowfall intensity={1} /> : null}
      </div>

      <div className="mph-copy">
        <nav className="mph-crumbs" aria-label="Breadcrumb">
          <Link to="/" className="mph-crumb-home">Home</Link><span aria-hidden="true" className="mph-crumb-home">/</span>
          <Link to="/markets"><ChevronLeft size={16} aria-hidden="true" className="mph-crumb-back" />Markets</Link>
          <span aria-hidden="true" className="mph-crumb-home">/</span>
          <span aria-current="page" className="mph-crumb-home">{name}</span>
        </nav>

        <p className="mph-status" aria-live="polite">
          <span className={`mph-pill is-${pill.tone}`}>{pill.tone === 'open' ? <span className="mph-dot" aria-hidden="true" /> : null}{pill.text}</span>
          {statusLine ? <span className="mph-status-line">{statusLine}</span> : null}
        </p>

        <p className="mph-kicker">{kickerText}</p>
        <h1 id="mph-title" className={titleLen > 34 ? 'is-xlong' : titleLen > 20 ? 'is-long' : undefined}>{market.title}</h1>
        <p className="mph-where">
          <MapPin size={17} aria-hidden="true" />
          <span>
            {market.neighbourhood || 'Calgary'}
            {q ? <b className="mph-quad">{q}</b> : null}
            {outside ? <span className="mph-out">Outside Calgary</span> : null}
            {venue ? <><span className="mph-sep" aria-hidden="true"> · </span><span className="mph-venue">{venue}</span></> : null}
          </span>
        </p>
      </div>

      <div className="mph-scene">
        <div className="mph-layer is-horizon"><HeroHorizon phase={phase} variant={variant} /></div>
        <div className="mph-plaza" aria-hidden="true" />
        <PlazaCrowd busy={open} />
        <div className="mph-front">
          <FrontGlow state={state} phase={phase} />
          <MarketFront style={front.style} goods={front.goods} hue={hue} name={sign} state={state} chalk={chalk} snowy={snowyGround} seed={hash(market.id)} />
          {verified ? <div className="mph-seal"><PartnerSeal size={variant === 'desk' ? 150 : 84} /></div> : null}
        </div>
        {photo ? <PhotoPrint src={listingImageSrc(photo)} alt={photo.alt || `${market.title}, from the organizer`} credit={photo.credit || runBy} /> : null}
      </div>

      <div className="mph-cardslot">
        <article className={`mph-card is-${state}`} aria-label="When and where">
          {next && start ? (
            <div className="mph-when">
              <span className="mph-tile" aria-hidden="true">
                <small>{weekdayShort.format(start)}</small><b>{dayNum.format(start)}</b><small>{monthShort.format(start)}</small>
              </span>
              <div className="mph-when-text">
                <p className="mph-when-day">{nearDay ? rel : fullDay.format(start)}{nearDay ? <span>, {fullDay.format(start).replace(/^\w+, /, '')}</span> : null}</p>
                <p className="mph-when-hours">{hours(next).replace('–', ' to ')}</p>
                <p className="mph-when-more">
                  {ctx.pattern?.weekly ? <span>Usually {ctx.pattern.dayText}</span> : ctx.confirmed === 1 ? <span>One day only</span> : null}
                  {more ? <a href="#visit">{more} more {more === 1 ? 'date' : 'dates'}</a> : null}
                </p>
              </div>
            </div>
          ) : (
            <div className="mph-when is-none">
              <div className="mph-when-text">
                <p className="mph-when-day">{ctx.dates.length ? 'Every listed date is cancelled' : 'Next date to be announced'}</p>
                <p className="mph-when-note">
                  {ctx.dates.length ? 'Watch this page for new dates.' : `${runBy || 'The organizer'} hasn’t posted one yet.`}
                  {ctx.organizerSite ? <> <a href={ctx.organizerSite} target="_blank" rel="noopener noreferrer">Check their site <ExternalLink size={13} aria-hidden="true" /></a></> : null}
                </p>
              </div>
            </div>
          )}

          {open && left && next ? (
            <div className="mph-day" role="img" aria-label={`${Math.round(left.done * 100)}% of today’s hours gone`}>
              <span style={{ transform: `scaleX(${left.done})` }} />
              <small>{shortClock(next.start)}</small><small>{shortClock(next.end)}</small>
            </div>
          ) : null}

          {cancelledFirst ? <p className="mph-cancel">{weekdayLong.format(new Date(cancelledFirst.start))}, {monthDay.format(new Date(cancelledFirst.start))} is cancelled.</p> : null}


          <div className="mph-actions">
            <a className="mph-btn is-go" href={directionsUrl(market)} target="_blank" rel="noopener noreferrer">
              <Navigation size={19} aria-hidden="true" /><span>Directions</span>
            </a>
            {next && start ? <CalendarButton ctx={ctx} next={next} day={nearDay ? rel.toLowerCase() : `${weekdayShort.format(start)}, ${monthDay.format(start)}`} /> : null}
            <button type="button" className="mph-btn is-side" onClick={() => void ctx.share()}>
              {ctx.shared ? <Check size={19} aria-hidden="true" /> : <Share2 size={19} aria-hidden="true" />}<span>{ctx.shared ? 'Copied' : 'Share'}</span>
            </button>
          </div>

          {verified ? (
            <p className="mph-partnerline">
              <span className="mph-partnerline-mark" aria-hidden="true"><Check size={13} strokeWidth={3.5} /></span>
              <span><strong>CalgaryWatch Partner.</strong> Confirmed by {runBy || 'the organizer'}{since ? `, partner since ${since}` : ''}.</span>
            </p>
          ) : null}
        </article>
      </div>

      <svg className="mph-tear" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d={TEAR} transform="translate(0 -5)" className="mph-tear-shade" />
        <path d={TEAR} className="mph-tear-paper" />
      </svg>
    </section>
  );
}
