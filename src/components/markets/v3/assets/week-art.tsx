import { useId } from 'react';
import '../../../../styles/markets-v3/assets.css';

/**
 * Week planner art. Brief: docs/markets-v3/briefs/week.md.
 * Each sky tile is a tiny Calgary scene (skyline with the Tower, or the
 * foothills) under one day's weather. Motion: wa-* classes (week.css) and
 * mka-w* classes (assets.css); every tile reads as a still.
 */

export type WeekMood = 'clear' | 'night' | 'partly' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm' | 'cold' | 'unknown';

const INK = '#0d1b2a', YEL = '#ffdf4f', CYAN = '#22c3e6', SNOW = '#f4f8ff';

const SKY: Record<WeekMood, [string, string]> = {
  clear: ['#2f7be8', '#79b2f7'], night: ['#0b1633', '#1d2f66'], partly: ['#3c7fdc', '#86b5ef'], cloud: ['#6f80a0', '#9aa8c2'], fog: ['#8e9bb2', '#c3cbd9'],
  rain: ['#2b4775', '#46648f'], snow: ['#7fa6dc', '#b8d0f1'], storm: ['#1f2748', '#38406a'], cold: ['#2a62c4', '#a9cdf5'], unknown: ['#eef0f5', '#eef0f5'],
};
const DARK: ReadonlySet<WeekMood> = new Set(['night', 'rain', 'storm']);

/** Downtown along the bottom of a tile: towers, the curved Bow and the Calgary Tower. */
const SKYLINE = 'M0 64V50h6v-6h5v8h4V40h5v-3h5v13h3V45h4v6h4V34c1-3 4-5 8-5v35zM46 64V48h5v-4h6v9h7v11z';
const TOWER = 'M14.2 50l1.4-21h2.8l1.4 21zM12 25.5h10v4.5H12z';

function Cloud({ x, y, s = 1, fill = '#fff', cls }: { x: number; y: number; s?: number; fill?: string; cls?: string }) {
  return (
    <g className={cls}>
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M-12 8a7 7 0 0 1 0-14a10 10 0 0 1 19-3a8 8 0 0 1 8 8a6 6 0 0 1-1 9z" fill={fill} stroke={INK} strokeWidth={2.2 / s} strokeLinejoin="round" />
      </g>
    </g>
  );
}

function City({ fill, lit, glow }: { fill: string; lit?: string; glow?: boolean }) {
  return (
    <g>
      <path d={SKYLINE} fill={fill} />
      <path d={TOWER} fill={fill} />
      <rect x="13" y="22.5" width="8" height="3.4" rx="1" fill="#e5483b" />
      {lit ? <g fill={lit}>{[[7, 48], [21, 43], [27, 52], [37, 40], [41, 46], [49, 52], [58, 56], [8, 55]].map(([x, y], i) => <rect key={i} className={glow && i % 3 === 0 ? 'wa-twinkle' : undefined} x={x} y={y} width="2" height="2.6" />)}</g> : null}
    </g>
  );
}

/** A square sky tile showing one day's weather. `active` is the open or picked day. Decorative: the text beside it says the same. */
export function WeekSkyArt({ mood, active = false, size = 48 }: { mood: WeekMood; active?: boolean; size?: number }) {
  const id = useId().replace(/:/g, '');
  const [top, low] = SKY[mood];
  const dark = DARK.has(mood);
  return (
    <svg className={`wa-sky mka-wsky wa-${mood}${active ? ' is-active' : ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={`c${id}`}><rect width="64" height="64" rx="16" /></clipPath>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset="1" stopColor={low} /></linearGradient>
      </defs>
      <g clipPath={`url(#c${id})`}>
        <rect width="64" height="64" fill={`url(#g${id})`} />

        {mood === 'clear' ? (
          <>
            <g className="mka-wsun"><g className="mka-wrays" stroke={YEL} strokeWidth="3.2" strokeLinecap="round">
              {Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return <path key={i} d={`M${42 + Math.cos(a) * 14.5} ${21 + Math.sin(a) * 14.5}L${42 + Math.cos(a) * 18.5} ${21 + Math.sin(a) * 18.5}`} />; })}
            </g>
              <circle cx="42" cy="21" r="10" fill={YEL} stroke={INK} strokeWidth="2.2" /></g>
            <City fill="#1c4fae" />
          </>
        ) : null}

        {mood === 'night' ? (
          <>
            <circle cx="42" cy="20" r="14" fill="#fff3c4" opacity=".1" />
            <path d="M44 10a11 11 0 1 0 8 17a9 9 0 0 1-8-17z" fill="#fff3c4" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
            <g fill="#fff">
              <path className="wa-twinkle" d="M14 12l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" />
              <circle className="wa-twinkle" style={{ animationDelay: '-1.1s' }} cx="26" cy="22" r="1.2" />
              <circle className="wa-twinkle" style={{ animationDelay: '-.5s' }} cx="55" cy="36" r="1.1" />
            </g>
            <City fill="#070f26" lit={YEL} glow />
          </>
        ) : null}

        {mood === 'partly' ? (
          <>
            <g className="mka-wsun"><circle cx="40" cy="20" r="10" fill={YEL} stroke={INK} strokeWidth="2.2" /></g>
            <City fill="#2358b8" />
            <Cloud x={28} y={32} s={1.05} cls="wa-drift" />
          </>
        ) : null}

        {mood === 'cloud' ? (
          <>
            <Cloud x={42} y={20} s={0.85} fill="#c9d3e6" cls="mka-wdrift-slow" />
            <City fill="#56668a" />
            <Cloud x={26} y={32} s={1.1} cls="wa-drift" />
          </>
        ) : null}

        {mood === 'fog' ? (
          <>
            <Cloud x={32} y={18} s={0.9} fill="#eef1f6" />
            <City fill="#7a88a3" />
            <g stroke="#fff" strokeLinecap="round" opacity=".85">
              <path className="mka-wband" d="M4 40h30M40 40h16" strokeWidth="4" />
              <path className="mka-wband" style={{ animationDelay: '-2s' }} d="M10 48h22M38 48h22" strokeWidth="4" />
              <path className="mka-wband" style={{ animationDelay: '-4s' }} d="M0 56h18M24 56h30" strokeWidth="4" />
            </g>
          </>
        ) : null}

        {mood === 'rain' || mood === 'storm' ? (
          <>
            <City fill={mood === 'storm' ? '#141a33' : '#1f3558'} lit={mood === 'storm' ? undefined : '#ffdf4f'} />
            {mood === 'storm' ? <path className="mka-wbolt" d="M35 30l-7 12h5l-3 11 10-15h-5l4-8z" fill={YEL} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" /> : null}
            <g stroke={CYAN} strokeWidth="3" strokeLinecap="round">
              {[[20, 36], [30, 42], [40, 36], [48, 44], [25, 50], [44, 52]].slice(0, active ? 6 : 4).map(([x, y], i) => (
                <path key={i} className="wa-fall" style={{ animationDelay: `${i * -0.35}s` }} d={`M${x} ${y}l-3 7`} />
              ))}
            </g>
            <Cloud x={32} y={22} s={1.2} fill={mood === 'storm' ? '#6d7898' : '#dfe8f7'} />
          </>
        ) : null}

        {mood === 'snow' ? (
          <>
            <City fill="#5b80b8" />
            <path d="M0 58q8-4 16 0t16-1t16 1t16-2V64H0z" fill={SNOW} stroke={INK} strokeWidth="1.6" />
            <g fill="#fff" stroke={INK} strokeWidth="1">
              {[[20, 38], [33, 44], [45, 37], [26, 50], [41, 52], [52, 46]].slice(0, active ? 6 : 4).map(([x, y], i) => (
                <circle key={i} className="mka-wflake" style={{ animationDelay: `${i * -0.6}s` }} cx={x} cy={y} r="2.6" />
              ))}
            </g>
            <Cloud x={32} y={22} s={1.2} />
          </>
        ) : null}

        {mood === 'cold' ? (
          <>
            <circle className="mka-wglint" cx="22" cy="40" r="9" fill="#fff3b8" stroke={INK} strokeWidth="2" />
            <path d="M0 64V46l10-8 8 6 10-12 10 10 8-6 18 14v14z" fill={SNOW} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
            <path d="M0 64V54l14-6 14 8 12-5 24 8v5z" fill="#c8d9f2" />
            <g stroke="#fff" strokeWidth="2" strokeLinecap="round" className="mka-wglint" style={{ animationDelay: '-1.5s' }}>
              <path d="M50 8v14M43 11l14 8M57 11l-14 8" />
            </g>
            <path d="M0 0h14q-4 3-5 8q-4 0-9 4z" fill="#fff" opacity=".75" />
          </>
        ) : null}

        {mood === 'unknown' ? (
          <g fill="none" stroke="#8b93a7" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <rect x="15" y="18" width="34" height="30" rx="5" fill="#fff" />
            <path d="M15 27h34M24 13v9M40 13v9" />
            <path d="M23 35h4M30 35h4M37 35h4M23 41h4M30 41h4" strokeWidth="2.6" />
          </g>
        ) : null}
      </g>
      <rect x="1" y="1" width="62" height="62" rx="15" fill="none" stroke={mood === 'unknown' ? '#c9cfdb' : INK} strokeWidth="2" />
      {dark ? <rect x="3" y="3" width="58" height="58" rx="13" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1.5" /> : null}
    </svg>
  );
}

/** A tiny market stall. `indoor` draws it under a roof; `live` means open right now. */
export function WeekStallIcon({ size = 28, indoor = false, live = false }: { size?: number; indoor?: boolean; live?: boolean }) {
  return (
    <svg className={`wa-stall mka-wstall${live ? ' is-live' : ''}`} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <g stroke={INK} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
        {indoor ? <path d="M2.5 14 16 4l13.5 10" fill="none" stroke="#1554d1" strokeWidth="2.6" /> : null}
        <path d="M8 18v10M24 18v10" fill="none" strokeWidth="2" />
        <rect x="6" y="21" width="20" height="6" rx="1.5" fill="#1554d1" />
        <circle cx="12" cy="20" r="2" fill="#e5483b" strokeWidth="1.2" /><circle cx="17" cy="20" r="2" fill="#7fd08a" strokeWidth="1.2" />
        <g className="mka-awn">
          <path d="M7 11h18l2.5 6h-23z" fill="#fff" />
          <path d="M11.5 11l-1.5 6h4l.5-6zM20.5 11l1.5 6h-4l-.5-6z" fill="#ffdf4f" strokeWidth="1" />
          <path d="M4.5 17q1.9 3 3.8 0q1.9 3 3.8 0q1.9 3 3.9 0q1.9 3 3.8 0q1.9 3 3.8 0q1.9 3 3.9 0" fill="#ffdf4f" />
        </g>
      </g>
      {live ? (
        <g className="mka-wtag">
          <path d="M27 3v4" stroke={INK} strokeWidth="1.2" />
          <circle className="mka-wpulse" cx="27" cy="9.5" r="4.5" fill="#e5483b" opacity=".35" />
          <circle cx="27" cy="9.5" r="3.2" fill="#e5483b" stroke={INK} strokeWidth="1.2" />
        </g>
      ) : null}
    </svg>
  );
}

/** A packed-up stall with a magpie keeping watch, shown when the whole week has no listed dates. */
export function WeekQuietDay({ size = 96 }: { size?: number }) {
  return (
    <svg className="wa-quiet mka-wquiet" width={size} height={size * 0.75} viewBox="0 0 96 72" aria-hidden="true" focusable="false">
      <ellipse cx="48" cy="66" rx="40" ry="4" fill={INK} opacity=".1" />
      <g stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        <path d="M22 64V22M70 64V22" fill="none" strokeWidth="2.6" />
        <rect x="16" y="16" width="60" height="9" rx="4.5" fill="#ffdf4f" />
        <path d="M28 16v9M40 16v9M52 16v9M64 16v9" fill="none" stroke="#fff" strokeWidth="3.4" />
        <rect x="16" y="16" width="60" height="9" rx="4.5" fill="none" />
        <path d="M18 40h56v5H18z" fill="#c98a4b" />
        <path d="M26 64V52h20v12zM50 64V54h16v10z" fill="#c98a4b" />
        <path d="M30 56v8M36 56v8M42 56v8M54 58v6M60 58v6" fill="none" strokeWidth="1.2" />
        <rect x="28" y="46" width="16" height="6" fill="#1554d1" />
      </g>
      {/* magpie on the counter */}
      <g className="mka-magpie">
        <g className="mka-tail"><path d="M58 38l16 4-2 3-14-3z" fill="#1d6f8a" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" /></g>
        <path d="M46 38q0-10 8-10q6 0 7 6l-3 6h-10z" fill={INK} />
        <path d="M50 38q2-6 8-4q0 4-3 6h-5z" fill="#fff" stroke={INK} strokeWidth="1.2" />
        <path d="M46 31l-4 1 4 1z" fill={INK} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="49" cy="30.5" r="1" fill="#fff" />
        <path d="M52 40v2M56 40v2" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
      </g>
    </svg>
  );
}
