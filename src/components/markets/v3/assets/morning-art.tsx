/**
 * Morning section art. Working placeholders: the asset agent replaces the
 * drawings but keeps these export names, props and data-* hooks.
 * Brief: docs/markets-v3/briefs/morning.md
 */
import type { ReactNode } from 'react';

export type MorningMode = 'cold' | 'dog' | 'nocar' | 'parking' | 'kids' | 'free';
export type MorningSkyKind = 'sun' | 'cloud' | 'rain' | 'snow' | 'cold' | 'unknown';
export type PackId = 'cash' | 'coffee' | 'cooler' | 'layers' | 'water' | 'dogkit' | 'fare';

const INK = '#0d1b2a', NAVY = '#0b1633', YELLOW = '#ffdf4f', BLUE = '#1554d1', CYAN = '#22c3e6', RED = '#e5483b', PAPER = '#f6f3ec';
const line = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

const SCENES: Record<MorningMode, ReactNode> = {
  cold: (
    <g {...line}>
      <path d="M62 96c0-34 20-54 38-54s38 20 38 54z" fill={RED} />
      <rect x="54" y="92" width="92" height="24" rx="10" fill={PAPER} />
      <circle cx="100" cy="36" r="13" fill={YELLOW} />
    </g>
  ),
  dog: (
    <g {...line}>
      <ellipse cx="104" cy="104" rx="36" ry="24" fill="#c98a4b" />
      <circle cx="76" cy="70" r="28" fill="#c98a4b" />
      <path d="M54 56c-14 4-14 30 0 36M96 54c14 4 14 30 0 36" fill="#8f5b30" />
      <circle cx="68" cy="68" r="2" /><circle cx="86" cy="68" r="2" />
      <path d="M72 82h10" /><path d="M138 98q20-6 14-30" fill="none" />
    </g>
  ),
  nocar: (
    <g {...line}>
      <rect x="44" y="40" width="112" height="82" rx="20" fill={PAPER} />
      <rect x="56" y="54" width="40" height="30" rx="6" fill={CYAN} />
      <rect x="104" y="54" width="40" height="30" rx="6" fill={CYAN} />
      <path d="M44 98h112" stroke={RED} strokeWidth="10" />
      <circle cx="68" cy="128" r="8" fill={INK} /><circle cx="132" cy="128" r="8" fill={INK} />
    </g>
  ),
  parking: (
    <g {...line}>
      <path d="M46 108V90l16-30h64l22 30h6v18z" fill={YELLOW} />
      <path d="M68 68h24v20H58zM102 68h20l14 20h-34z" fill={CYAN} />
      <circle cx="70" cy="112" r="14" fill={PAPER} /><circle cx="134" cy="112" r="14" fill={PAPER} />
    </g>
  ),
  kids: (
    <g {...line}>
      <ellipse cx="80" cy="62" rx="26" ry="32" fill={RED} />
      <ellipse cx="124" cy="74" rx="24" ry="29" fill={CYAN} />
      <path d="M80 94q10 24 22 40M124 103q-6 18-22 31" fill="none" />
    </g>
  ),
  free: (
    <g {...line}>
      <path d="M44 56h112v22a14 14 0 000 28v22H44v-22a14 14 0 000-28z" fill={YELLOW} />
      <path d="M76 68v48" strokeDasharray="6 8" /><path d="M96 92h38" />
    </g>
  ),
};

/** Spot illustration that swaps with the chosen chip. Decorative. */
export function MorningScene({ mode, className }: { mode: MorningMode; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 160" aria-hidden="true" focusable="false" data-mode={mode}>
      <ellipse cx="100" cy="142" rx="70" ry="9" fill={INK} opacity=".14" />
      <g key={mode} className="mk3a-pop">{SCENES[mode]}</g>
    </svg>
  );
}

/** Small weekend sky for the forecast card. Decorative; the words beside it carry the facts. */
export function MorningSky({ kind, className }: { kind: MorningSkyKind; className?: string }) {
  const wet = kind === 'rain' || kind === 'snow';
  return (
    <svg className={className} viewBox="0 0 160 110" aria-hidden="true" focusable="false" data-kind={kind}>
      {kind === 'sun' || kind === 'unknown' || kind === 'cloud'
        ? <circle className="mk3a-bob" cx="108" cy="40" r="24" fill={YELLOW} />
        : <circle cx="118" cy="32" r="16" fill={PAPER} opacity=".7" />}
      {kind !== 'sun' ? <path className="mk3a-drift" d="M34 76a18 18 0 014-36 26 26 0 0148-4 20 20 0 019 40z" fill={kind === 'unknown' ? BLUE : '#c9d6f2'} /> : null}
      {wet || kind === 'cold' ? [44, 64, 84].map((x, i) => (
        kind === 'rain'
          ? <path key={x} className="mk3a-fall" style={{ animationDelay: `${i * -0.5}s` }} d={`M${x} 84l-4 10`} stroke={CYAN} strokeWidth="4" strokeLinecap="round" />
          : <circle key={x} className="mk3a-fall" style={{ animationDelay: `${i * -0.7}s` }} cx={x} cy="88" r="3.5" fill="#fff" />
      )) : null}
    </svg>
  );
}

const PEEKS: Record<PackId, { x: number; node: ReactNode }> = {
  cash: { x: 46, node: <g {...line}><rect x="0" y="22" width="34" height="56" rx="4" fill="#7ed69a" /><circle cx="17" cy="42" r="7" fill={PAPER} /></g> },
  coffee: { x: 72, node: <g {...line}><path d="M2 24h30l-4 56H6z" fill={PAPER} /><path d="M0 24h34v-8H0z" fill={RED} /></g> },
  cooler: { x: 98, node: <g {...line}><rect x="0" y="28" width="36" height="50" rx="8" fill={CYAN} /><path d="M8 28q10-16 20 0" fill="none" /></g> },
  layers: { x: 120, node: <g {...line}><path d="M4 66V34q14-24 28 0v32z" fill={BLUE} /><circle cx="18" cy="12" r="7" fill={YELLOW} /></g> },
  water: { x: 58, node: <g {...line}><rect x="6" y="8" width="20" height="72" rx="8" fill="#bfeaf5" /><rect x="9" y="0" width="14" height="9" fill={NAVY} /></g> },
  dogkit: { x: 88, node: <g {...line}><path d="M4 32a8 8 0 018-8l14 14a8 8 0 11-8 8L4 32z" fill={PAPER} /></g> },
  fare: { x: 110, node: <g {...line}><rect x="2" y="14" width="30" height="46" rx="6" fill={YELLOW} /><path d="M8 28h18" /></g> },
};

/** Tote that fills as the reader ticks the checklist. Decorative; the buttons carry the state. */
export function MorningTote({ packed, className }: { packed: readonly PackId[]; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 190" aria-hidden="true" focusable="false" data-count={packed.length}>
      <path d="M68 86V54a32 32 0 0164 0v32" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      {packed.map(id => <g key={id} transform={`translate(${PEEKS[id].x - 6} 38)`}><g className="mk3a-drop">{PEEKS[id].node}</g></g>)}
      <g {...line}>
        <path d="M38 86h124l-10 92H48z" fill={YELLOW} />
        <circle cx="100" cy="132" r="22" fill={NAVY} />
        <path d="M86 140v-12h8v-12h10v8h10v16z" fill={CYAN} strokeWidth="2" />
      </g>
    </svg>
  );
}

const QUAD: Record<string, [number, number]> = { NW: [70, 58], NE: [230, 58], SW: [70, 146], SE: [230, 146] };

/** Map fragment split the Calgary way (Centre Street and the Bow); dots mark quadrants that have a market neighbourhood. */
export function MorningHoodMap({ quadrants, className }: { quadrants: readonly string[]; className?: string }) {
  return (
    <svg className={className} viewBox="0 24 300 152" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">
      <rect width="300" height="200" fill="#dfe8fb" />
      <path d="M0 40h300M0 160h300M50 0v200M250 0v200M100 0l40 200" stroke="#fff" strokeWidth="6" fill="none" />
      <path d="M0 72C70 60 90 112 150 100s90 26 150 10" stroke={CYAN} strokeWidth="12" fill="none" />
      <path d="M150 0v200" stroke={INK} strokeWidth="2" strokeDasharray="5 7" />
      {Object.entries(QUAD).map(([q, [x, y]]) => (
        <g key={q}>
          {quadrants.includes(q) ? <circle className="mk3a-bob" cx={x} cy={y - 16} r="10" fill={RED} stroke={INK} strokeWidth="3" /> : null}
          <text x={x} y={y + 14} textAnchor="middle" fontSize="18" fontWeight="800" fill={INK}>{q}</text>
        </g>
      ))}
    </svg>
  );
}
