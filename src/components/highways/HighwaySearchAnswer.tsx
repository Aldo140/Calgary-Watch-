import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { ALBERTA_511_MAP, CORRIDORS, HIGHWAYS_PATH, corridorPath, driveTime, type HighwayAnswer } from '../../lib/highways';
import { useHighways } from '../../hooks/useHighways';
import { LevelPill, RouteStrip, Shield, corridorSnap, snapshotAge, statusLine } from './HighwayParts';
import '../../styles/highways.css';

/**
 * /search answer for "edmonton to calgary highway", "trans canada", "road
 * conditions": live 511 conditions for the route, right at the top, with the
 * full report one tap away.
 */
export function HighwaySearchAnswer({ answer }: { answer: HighwayAnswer }) {
  const state = useHighways();
  const age = snapshotAge(state);
  const routes = answer.overview ? CORRIDORS : answer.corridors;
  const many = routes.length > 2;
  return (
    <section className="bp-section sx-group hw-answer" aria-labelledby="sx-highways">
      <div className="bp-head">
        <h2 id="sx-highways">Highway <span>conditions</span></h2>
        <Link className="bp-link" to={HIGHWAYS_PATH}>All routes <ArrowRight size={15} aria-hidden="true" /></Link>
      </div>
      <ul className={`hw-answer-list${many ? ' hw-answer-many' : ''}`}>
        {routes.map(c => {
          const line = statusLine(state, c);
          const reverse = answer.reverse && !answer.overview;
          const title = reverse ? `${c.to} to Calgary` : c.title;
          return (
            <li key={c.id}>
              <Link to={`${corridorPath(c)}${reverse ? '?from=far' : ''}`} className={`hw-answer-card hw-tone-${line.level < 0 ? 'none' : line.level}`}>
                <span className="hw-answer-top">
                  <span className="hw-shields">{c.shields.map(n => <Shield key={n} n={n} size={many ? 26 : 32} />)}</span>
                  <span className="hw-answer-name"><strong>{title}</strong><small>{c.km} km · about {driveTime(c.minutes)} in good conditions</small></span>
                  <ArrowUpRight size={20} aria-hidden="true" className="hw-arrow" />
                </span>
                <span className="hw-answer-status"><LevelPill level={line.level} /> <span>{line.text}</span></span>
                {!many ? <RouteStrip corridor={c} snap={corridorSnap(state, c)} reverse={reverse} compact /> : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="hw-answer-src">
        {age ? <span className={age.stale ? 'hw-late' : undefined}>{age.stale ? 'Late: ' : ''}{age.text}.</span> : null}{' '}
        Before you go, check the <a href={ALBERTA_511_MAP} target="_blank" rel="noopener noreferrer">511 Alberta map</a> or call 511.
      </p>
    </section>
  );
}
