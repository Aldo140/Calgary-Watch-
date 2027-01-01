import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Mail } from 'lucide-react';
import type { MarketCtx } from './useMarketDetail';
import { entityPath } from '../../../lib/discovery';
import { isOpen, relativeDay, shortClock, statusLine, weekdayLong, monthDay, directionsUrl } from '../../../lib/marketDays';
import { toSlug } from '../../../lib/communityRank';
import { CALGARY_COMMUNITIES } from '../../../data/calgaryCommunities';
import { SourceBadge } from '../../entity/EntityDetail';
import { MarketEmblem } from '../v3/assets/browse-art';
import {
  AroundCompass, AroundDayOut, AroundDirectionsIcon, AroundHoodFragment, AroundSaveIcon, AroundShareIcon, type AroundQuadrant,
} from './assets/around-art';
import '../../../styles/markets-v3/assets.css';
import '../../../styles/market-page/around.css';

/**
 * The phone dock shows once the hero has scrolled away, and steps aside when
 * the sources footer (`end`) comes into view so it never sits on the links.
 */
function useDock() {
  const end = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const hero = document.querySelector('.mp-hero');
      const past = hero ? hero.getBoundingClientRect().bottom < 80 && window.scrollY > 200 : window.scrollY > 500;
      const atEnd = !!end.current && end.current.getBoundingClientRect().top < window.innerHeight - 40;
      setShown(past && !atEnd);
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(check); };
    check();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, []);
  return { end, shown };
}

export function MarketAround({ ctx }: { ctx: MarketCtx }) {
  const { market, now, tick, next, sameDay, hood, community, quadrant, others } = ctx;
  const { end, shown } = useDock();

  const rel = next ? relativeDay(next.start, now) : '';
  const dayName = !next ? '' : rel === 'Today' ? 'today' : rel === 'Tomorrow' ? 'tomorrow' : `${weekdayLong.format(new Date(next.start))}, ${monthDay.format(new Date(next.start))}`;
  // Only communities the 311 rankings know about get a check link (industrial areas and districts don't).
  const check = community && CALGARY_COMMUNITIES.some(c => toSlug(c.name) === community.slug) ? community : null;
  const place = [market.neighbourhood, quadrant].filter(Boolean).join(' ') || 'Calgary';

  return (
    <section className="mp-around" aria-label={`Around ${market.title}`}>
      <div className="mpa-wrap">
        <div className="mpa-block mpa-plan" data-reveal>
          <header className="mpa-head">
            <div>
              <h2>Make a day of it</h2>
              <p>
                {!next ? 'No market date is confirmed yet, but there is plenty else on in Calgary.'
                  : sameDay.length ? `Also on ${dayName}. Free ones are marked.`
                  : `Nothing else is listed for ${dayName} yet.`}
              </p>
            </div>
            <AroundDayOut quiet={!sameDay.length} className="mpa-day-art" />
          </header>
          {sameDay.length ? (
            <ul className="mpa-events">
              {sameDay.map(e => (
                <li key={e.id}>
                  <Link to={entityPath(e)}>
                    <time dateTime={e.start}>{shortClock(e.start) === '12 a.m.' ? 'All day' : shortClock(e.start)}</time>
                    <span>
                      <strong>{e.title}</strong>
                      <small>{e.venue || e.neighbourhood}</small>
                      {e.pricing === 'free' ? <em>Free</em> : null}
                    </span>
                    <ArrowUpRight size={18} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          <Link className="mpa-more" to="/events">{sameDay.length ? 'Every event' : 'See what’s on'} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>

        <div className="mpa-block mpa-hoodcard" data-reveal>
          <div className="mpa-map">
            <AroundHoodFragment quadrant={quadrant as AroundQuadrant | null} />
            <span className="mpa-place">{place}</span>
          </div>
          <div className="mpa-hoodbody">
            <h2>The neighbourhood</h2>
            <ul>
              {hood ? (
                <li><Link to={entityPath(hood.hood)}>
                  <span><b>{hood.nearby ? `Next door: ${hood.hood.title}` : `Explore ${hood.hood.title}`}</b><small>Places, plans and what’s new {hood.nearby ? 'nearby' : 'around the market'}.</small></span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </Link></li>
              ) : null}
              {check ? (
                <li><Link to={`/check-your-community/${check.slug}`}>
                  <span><b>Know {check.name}</b><small>Community awareness: what neighbours report to 311, beside other communities.</small></span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </Link></li>
              ) : null}
              <li><Link to="/map" className="mpa-livemap">
                <AroundCompass />
                <span><b>Check the live map</b><small>Traffic, weather and reports before you head out.</small></span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </Link></li>
            </ul>
          </div>
        </div>

        <div className="mpa-block mpa-others" data-reveal>
          <h2>{others.length ? 'Other markets coming up' : 'More Calgary markets'}</h2>
          {others.length ? (
            <ul>
              {others.map(({ m, n }) => (
                <li key={m.id}>
                  <Link to={entityPath(m)}>
                    <MarketEmblem market={m} open={isOpen(n, tick)} />
                    <span>
                      <small className={isOpen(n, tick) ? 'is-open' : undefined}>{statusLine(n, tick)}</small>
                      <strong>{m.title}</strong>
                      {m.neighbourhood ? <em>{m.neighbourhood}</em> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p>No other dates are confirmed right now.</p>}
          <Link className="mpa-more" to="/markets">Every market <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>

        <div className="mpa-block mpa-trust" ref={end}>
          <SourceBadge entity={market} />
          <div className="mpa-correct">
            <p><b>Something out of date?</b> Tell us and we’ll check it.</p>
            <a href={`mailto:aldo@calgarywatch.ca?subject=${encodeURIComponent(`Correction: ${market.title}`)}`}><Mail size={17} aria-hidden="true" /> Suggest a correction</a>
          </div>
        </div>
      </div>

      <div className={`mpa-dock${shown ? ' is-shown' : ''}`} role="group" aria-label="Plan your visit">
        <a className="is-main" href={directionsUrl(market)} target="_blank" rel="noopener noreferrer"><AroundDirectionsIcon /> Directions</a>
        {next ? <a href={ctx.googleCal(next)} target="_blank" rel="noopener noreferrer" aria-label="Save to calendar"><AroundSaveIcon /> Save</a> : null}
        <button type="button" onClick={() => void ctx.share()}><AroundShareIcon done={ctx.shared} /> <span aria-live="polite">{ctx.shared ? 'Copied' : 'Share'}</span></button>
      </div>
    </section>
  );
}
