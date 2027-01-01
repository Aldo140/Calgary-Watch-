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
          {Array.from({ length: 8 }, (_, i) => { const t = (i * Math.PI) / 4; return <path key={i} d={`M${(118 + Math.cos(t) * 21).toFixed(1)} ${(28 + Math.sin(t) * 21).toFixed(1)}L${(118 + Math.cos(t) * 26).toFixed(1)} ${(28 + Math.sin(t) * 26).toFixed(1)}`} />; })}
        </g>
        <circle cx="118" cy="28" r="14" fill={YEL} {...line} strokeWidth="3.5" />
      </g>
      {/* the path on */}
      <path d="M96 128C130 120 140 96 160 88s30-10 40-24" fill="none" stroke="#e6dfcd" strokeWidth="14" strokeLinecap="round" />
      <path d="M96 128C130 120 140 96 160 88s30-10 40-24" fill="none" stroke={INK} strokeWidth="2" strokeDasharray="4 8" strokeLinecap="round" opacity=".35" />
      <g {...line} strokeWidth="3">
        <path d="M184 66V50" /><circle cx="184" cy="42" r="11" fill={LEAF} />
        <path d="M156 58h15v12a5 5 0 0 1-5 5h-5a5 5 0 0 1-5-5z" fill="#fff" /><path d="M171 61h2.5a3.5 3.5 0 0 1 0 7H171" fill="none" strokeWidth="2.2" /><path d="M156 64h15" stroke={RED} strokeWidth="3" />
      </g>
      <path className="mpa-ar-steam" d="M161 52q-3-3 0-6t0-6M166 52q-3-3 0-6t0-6" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" opacity=".5" />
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

const PIN: Record<AroundQuadrant, [number, number]> = { NW: [96, 52], NE: [228, 50], SW: [122, 124], SE: [234, 138] };
const PARKS = new Set(['1-0', '6-1', '2-3', '5-4', '7-3']);

/** Drawn map fragment of Calgary: blocks, parks, the Bow and the Elbow, Centre Street. The pin marks only the quadrant, never an exact spot. */
export function AroundHoodFragment({ quadrant, className }: { quadrant?: AroundQuadrant | null; className?: string }) {
  const pin = quadrant ? PIN[quadrant] : null;
  const blocks: JSX.Element[] = [];
  for (let c = 0; c < 8; c++) for (let r = 0; r < 5; r++) {
    const park = PARKS.has(`${c}-${r}`);
    const x = 4 + c * 40 + (r % 2) * 10 - 10, w = 24 + ((c * 7 + r * 3) % 3) * 5, y = 4 + r * 34;
    blocks.push(<rect key={`${c}-${r}`} x={x} y={y} width={w} height="26" rx="4" fill={park ? '#15404c' : '#11295a'} />);
    if (park) blocks.push(<g key={`t${c}-${r}`} fill="#2a6b5e">{[[8, 9], [18, 16], [10, 19]].map(([tx, ty], i) => <circle key={i} cx={x + tx} cy={y + ty} r="3.4" />)}</g>);
  }
  return (
    <svg className={`mpa-hood mpa-ar-hood ${className ?? ''}`} viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice" {...decorative}>
      <rect width="320" height="170" fill={NIGHT} />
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
