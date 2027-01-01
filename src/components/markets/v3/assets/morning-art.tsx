/**
 * Morning section art. Brief: docs/markets-v3/briefs/morning.md.
 * Entry motion (mk3a-pop, mk3a-drop, mk3a-bob, mk3a-drift, mk3a-fall) lives in
 * morning.css; idle loops are mka-m* in assets.css. Every resting frame is complete.
 */
import type { ReactNode } from 'react';
import '../../../../styles/markets-v3/assets.css';

export type MorningMode = 'cold' | 'dog' | 'nocar' | 'parking' | 'kids' | 'free';
export type MorningSkyKind = 'sun' | 'cloud' | 'rain' | 'snow' | 'cold' | 'unknown';
export type PackId = 'cash' | 'coffee' | 'cooler' | 'layers' | 'water' | 'dogkit' | 'fare';

const INK = '#0d1b2a', NAVY = '#0b1633', YELLOW = '#ffdf4f', BLUE = '#1554d1', CYAN = '#22c3e6', RED = '#e5483b', PAPER = '#f6f3ec';
const FUR = '#c98a4b', FUR_D = '#8a5a34', LEAF = '#3f8f5b';
const line = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
const thin = { ...line, strokeWidth: 2.5 } as const;

const SCENES: Record<MorningMode, ReactNode> = {
  cold: (
    <g>
      {/* mug */}
      <g className="mka-msteam">
        <path d="M146 62q-6-8 0-15t0-15M158 62q-6-8 0-15t0-15" fill="none" stroke="#9fb3d6" strokeWidth="4" strokeLinecap="round" />
      </g>
      <g {...line}>
        <path d="M134 68h36v44q0 12-12 12h-12q-12 0-12-12z" fill={BLUE} />
        <path d="M170 78q16 0 16 14t-16 14" fill="none" />
        <path d="M140 88h24" fill="none" stroke={YELLOW} strokeWidth="5" />
      </g>
      {/* mitts */}
      <g {...line} strokeWidth="3.5">
        <path d="M24 136v-32q0-14 14-14t14 14v32z" fill={CYAN} />
        <path d="M24 112q-12-2-10-14q8-2 12 6" fill={CYAN} />
        <path d="M22 126h32v12H22z" fill={PAPER} />
      </g>
      {/* toque with a wobbling pom */}
      <g {...line}>
        <path d="M56 110c0-38 20-60 44-60s44 22 44 60z" fill={RED} />
        <path d="M78 64q-4 20-2 46M100 52v58M122 64q4 20 2 46" fill="none" strokeWidth="2.5" opacity=".55" />
        <rect x="48" y="104" width="104" height="28" rx="12" fill={PAPER} />
        <path d="M62 110v16M76 110v16M90 110v16M104 110v16M118 110v16M132 110v16" fill="none" strokeWidth="2.5" opacity=".4" />
      </g>
      <g className="mka-mpom"><circle cx="100" cy="42" r="15" fill={YELLOW} {...line} /><path d="M92 36q4-4 9-3" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></g>
    </g>
  ),
  dog: (
    <g>
      {/* tote */}
      <g {...thin} strokeWidth="3">
        <path d="M150 112v-14a12 12 0 0 1 24 0v14" fill="none" />
        <path d="M140 110h44l-4 30h-36z" fill={YELLOW} />
        <circle cx="162" cy="124" r="6" fill={NAVY} strokeWidth="2" />
      </g>
      {/* leash */}
      <path d="M90 100q30 30 50 14q8-6 4-12" fill="none" stroke={RED} strokeWidth="4" strokeLinecap="round" />
      {/* tail */}
      <g className="mka-mtail"><path d="M118 126q24-4 22-30" fill="none" stroke={INK} strokeWidth="12" strokeLinecap="round" /><path d="M118 126q24-4 22-30" fill="none" stroke={FUR} strokeWidth="6" strokeLinecap="round" /></g>
      <g {...line}>
        {/* body sitting */}
        <path d="M60 140q-4-44 26-54q30 2 36 30q4 18-4 24z" fill={FUR} />
        <path d="M74 140v-22M100 140v-18" fill="none" strokeWidth="3" />
        <path d="M66 140h18M92 140h18" fill="none" />
        {/* head */}
        <path d="M54 66q0-28 30-28t30 28q0 26-30 26t-30-26z" fill={FUR} />
        <path d="M66 78q-2 14 18 14t18-14q-6-6-18-6t-18 6z" fill={PAPER} strokeWidth="3" />
        <ellipse cx="84" cy="74" rx="6" ry="4.5" fill={INK} />
        <path d="M84 79v5q-4 4-8 1M84 84q4 4 8 1" fill="none" strokeWidth="2.5" />
        <circle cx="72" cy="62" r="3" fill={INK} stroke="none" /><circle cx="96" cy="62" r="3" fill={INK} stroke="none" />
        <path d="M60 92q24 10 48 0" fill="none" stroke={RED} strokeWidth="6" /><circle cx="84" cy="98" r="4" fill={YELLOW} strokeWidth="2" />
      </g>
      <g {...line}><path d="M58 48q-16 2-14 30q14 0 20-20z" fill={FUR_D} /></g>
      <g className="mka-mear" {...line}><path d="M110 48q16 2 14 30q-14 0-20-20z" fill={FUR_D} /></g>
    </g>
  ),
  nocar: (
    <g>
      <g {...line} strokeWidth="3">
        <path d="M0 136h200v10H0z" fill="#c9cfdb" />
        <path d="M0 136h200" fill="none" stroke={YELLOW} strokeWidth="6" />
        <path d="M0 136h200" fill="none" strokeWidth="1.5" />
      </g>
      <g className="mka-mroll">
        <g {...line}>
          <path d="M92 30l12-12h20M112 18l-10 12" fill="none" strokeWidth="3" />
          <path d="M20 124V52q0-16 16-16h118q20 0 28 18l10 24v46z" fill="#fff" />
          <path d="M20 102h172" fill="none" stroke={RED} strokeWidth="12" />
          <path d="M20 96h172M20 108h172" fill="none" strokeWidth="2" />
          <rect x="32" y="50" width="30" height="30" rx="6" fill={CYAN} strokeWidth="3" />
          <rect x="72" y="50" width="30" height="30" rx="6" fill={CYAN} strokeWidth="3" />
          <path d="M112 50h22v54h-22z" fill="#dfe6f2" strokeWidth="3" /><path d="M123 50v54" fill="none" strokeWidth="2" />
          <path d="M146 50h18q10 0 14 10l6 20h-38z" fill={CYAN} strokeWidth="3" />
          <circle cx="186" cy="100" r="4" fill={YELLOW} strokeWidth="2" />
          <circle cx="52" cy="128" r="9" fill={INK} /><circle cx="160" cy="128" r="9" fill={INK} />
        </g>
        <path className="mka-mglint" d="M38 74l14-18M78 74l14-18" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".8" />
      </g>
    </g>
  ),
  parking: (
    <g>
      <g {...line} strokeWidth="3.5">
        <path d="M172 136V40" fill="none" />
        <rect x="154" y="22" width="36" height="36" rx="8" fill={BLUE} />
        <rect x="162" y="30" width="20" height="20" rx="4" fill="none" stroke="#fff" strokeWidth="3" />
      </g>
      <g className="mka-mbounce">
        <g {...line}>
          <path d="M14 122V98q0-8 8-10l18-4 18-24q4-6 12-6h48q8 0 14 8l16 22h4q8 0 8 10v28z" fill={YELLOW} />
          <path d="M60 84l14-20h22v20z" fill={CYAN} strokeWidth="3" />
          <path d="M104 84V64h18l14 20z" fill={CYAN} strokeWidth="3" />
          <path d="M108 84v-8q0-8 8-8h6l4 16" fill={YELLOW} strokeWidth="2.5" />
          <path d="M112 70a5 5 0 0 1 10 0" fill="none" strokeWidth="2.5" />
          <path d="M14 104h8M150 104h8" fill="none" stroke={RED} strokeWidth="6" />
          <circle cx="48" cy="124" r="15" fill={INK} /><circle cx="48" cy="124" r="6" fill={PAPER} />
          <circle cx="132" cy="124" r="15" fill={INK} /><circle cx="132" cy="124" r="6" fill={PAPER} />
        </g>
      </g>
    </g>
  ),
  kids: (
    <g>
      <g className="mka-mballoon">
        <path d="M78 96q10 24 26 40" fill="none" stroke={INK} strokeWidth="2.5" />
        <ellipse cx="74" cy="56" rx="26" ry="32" fill={RED} {...line} /><path d="M70 90l8 0-4 7z" fill={RED} {...thin} />
        <path d="M60 42q4-10 12-12" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      </g>
      <g className="mka-mballoon" style={{ animationDelay: '-1.6s' }}>
        <path d="M128 104q-8 18-24 32" fill="none" stroke={INK} strokeWidth="2.5" />
        <ellipse cx="128" cy="66" rx="24" ry="30" fill={CYAN} {...line} /><path d="M124 98h8l-4 7z" fill={CYAN} {...thin} />
        <path d="M116 52q4-9 11-11" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      </g>
      {/* paper cone of berries */}
      <g {...line} strokeWidth="3">
        {[[92, 112, RED], [104, 108, '#5b3a78'], [116, 112, RED], [98, 102, '#5b3a78'], [110, 100, RED]].map(([x, y, c], i) => <circle key={i} cx={x as number} cy={y as number} r="7" fill={c as string} />)}
        <path d="M84 114h40l-20 30z" fill={PAPER} />
        <path d="M92 114l12 18M104 114l8 12" fill="none" stroke={BLUE} strokeWidth="3" />
      </g>
    </g>
  ),
  free: (
    <g className="mka-mtilt">
      <g {...line}>
        <path d="M34 50h132v24a14 14 0 0 0 0 28v24H34v-24a14 14 0 0 0 0-28z" fill={YELLOW} />
        <path d="M130 56v64" fill="none" strokeDasharray="5 8" strokeWidth="3" />
        <path d="M84 66l6 13 14 1-11 9 4 14-13-8-13 8 4-14-11-9 14-1z" fill={RED} strokeWidth="3" />
        <path d="M144 76h10M144 88h10M144 100h10" fill="none" strokeWidth="3" opacity=".5" />
      </g>
    </g>
  ),
};

/** Spot illustration that swaps with the chosen chip. Decorative. */
export function MorningScene({ mode, className }: { mode: MorningMode; className?: string }) {
  return (
    <svg className={`mka-mscene ${className ?? ''}`} viewBox="0 0 200 160" aria-hidden="true" focusable="false" data-mode={mode}>
      <ellipse cx="100" cy="144" rx="78" ry="9" fill={INK} opacity=".12" />
      <g key={mode} className="mk3a-pop">{SCENES[mode]}</g>
    </svg>
  );
}

function SkyCloud({ x, y, s = 1, fill = '#fff' }: { x: number; y: number; s?: number; fill?: string }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} d="M-30 18a14 14 0 0 1 2-28a20 20 0 0 1 38-6a16 16 0 0 1 18 14a12 12 0 0 1-2 20z" fill={fill} stroke={INK} strokeWidth={3 / s} strokeLinejoin="round" />;
}

/** Small weekend sky for the forecast card. Decorative; the words beside it carry the facts. */
export function MorningSky({ kind, className }: { kind: MorningSkyKind; className?: string }) {
  const wet = kind === 'rain' || kind === 'snow';
  return (
    <svg className={`mka-msky ${className ?? ''}`} viewBox="0 0 160 110" aria-hidden="true" focusable="false" data-kind={kind}>
      {kind === 'sun' ? (
        <g className="mk3a-bob">
          <g className="mka-mrays" stroke={YELLOW} strokeWidth="5" strokeLinecap="round">
            {Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5; return <path key={i} d={`M${80 + Math.cos(a) * 34} ${52 + Math.sin(a) * 34}L${80 + Math.cos(a) * 44} ${52 + Math.sin(a) * 44}`} />; })}
          </g>
          <circle cx="80" cy="52" r="26" fill={YELLOW} stroke={INK} strokeWidth="3.5" />
          <path d="M66 42q5-8 14-9" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        </g>
      ) : null}
      {kind === 'cloud' || kind === 'unknown' ? <circle className="mk3a-bob" cx="104" cy="38" r="22" fill={YELLOW} stroke={INK} strokeWidth="3.5" /> : null}
      {wet || kind === 'cold' ? (
        <g>
          <path d="M120 18a14 14 0 1 0 10 22a11 11 0 0 1-10-22z" fill="#fff3c4" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <g fill="#fff"><circle cx="30" cy="16" r="1.6" /><circle cx="146" cy="58" r="1.4" /><circle cx="18" cy="48" r="1.2" /></g>
        </g>
      ) : null}
      {kind === 'rain' ? [50, 66, 82, 98].map((x, i) => <path key={x} className="mk3a-fall" style={{ animationDelay: `${i * -0.45}s` }} d={`M${x} 84l-5 12`} stroke={CYAN} strokeWidth="4.5" strokeLinecap="round" />) : null}
      {kind === 'snow' ? [48, 66, 84, 102].map((x, i) => <circle key={x} className="mk3a-fall" style={{ animationDelay: `${i * -0.6}s` }} cx={x} cy={88 + (i % 2) * 6} r="4" fill="#fff" stroke={INK} strokeWidth="1.5" />) : null}
      {kind !== 'sun' ? (
        <g className="mk3a-drift">
          <SkyCloud x={72} y={60} s={1.15} fill={kind === 'unknown' ? '#9fc0ff' : wet ? '#c9d6f2' : '#fff'} />
          {kind === 'cold' ? (
            <g stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
              <path d="M62 40q0-14 12-14t12 14z" fill={RED} /><rect x="58" y="38" width="32" height="8" rx="4" fill={PAPER} /><circle cx="74" cy="23" r="5" fill={YELLOW} />
            </g>
          ) : null}
        </g>
      ) : null}
      {kind === 'cold' ? (
        <g className="mka-mglint" stroke="#fff" strokeWidth="2.5" strokeLinecap="round">
          <path d="M40 88v12M34 94h12" /><path d="M112 92v10M107 97h10" /><path d="M76 96v8M72 100h8" />
        </g>
      ) : null}
    </svg>
  );
}

/* Items for the tote: drawn from y=0 down; only the top ~45 units show above the rim. */
const PEEKS: Record<PackId, { x: number; node: ReactNode }> = {
  cash: { x: 44, node: (
    <g {...thin}>
      <rect x="-2" y="18" width="30" height="56" rx="3" fill="#8fd6a4" transform="rotate(-10 13 46)" />
      <rect x="2" y="14" width="30" height="56" rx="3" fill="#7ed69a" />
      <circle cx="17" cy="32" r="7" fill={PAPER} /><path d="M8 20h18" fill="none" strokeWidth="2" />
    </g>
  ) },
  water: { x: 64, node: (
    <g {...thin}>
      <rect x="4" y="6" width="20" height="74" rx="8" fill="#bfeaf5" />
      <path d="M4 34h20" fill="none" stroke={BLUE} strokeWidth="4" /><path d="M4 34h20" fill="none" strokeWidth="1.5" />
      <rect x="7" y="-2" width="14" height="10" rx="2" fill={NAVY} />
    </g>
  ) },
  coffee: { x: 82, node: (
    <g {...thin}>
      <path d="M2 22h30l-4 58H6z" fill={PAPER} />
      <path d="M0 14h34v9H0z" fill={RED} />
      <path d="M4 38h26" fill="none" stroke={BLUE} strokeWidth="6" /><path d="M4 38h26" fill="none" strokeWidth="1.5" />
      <path className="mka-msteam" d="M12 10q-4-5 0-9M22 10q-4-5 0-9" fill="none" stroke="#9fb3d6" strokeWidth="3" />
    </g>
  ) },
  cooler: { x: 102, node: (
    <g {...thin}>
      <path d="M8 30q12-18 24 0" fill="none" strokeWidth="3.5" />
      <rect x="0" y="28" width="40" height="52" rx="8" fill={CYAN} />
      <path d="M0 40h40" fill="none" /><rect x="14" y="44" width="12" height="6" rx="2" fill="#fff" strokeWidth="1.8" />
    </g>
  ) },
  layers: { x: 126, node: (
    <g {...thin}>
      <path d="M0 40q0-24 18-24t18 24z" fill={BLUE} />
      <rect x="-3" y="36" width="42" height="12" rx="6" fill={PAPER} />
      <circle cx="18" cy="12" r="7" fill={YELLOW} />
      <path d="M2 48h32v30H2z" fill={BLUE} />
    </g>
  ) },
  dogkit: { x: 144, node: (
    <g {...thin}>
      <path d="M2 24q10-14 22 0v50H2z" fill={RED} />
      <circle cx="13" cy="26" r="6" fill="#fff" strokeWidth="2" />
      <path d="M13 32q12 10 6 24" fill="none" stroke={YELLOW} strokeWidth="3" />
    </g>
  ) },
  fare: { x: 144, node: (
    <g {...thin}>
      <rect x="0" y="12" width="26" height="40" rx="5" fill={YELLOW} transform="rotate(8 13 32)" />
      <path d="M6 22h12M6 30h8" fill="none" strokeWidth="2" transform="rotate(8 13 32)" />
      <circle cx="16" cy="42" r="4" fill={BLUE} strokeWidth="1.8" transform="rotate(8 13 32)" />
    </g>
  ) },
};

/** Tote that fills as the reader ticks the checklist. Decorative; the buttons carry the state. `total` (optional) shows a sparkle when everything is in. */
export function MorningTote({ packed, className, total }: { packed: readonly PackId[]; className?: string; total?: number }) {
  const full = total !== undefined && total > 0 && packed.length >= total;
  return (
    <svg className={`mka-mtote ${className ?? ''}`} viewBox="0 0 200 190" aria-hidden="true" focusable="false" data-count={packed.length}>
      <ellipse cx="100" cy="182" rx="66" ry="6" fill={INK} opacity=".14" />
      <path d="M66 90V56a34 34 0 0 1 68 0v34" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <path d="M66 90V56a34 34 0 0 1 68 0v34" fill="none" stroke={YELLOW} strokeWidth="3" strokeLinecap="round" opacity=".7" />
      {packed.map(id => <g key={id} transform={`translate(${PEEKS[id].x - 6} 40)`}><g className="mk3a-drop">{PEEKS[id].node}</g></g>)}
      <g key={packed.length} className={packed.length ? 'mka-msquash' : undefined}>
        <g {...line}>
          <path d="M36 88h128l-10 90H46z" fill={YELLOW} />
          <path d="M36 88h128v10H37z" fill="#f2c93a" strokeWidth="3" />
          <path d="M60 104l4 66M140 104l-4 66" fill="none" strokeWidth="2" strokeDasharray="4 6" opacity=".5" />
          <circle cx="100" cy="136" r="24" fill={NAVY} />
          <path d="M84 146v-10h6v-8h8v-10h2v-6h2v6h2v10h6v6h8v12z" fill={CYAN} strokeWidth="0" />
          <rect x="98" y="108" width="6" height="4" rx="1" fill={RED} strokeWidth="0" />
          <circle cx="112" cy="124" r="3" fill={YELLOW} strokeWidth="0" />
        </g>
      </g>
      {full ? (
        <g className="mka-msparkle" fill={YELLOW} stroke={INK} strokeWidth="2" strokeLinejoin="round">
          <path d="M40 30l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
          <path d="M164 22l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" />
          <path d="M152 64l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2z" fill={CYAN} />
        </g>
      ) : null}
    </svg>
  );
}

const QUAD: Record<string, [number, number]> = { NW: [64, 52], NE: [208, 52], SW: [64, 132], SE: [208, 132] };

/** Map fragment split the Calgary way (Centre Street and the Bow); pins mark quadrants that have a market neighbourhood. */
export function MorningHoodMap({ quadrants, className }: { quadrants: readonly string[]; className?: string }) {
  return (
    <svg className={`mka-mmap ${className ?? ''}`} viewBox="0 24 300 152" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">
      <rect y="20" width="300" height="160" fill="#dfe8fb" />
      {/* parks */}
      <g fill="#c6e8cf"><rect x="20" y="120" width="40" height="26" rx="8" /><rect x="236" y="40" width="46" height="22" rx="8" /><circle cx="196" cy="156" r="14" /></g>
      {/* streets */}
      <g stroke="#fff" fill="none" strokeLinecap="round">
        <path d="M0 48h300M0 162h300M40 20v160M260 20v160" strokeWidth="7" />
        <path d="M0 80h300M0 130h300M95 20v160M205 20v160" strokeWidth="4" />
        <path d="M20 180C80 150 90 40 130 20" strokeWidth="5" />
      </g>
      {/* the Bow and the Elbow */}
      <path d="M-10 86C60 70 90 116 150 104s90 22 160 6" stroke={INK} strokeWidth="17" fill="none" strokeLinecap="round" />
      <path d="M-10 86C60 70 90 116 150 104s90 22 160 6" stroke={CYAN} strokeWidth="11" fill="none" strokeLinecap="round" />
      <path d="M176 180c-6-30 10-44-4-70" stroke={INK} strokeWidth="11" fill="none" strokeLinecap="round" />
      <path d="M176 180c-6-30 10-44-4-70" stroke={CYAN} strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M150 20v160" stroke={INK} strokeWidth="2.5" strokeDasharray="6 7" />
      {/* tiny Calgary Tower at the middle */}
      <g fill={INK}><path d="M160 118l1.4-22h2.6l1.4 22z" /><rect x="157" y="92" width="11" height="5" rx="1.5" /></g>
      <rect x="158.5" y="89" width="8" height="3" rx="1" fill={RED} />
      {Object.entries(QUAD).map(([q, [x, y]]) => {
        const on = quadrants.includes(q);
        return (
          <g key={q}>
            <text x={x} y={y + 18} textAnchor="middle" fontSize="20" fontWeight="800" fill={INK} stroke="#dfe8fb" strokeWidth="5" paintOrder="stroke">{q}</text>
            {on ? (
              <g className="mk3a-bob" style={{ animationDelay: `${['NW', 'NE', 'SW', 'SE'].indexOf(q) * -0.9}s` }}>
                <ellipse cx={x + 38} cy={y + 18} rx="8" ry="2.5" fill={INK} opacity=".25" />
                <path d={`M${x + 38} ${y + 18}c-10-12-14-18-14-24a14 14 0 0 1 28 0c0 6-4 12-14 24z`} fill={RED} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
                <circle cx={x + 38} cy={y - 6} r="5" fill="#fff" stroke={INK} strokeWidth="2" />
              </g>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
