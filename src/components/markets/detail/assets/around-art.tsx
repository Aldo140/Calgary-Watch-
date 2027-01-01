/**
 * Around section art. Spec: docs/market-page/briefs/around.md.
 * Classes mpa-* (motion in around.css) plus mpa-ar-* (styles/market-page/assets.css).
 */
import type { JSX } from 'react';
import '../../../../styles/market-page/assets.css';

const LEAF = '#3f8f5b';
const INK = '#0d1b2a', NIGHT = '#0b1633', YEL = '#ffdf4f', BLUE = '#1554d1', CYAN = '#22c3e6', RED = '#e5483b', PAPER = '#f6f3ec';
const line = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
const decorative = { 'aria-hidden': true, focusable: false } as const;

export type AroundQuadrant = 'NW' | 'NE' | 'SW' | 'SE';

/** A day out: the sun, a tote from the market, a ticket for what's on, and a path that wanders on to coffee. `quiet` is the nothing-listed state: calmer, a blank paper ticket. */
export function AroundDayOut({ quiet = false, className }: { quiet?: boolean; className?: string }) {
  return (
    <svg className={`mpa-day mpa-ar-day${quiet ? ' is-quiet' : ''} ${className ?? ''}`} viewBox="0 0 200 140" {...decorative}>
      <ellipse cx="100" cy="128" rx="92" ry="8" fill={INK} opacity=".1" />
      <g className="mpa-sun">
        <g stroke={YEL} strokeWidth="4.5" strokeLinecap="round" opacity={quiet ? 0.6 : 1}>
          {Array.from({ length: 8 }, (_, i) => { const t = (i * Math.PI) / 4; return <path key={i} d={`M${(158 + Math.cos(t) * 26).toFixed(1)} ${(34 + Math.sin(t) * 26).toFixed(1)}L${(158 + Math.cos(t) * 32).toFixed(1)} ${(34 + Math.sin(t) * 32).toFixed(1)}`} />; })}
        </g>
        <circle cx="158" cy="34" r="18" fill={YEL} {...line} strokeWidth="3.5" />
      </g>
      {/* the path on */}
      <path d="M40 132C70 118 80 100 112 96s52-6 80-26" fill="none" stroke="#e6dfcd" strokeWidth="16" strokeLinecap="round" />
      <path d="M40 132C70 118 80 100 112 96s52-6 80-26" fill="none" stroke={INK} strokeWidth="2" strokeDasharray="4 8" strokeLinecap="round" opacity=".35" />
      <g {...line} strokeWidth="3">
        <path d="M184 72V58" /><circle cx="184" cy="50" r="10" fill={LEAF} />
        <path d="M160 86h12v9a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4z" fill="#fff" /><path d="M172 89h2a3 3 0 0 1 0 6h-2" fill="none" strokeWidth="2.2" />
      </g>
      <path className="mpa-ar-steam" d="M164 80q-3-3 0-6t0-6M169 80q-3-3 0-6t0-6" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" opacity=".5" />
      {/* tote with a leek and a loaf */}
      <g {...line}>
        <path d="M58 70l-8-34M64 70l10-30" stroke={LEAF} strokeWidth="6" fill="none" />
        <path d="M58 70l-8-34M64 70l10-30" stroke="#8fd19e" strokeWidth="1.5" fill="none" />
        <path d="M74 72l10-26a5 5 0 0 1 9 4l-6 24z" fill="#e3a55b" />
        <path d="M42 72h58l-5 52H47z" fill={BLUE} />
        <path d="M56 72v-8a15 15 0 0 1 30 0v8" fill="none" />
        <path d="M71 90c-10-6-6-14 0-9 6-5 10 3 0 9z" fill={YEL} strokeWidth="2.5" />
      </g>
      <g className="mpa-ticket">
        <path d="M108 92h62v13a7 7 0 0 0 0 14v13h-62v-13a7 7 0 0 0 0-14z" fill={quiet ? PAPER : RED} {...line} />
        <path d="M125 96v32" stroke={INK} strokeWidth="2.5" strokeDasharray="3 5" />
        {quiet ? <path d="M136 106h22M136 114h16" stroke={INK} strokeWidth="2.5" strokeLinecap="round" opacity=".25" /> : <path d="M148 101l3.5 7 7.5 1-5.5 5 1.5 7.5-7-3.8-7 3.8 1.5-7.5-5.5-5 7.5-1z" fill={YEL} {...line} strokeWidth="2" />}
      </g>
    </svg>
  );
}

const PIN: Record<AroundQuadrant, [number, number]> = { NW: [100, 60], NE: [226, 56], SW: [104, 120], SE: [222, 118] };
const QUAD: Record<AroundQuadrant, [number, number]> = { NW: [0, 0], NE: [160, 0], SW: [0, 86], SE: [160, 86] };
const PARKS = new Set(['1-0', '6-1', '2-3', '5-4', '7-3']);

/** Drawn map fragment of Calgary: blocks, parks, the Bow and the Elbow, Centre Street. The pin marks only the quadrant, never an exact spot. */
export function AroundHoodFragment({ quadrant, className }: { quadrant?: AroundQuadrant | null; className?: string }) {
  const pin = quadrant ? PIN[quadrant] : null;
  const q = quadrant ? QUAD[quadrant] : null;
  const blocks: JSX.Element[] = [];
  for (let c = 0; c < 8; c++) for (let r = 0; r < 5; r++) {
    const park = PARKS.has(`${c}-${r}`);
    blocks.push(<rect key={`${c}-${r}`} x={6 + c * 40} y={4 + r * 34} width="30" height="25" rx="5" fill={park ? '#17434f' : '#122a5c'} />);
    if (park) blocks.push(<g key={`t${c}-${r}`} fill="#2a6b5e">{[[12, 10], [22, 16], [14, 20]].map(([x, y], i) => <circle key={i} cx={6 + c * 40 + x} cy={4 + r * 34 + y} r="3.2" />)}</g>);
  }
  return (
    <svg className={`mpa-hood mpa-ar-hood ${className ?? ''}`} viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice" {...decorative}>
      <rect width="320" height="170" fill={NIGHT} />
      {q ? <rect x={q[0]} y={q[1]} width="160" height="84" fill={YEL} opacity=".07" /> : null}
      {blocks}
      <path d="M0 170L120 60" stroke="#24407a" strokeWidth="6" strokeLinecap="round" opacity=".8" />
      <path d="M-10 74C50 56 96 104 160 90s104 20 172 0" stroke={CYAN} strokeWidth="11" fill="none" strokeLinecap="round" opacity=".9" />
      <path d="M-10 74C50 56 96 104 160 90s104 20 172 0" stroke="#8ae4f5" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="10 14" opacity=".6" />
      <path d="M196 98c-6 22 14 34 4 52s6 24 0 30" stroke={CYAN} strokeWidth="6" fill="none" strokeLinecap="round" opacity=".8" />
      <path d="M160 0v170" stroke={PAPER} strokeWidth="2" strokeDasharray="5 8" opacity=".5" />
      <path d="M0 86h320" stroke={PAPER} strokeWidth="1.5" strokeDasharray="3 9" opacity=".25" />
      {pin ? (
        <g transform={`translate(${pin[0]} ${pin[1]})`}>
          <ellipse cx="0" cy="1" rx="9" ry="3" fill="#000" opacity=".35" />
          <circle className="mpa-ping" r="14" fill="none" stroke={YEL} strokeWidth="3" />
          <g className="mpa-bob">
            <path d="M0 0c-11-13-16-20-16-27a16 16 0 0 1 32 0c0 7-5 14-16 27z" fill={YEL} {...line} strokeWidth="3" />
            <circle cy="-27" r="5.5" fill={NIGHT} />
          </g>
        </g>
      ) : null}
    </svg>
  );
}

/** Compass; the needle settles north when its link is hovered or focused. */
export function AroundCompass({ className }: { className?: string }) {
  return (
    <svg className={`mpa-compass mpa-ar-compass ${className ?? ''}`} viewBox="0 0 48 48" {...decorative}>
      <circle cx="24" cy="24" r="21" fill={YEL} {...line} strokeWidth="3" />
      <circle cx="24" cy="24" r="16" fill="#fff" stroke={INK} strokeWidth="2" />
      <g stroke={INK} strokeWidth="1.6" strokeLinecap="round">
        {Array.from({ length: 8 }, (_, i) => { const t = (i * Math.PI) / 4, r0 = i % 2 ? 13.5 : 12; return <path key={i} d={`M${(24 + Math.cos(t) * r0).toFixed(1)} ${(24 + Math.sin(t) * r0).toFixed(1)}L${(24 + Math.cos(t) * 15).toFixed(1)} ${(24 + Math.sin(t) * 15).toFixed(1)}`} />; })}
      </g>
      <g className="mpa-needle">
        <path d="M24 10l5 14H19z" fill={RED} {...line} strokeWidth="1.8" />
        <path d="M24 38l-5-14h10z" fill={BLUE} {...line} strokeWidth="1.8" />
        <circle cx="24" cy="24" r="2.6" fill={YEL} stroke={INK} strokeWidth="1.5" />
      </g>
    </svg>
  );
}

const icon = { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round', ...decorative } as const;

export function AroundDirectionsIcon() {
  return <svg className="mpa-i" {...icon}><path d="M3 11l18-8-8 18-2.5-7.5z" fill="currentColor" /></svg>;
}
export function AroundSaveIcon() {
  return <svg className="mpa-i" {...icon}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5" /></svg>;
}
export function AroundShareIcon({ done = false }: { done?: boolean }) {
  return (
    <svg className={`mpa-i${done ? ' is-done' : ''}`} {...icon}>
      {done ? <path d="M4 13l5 5L20 6" /> : <path d="M12 15V3M8 7l4-4 4 4M6 11H4v10h16V11h-2" />}
    </svg>
  );
}
