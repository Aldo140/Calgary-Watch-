/**
 * Week planner art (placeholders). The asset agent upgrades the drawings and
 * motion; export names and props stay. Brief: docs/markets-v3/briefs/week.md.
 * Motion classes (wa-*) are animated in styles/markets-v3/week.css.
 */

export type WeekMood = 'clear' | 'night' | 'partly' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm' | 'cold' | 'unknown';

const SKY: Record<WeekMood, string> = {
  clear: '#3f86ee', night: '#0b1633', partly: '#4b83d6', cloud: '#7e8da8', fog: '#99a5b8',
  rain: '#33507f', snow: '#8fb2e4', storm: '#2a3358', cold: '#1f4fa6', unknown: '#c9cfdb',
};

const Cloud = ({ y = 0, fill = '#fff' }: { y?: number; fill?: string }) => (
  <g className="wa-drift" transform={`translate(0 ${y})`}>
    <path d="M19 44a9 9 0 0 1 1-18 13 13 0 0 1 25 2 8 8 0 0 1 0 16z" fill={fill} />
  </g>
);

/** A square sky tile showing one day's weather. `active` is the open or picked day. Decorative: the text beside it says the same. */
export function WeekSkyArt({ mood, active = false, size = 48 }: { mood: WeekMood; active?: boolean; size?: number }) {
  return (
    <svg className={`wa-sky wa-${mood}${active ? ' is-active' : ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="16" fill={SKY[mood]} />
      {mood === 'clear' || mood === 'cold' ? (
        <g className="wa-spin">
          <circle cx="32" cy="32" r="12" fill={mood === 'cold' ? '#fff3b8' : '#ffdf4f'} />
          <path d="M32 10v6M32 48v6M10 32h6M48 32h6M16.5 16.500l4 4M43.500 43.500l4 4M47.500 16.500l-4 4M20.500 43.500l-4 4" stroke="#ffdf4f" strokeWidth="3.500" strokeLinecap="round" />
        </g>
      ) : null}
      {mood === 'cold' ? <path d="M48 40v16M41 44l14 8M55 44l-14 8" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" /> : null}
      {mood === 'night' ? (
        <>
          <path d="M38 14a18 18 0 1 0 12 28 15 15 0 0 1-12-28z" fill="#ffdf4f" />
          <g fill="#fff"><circle className="wa-twinkle" cx="47" cy="18" r="2" /><circle className="wa-twinkle" cx="14" cy="14" r="1.500" /></g>
        </>
      ) : null}
      {mood === 'partly' ? <><circle cx="42" cy="22" r="11" fill="#ffdf4f" /><Cloud y={4} /></> : null}
      {mood === 'cloud' ? <Cloud y={-2} /> : null}
      {mood === 'fog' ? <><Cloud y={-8} /><path className="wa-drift" d="M12 46h34M20 53h32" stroke="#fff" strokeWidth="3.500" strokeLinecap="round" /></> : null}
      {mood === 'rain' || mood === 'storm' ? <><Cloud y={-8} fill="#dfe8f7" /><path className="wa-fall" d="M24 42l-3 8M35 42l-3 8M46 42l-3 8" stroke="#22c3e6" strokeWidth="3.500" strokeLinecap="round" /></> : null}
      {mood === 'storm' ? <path d="M36 34l-8 13h6l-3 11 11-15h-6l4-9z" fill="#ffdf4f" /> : null}
      {mood === 'snow' ? <><Cloud y={-8} /><g className="wa-fall" fill="#fff"><circle cx="22" cy="46" r="3" /><circle cx="33" cy="52" r="3" /><circle cx="44" cy="45" r="3" /></g></> : null}
      {mood === 'unknown' ? <path d="M18 24h28v24H18zM18 32h28M26 19v9M38 19v9" fill="none" stroke="#0b1633" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /> : null}
    </svg>
  );
}

/** A tiny market stall. `indoor` draws it under a roof; `live` means open right now. */
export function WeekStallIcon({ size = 28, indoor = false, live = false }: { size?: number; indoor?: boolean; live?: boolean }) {
  return (
    <svg className={`wa-stall${live ? ' is-live' : ''}`} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {indoor ? <path d="M2 13 16 3l14 10" fill="none" stroke="#1554d1" strokeWidth="2.500" strokeLinecap="round" strokeLinejoin="round" /> : null}
      <path d="M7 11h18l2 6H5z" fill="#ffdf4f" stroke="#0d1b2a" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M8 17v11M24 17v11" stroke="#0d1b2a" strokeWidth="2" strokeLinecap="round" />
      <rect x="6" y="21" width="20" height="5" rx="1.500" fill="#1554d1" />
      {live ? <circle className="wa-twinkle" cx="27" cy="6" r="4" fill="#e5483b" /> : null}
    </svg>
  );
}

/** A packed-up stall, shown when the whole week has no listed dates. */
export function WeekQuietDay({ size = 96 }: { size?: number }) {
  return (
    <svg className="wa-quiet" width={size} height={size * 0.75} viewBox="0 0 96 72" aria-hidden="true" focusable="false">
      <path d="M20 24h56l3 8H17z" fill="#ffdf4f" stroke="#0d1b2a" strokeWidth="2" strokeLinejoin="round" />
      <path d="M24 32v30M72 32v30M12 63h72" stroke="#0d1b2a" strokeWidth="3" strokeLinecap="round" />
      <rect x="34" y="46" width="28" height="16" rx="2" fill="#1554d1" />
      <circle className="wa-twinkle" cx="82" cy="12" r="4" fill="#22c3e6" />
    </svg>
  );
}
