import { WeekSkyArt, type WeekMood } from '../../v3/assets/week-art';
import '../../../../styles/market-page/assets.css';

/**
 * Art for the market page's Visit section. Brief: docs/market-page/briefs/visit.md.
 * Hooks mpv-art-* are driven by visit.css; extra motion in assets.css (mpa-vs-*).
 * Everything reads as a still; reduced motion stops it all.
 */

const INK = '#0d1b2a', YEL = '#ffdf4f', BLUE = '#1554d1', CYAN = '#22c3e6', RED = '#e5483b', LEAF = '#3f8f5b', WOOD = '#c98a4b', SKIN = '#f3c9a1';
const line = { stroke: INK, strokeWidth: 2.6, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

export type CalendarPageState = 'next' | 'open' | 'later' | 'cancelled' | 'none';
export type TravelMode = 'driving' | 'transit' | 'walking' | 'bicycling';
export type VisitMood = WeekMood;

const HEAD: Record<CalendarPageState, string> = { next: YEL, open: YEL, later: CYAN, cancelled: RED, none: '#c9cfdb' };

/** A tear-off calendar page for one market date. `state="none"` is the page with no date yet (a magpie keeps watch). */
export function CalendarPageArt({ weekday, day, month, state = 'later', size = 96 }: { weekday?: string; day?: string; month?: string; state?: CalendarPageState; size?: number }) {
  const head = HEAD[state];
  const headInk = state === 'cancelled' ? '#fff' : INK;
  const none = state === 'none';
  return (
    <svg className={`mpv-art-page mpa-vs-page is-${state}`} width={size} height={size * 1.08} viewBox="0 0 100 108" aria-hidden="true" focusable="false">
      <rect x="10" y="16" width="86" height="90" rx="14" fill={INK} />
      <rect x="7" y="12" width="86" height="90" rx="14" fill="#e6ebf5" stroke={INK} strokeWidth="3" />
      <g className="mpv-art-leaf">
        <rect x="4" y="9" width="86" height="90" rx="14" fill="#fff" stroke={INK} strokeWidth="3" />
        <path d="M4 38V23c0-8 6-14 14-14h58c8 0 14 6 14 14v15z" fill={head} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <path d="M10 38h74" stroke={INK} strokeWidth="1.6" strokeDasharray="1 4" strokeLinecap="round" opacity=".5" />
        <circle cx="27" cy="16" r="2.6" fill={INK} /><circle cx="67" cy="16" r="2.6" fill={INK} />
        <text x="47" y="32" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="800" fontSize="14" fill={headInk}>{none ? '' : month ?? ''}</text>
        <text x="47" y="77" textAnchor="middle" fontFamily="'Bricolage Grotesque', Inter, sans-serif" fontWeight="800" fontSize={none ? 38 : 40} letterSpacing="-2" fill={none ? '#8a94a8' : INK}>{none ? '?' : day ?? '?'}</text>
        <text x="47" y="92" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="700" fontSize="12" fill="#4a5568">{none ? 'Soon' : weekday ?? ''}</text>
        {state === 'cancelled' ? <path d="M18 86L76 48" stroke={RED} strokeWidth="6.5" strokeLinecap="round" /> : null}
        {state === 'open' ? (
          <g className="mpa-vs-lantern">
            <circle className="mpa-vs-glow" cx="80" cy="30" r="9" fill="#fff6c2" opacity=".8" />
            <path d="M80 18v5" stroke={INK} strokeWidth="1.6" />
            <rect x="75.5" y="23" width="9" height="12" rx="3.5" fill={RED} {...line} strokeWidth="1.8" />
            <path d="M77 29h6" stroke={YEL} strokeWidth="2" strokeLinecap="round" />
          </g>
        ) : null}
        {state === 'next' ? <path d="M80 44l2 4.4 4.6 1.6-4.6 1.6-2 4.4-2-4.4-4.6-1.6 4.6-1.6z" fill={YEL} {...line} strokeWidth="1.6" /> : null}
      </g>
      {/* binder rings */}
      <g strokeLinecap="round" fill="none">
        <path d="M27 3v13M67 3v13" stroke={INK} strokeWidth="6" />
        <path d="M27 4v10M67 4v10" stroke="#e8edf6" strokeWidth="2" />
      </g>
      {none ? (
        <g transform="translate(86 9) scale(1.4) translate(-84 -9)"><g className="mpa-vs-magpie" {...line} strokeWidth="1.8">
          <path d="M90 4l12-8 2 4-11 8z" fill="#1d6f8a" />
          <ellipse cx="84" cy="5" rx="9" ry="5.5" fill={INK} />
          <path d="M80 7q5 4 11 0" fill="#fff" strokeWidth="1.4" />
          <path d="M84 2q5-2 7 2" fill="none" stroke="#fff" strokeWidth="1.6" />
          <circle cx="75" cy="1" r="4.6" fill={INK} />
          <path d="M71 0l-5 1.6 5 1.2z" fill={INK} />
          <circle cx="74" cy="0" r="1" fill="#fff" stroke="none" />
          <path d="M82 10v3M86 10v3" stroke={INK} strokeWidth="1.6" />
        </g></g>
      ) : null}
    </svg>
  );
}

/* Shared backdrop: a soft Calgary line with the Tower and a far ridge. */
function Backdrop() {
  return (
    <g>
      <path d="M0 62l14-14 10 7 14-16 12 10 10-6 14 19z" fill="#eef2fa" />
      <path d="M58 62V40h8v-5h7v27zM76 62V46h9v16zM96 62V36h7v-4h6v30zM112 62V48h8v14z" fill="#dfe7f7" />
      <path d="M88.6 62l1-27h2.8l1 27zM86.5 31h9v4h-9z" fill="#dfe7f7" />
      <rect x="87.5" y="28.5" width="7" height="3" rx="1" fill="#f6c9c4" />
      <path d="M2 62h116" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}
function Wheel({ x, y, r, spokes = false }: { x: number; y: number; r: number; spokes?: boolean }) {
  return (
    <g className="mpa-vs-wheel" style={{ transformOrigin: `${x}px ${y}px` }}>
      {spokes ? (
        <>
          <circle cx={x} cy={y} r={r} fill="none" stroke={INK} strokeWidth="3" />
          <path d={`M${x - r} ${y}h${2 * r}M${x} ${y - r}v${2 * r}M${x - r * 0.7} ${y - r * 0.7}l${r * 1.4} ${r * 1.4}M${x + r * 0.7} ${y - r * 0.7}l${-r * 1.4} ${r * 1.4}`} stroke={INK} strokeWidth="1" opacity=".5" />
          <circle cx={x} cy={y} r="1.8" fill={INK} />
        </>
      ) : (
        <>
          <circle cx={x} cy={y} r={r} fill={INK} />
          <circle cx={x} cy={y} r={r * 0.45} fill="#fff" stroke={INK} strokeWidth="1.5" />
          <path d={`M${x - r * 0.45} ${y}h${r * 0.9}`} stroke={INK} strokeWidth="1.2" />
        </>
      )}
    </g>
  );
}

/** A small scene for each way of getting there. `active` is the picked mode. */
export function TravelArt({ mode, active = false, size = 120 }: { mode: TravelMode; active?: boolean; size?: number }) {
  return (
    <svg className={`mpv-art-travel mpa-vs-travel is-${mode}${active ? ' is-active' : ''}`} width={size} height={size * 0.6} viewBox="0 0 120 72" aria-hidden="true" focusable="false">
      <Backdrop />
      {mode === 'transit' ? <path d="M0 9h120" stroke={INK} strokeWidth="1.6" /> : null}
      {mode === 'driving' ? (
        <g {...line} strokeWidth="2">
          <path d="M102 62V30" strokeWidth="2.6" />
          <rect x="93" y="14" width="18" height="18" rx="4.5" fill={BLUE} />
          <path d="M99 28v-10h4a3.2 3.2 0 0 1 0 6.4h-4" fill="none" stroke="#fff" strokeWidth="2.6" />
        </g>
      ) : null}
      {mode === 'walking' ? (
        <g {...line} strokeWidth="2">
          <path d="M104 62V44" stroke={WOOD} strokeWidth="3.4" />
          <circle cx="104" cy="38" r="9" fill={LEAF} />
          <path d="M12 66h8M34 66h8M56 66h8M78 66h8" stroke={INK} strokeWidth="1.6" opacity=".35" />
        </g>
      ) : null}
      <g className="mpv-art-move" {...line}>
        {mode === 'driving' ? (
          <>
            <ellipse cx="54" cy="62" rx="34" ry="2.4" fill={INK} stroke="none" opacity=".15" />
            <path d="M20 55V44c0-2 1.5-3.5 3.5-4l9-2 9-11c1.5-2 3.5-3 6-3h19c2.5 0 4.5 1 6 3l8 11 7 1.5c2 .5 3.5 2 3.5 4V55z" fill={BLUE} />
            <path d="M44 29h9v10H36zM58 29h8c1.5 0 2.5.5 3.5 1.8L75 39H58z" fill="#dff4fb" strokeWidth="2" />
            <path d="M22 47h6M82 46h6" stroke={YEL} strokeWidth="3.2" />
            <path d="M30 40q10-3 18-1" stroke="#fff" strokeWidth="2" opacity=".55" fill="none" />
            <Wheel x={36} y={56} r={7} /><Wheel x={76} y={56} r={7} />
          </>
        ) : null}
        {mode === 'transit' ? (
          <>
            <path d="M52 21l6-8 6 8M55 13h6" fill="none" strokeWidth="2" />
            <path d="M12 56V27c0-3.5 2.5-6 6-6h66c13 0 22 14 22 27v8z" fill="#fff" />
            <path d="M12 46h94v5H12z" fill={RED} strokeWidth="2" />
            <path d="M19 27h12v12H19zM37 27h12v12H37zM63 27h12v12H63zM81 27h6c7 0 11 6 12 12H81z" fill={CYAN} strokeWidth="2" />
            <path d="M53 26h7v20h-7z" fill="#e8edf6" strokeWidth="2" /><path d="M56.5 26v20" strokeWidth="1.4" />
            <circle cx="101" cy="51" r="1.8" fill={YEL} strokeWidth="1.2" />
            <Wheel x={28} y={58} r={4.5} /><Wheel x={40} y={58} r={4.5} /><Wheel x={80} y={58} r={4.5} /><Wheel x={92} y={58} r={4.5} />
          </>
        ) : null}
        {mode === 'walking' ? (
          <>
            <ellipse cx="60" cy="62" rx="16" ry="2" fill={INK} stroke="none" opacity=".15" />
            <path d="M57 38l-7 11-2 12M59 38l8 10 1 13" fill="none" strokeWidth="5.5" /><path d="M57 38l-7 11-2 12M59 38l8 10 1 13" fill="none" stroke={BLUE} strokeWidth="2.2" />
            <path d="M52 40V28a6 6 0 0 1 12 0v12z" fill={RED} />
            <path d="M54 29l-7 9M62 29l5 8" fill="none" strokeWidth="4.6" /><path d="M54 29l-7 9M62 29l5 8" fill="none" stroke={SKIN} strokeWidth="1.8" />
            <circle cx="58" cy="15" r="6.5" fill={SKIN} /><path d="M51.5 14a6.5 6.5 0 0 1 13 0q-7-3.5-13 0z" fill={INK} strokeWidth="2" />
            <path d="M74 35l-3-10M77 35l1-10" stroke={LEAF} strokeWidth="3" fill="none" />
            <path d="M68 35h14l-2 14h-10z" fill={YEL} /><path d="M70 35q5-6 10 0" fill="none" strokeWidth="1.8" />
          </>
        ) : null}
        {mode === 'bicycling' ? (
          <>
            <ellipse cx="60" cy="62" rx="36" ry="2" fill={INK} stroke="none" opacity=".15" />
            <Wheel x={36} y={48} r={13} spokes /><Wheel x={84} y={48} r={13} spokes />
            <path d="M36 48l12-18h26l10 18M48 30l12 18H36M74 30l-14 18M44 26h10M74 30l-2-9h7" fill="none" stroke={RED} strokeWidth="3.4" />
            <path d="M36 48l12-18h26l10 18M48 30l12 18H36M74 30l-14 18" fill="none" strokeWidth="1" opacity=".35" />
            <path d="M43 24h12" strokeWidth="4" /><circle cx="60" cy="48" r="3" fill={YEL} strokeWidth="1.6" />
            <path d="M84 24l3-6M88 24l5-6" stroke={LEAF} strokeWidth="2.6" fill="none" /><circle cx="93" cy="17" r="2.6" fill={YEL} strokeWidth="1.5" />
            <path d="M78 24h18l-3 10H81z" fill={WOOD} /><path d="M80 28h15" strokeWidth="1.4" />
          </>
        ) : null}
      </g>
    </svg>
  );
}

type Accessory = 'shades' | 'toque' | 'umbrella' | 'scarf' | null;
const ACCESSORY: Record<VisitMood, Accessory> = { clear: 'shades', partly: 'shades', cloud: 'scarf', fog: 'scarf', rain: 'umbrella', storm: 'umbrella', snow: 'toque', cold: 'toque', night: null, unknown: null };

/** The forecast for the picked market day: a small Calgary sky, plus what to bring (shades, a toque, an umbrella or a scarf). */
export function VisitWeatherArt({ mood, size = 72 }: { mood: VisitMood; size?: number }) {
  const acc = ACCESSORY[mood];
  return (
    <span className="mpa-vs-wx" style={{ width: size, height: size }} aria-hidden="true">
      <WeekSkyArt mood={mood} size={size} active />
      {acc ? (
        <svg className={`mpa-vs-acc is-${acc}`} viewBox="0 0 32 32" focusable="false">
          <circle cx="16" cy="16" r="14.5" fill="#fff" stroke={INK} strokeWidth="2.2" />
          <g {...line} strokeWidth="1.8">
            {acc === 'shades' ? (
              <>
                <path d="M5 13h22" fill="none" />
                <path d="M6 13h8.5v3a4 4 0 0 1-8.5 0zM17.5 13H26v3a4 4 0 0 1-8.5 0z" fill={INK} />
                <path d="M8 14.5l2.5 2" stroke="#fff" strokeWidth="1.2" opacity=".8" />
              </>
            ) : acc === 'toque' ? (
              <>
                <path d="M8 21a8 9 0 0 1 16 0z" fill={RED} />
                <path d="M7 20h18v4.5H7z" fill={YEL} />
                <path d="M11 24.5v-4.5M15 24.5v-4.5M19 24.5v-4.5M23 24.5v-4.5" strokeWidth="1" opacity=".45" />
                <circle cx="16" cy="9.5" r="3" fill="#fff" />
              </>
            ) : acc === 'umbrella' ? (
              <>
                <path d="M16 15v8a2.5 2.5 0 0 1-5 0" fill="none" />
                <path d="M5 16a11 9 0 0 1 22 0q-2.75-2-5.5 0-2.75-2-5.5 0-2.75-2-5.5 0-2.75-2-5.5 0z" fill={RED} />
                <path d="M16 7v-1.5" />
              </>
            ) : (
              <>
                <path d="M6 11q10 5 20 0v5q-10 5-20 0z" fill={BLUE} />
                <path d="M19 15l2 11h4l-2-11z" fill={BLUE} />
                <path d="M21 22h3" stroke="#fff" strokeWidth="1.2" />
              </>
            )}
          </g>
        </svg>
      ) : null}
    </span>
  );
}
