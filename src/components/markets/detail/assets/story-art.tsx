import type { ReactNode } from 'react';
import '../../../../styles/market-page/assets.css';

/**
 * Story assets. Spec: docs/market-page/briefs/story.md. Working placeholders:
 * keep the export names and props. Motion classes (msa-*) are driven from
 * styles/market-page/story.css and are all off under reduced motion.
 */

export type AmenityKind =
  | 'produce' | 'bakery' | 'food' | 'trucks' | 'coffee' | 'crafts' | 'antiques' | 'vintage' | 'art' | 'makers'
  | 'music' | 'fun' | 'kids' | 'family' | 'accessible' | 'indoor' | 'outdoor' | 'huts' | 'parking' | 'dogs'
  | 'free' | 'ticket' | 'charity' | 'floors' | 'alberta' | 'shop' | 'spark';

/** Order matters: the first match wins ("food trucks" before "food", "kids program" before "family"). */
const RULES: [RegExp, AmenityKind][] = [
  [/food truck/, 'trucks'], [/coffee|caf[eé]|drink|beverage/, 'coffee'], [/bak|bread/, 'bakery'],
  [/produce|fresh|farm|grow/, 'produce'], [/food|kitchen/, 'food'], [/antique/, 'antiques'], [/vintage|flea|thrift|upcycl/, 'vintage'],
  [/made in alberta/, 'alberta'], [/artist|indigenous|^art/, 'art'], [/craft|handmade/, 'crafts'], [/maker|vendor|local/, 'makers'],
  [/music/, 'music'], [/entertain|carousel/, 'fun'], [/kid/, 'kids'], [/famil/, 'family'], [/accessib/, 'accessible'],
  [/dog|pet/, 'dogs'], [/parking/, 'parking'], [/hut/, 'huts'], [/floor/, 'floors'], [/retail|shop/, 'shop'],
  [/indoor/, 'indoor'], [/outdoor/, 'outdoor'], [/charit|donation/, 'charity'], [/ticket|admission required/, 'ticket'], [/free/, 'free'],
];

export function amenityKind(label: string): AmenityKind {
  const t = label.toLowerCase();
  return RULES.find(([re]) => re.test(t))?.[1] ?? 'spark';
}

const INK = '#0d1b2a', Y = '#ffdf4f', BL = '#1554d1', CY = '#22c3e6', RD = '#e5483b', W = '#fff', LEAF = '#3f8f5b', WOOD = '#c98a4b', OR = '#f08a3c', NIGHT = '#0b1633', SKIN = '#f3c9a1', CRUST = '#e3a55b';

/* One hand for the whole set: 64 grid, 2.5 ink line, flat fills, a soft ground shadow and a white highlight here and there. */
const Ground = ({ rx = 20, y = 59 }: { rx?: number; y?: number }) => <ellipse cx="32" cy={y} rx={rx} ry="2.6" fill={INK} stroke="none" opacity=".14" />;
const Shine = ({ d }: { d: string }) => <path d={d} fill="none" stroke={W} strokeWidth="2.2" opacity=".75" />;
const Steam = ({ x, y = 20 }: { x: number; y?: number }) => (
  <g fill="none" strokeWidth="2.5" opacity=".85">
    <path className="msa-steam" d={`M${x} ${y}q-4-4 0-7.5t0-7.5`} />
    <path className="msa-steam msa-d1" d={`M${x + 9} ${y - 2}q-4-4 0-7t0-7`} />
  </g>
);
/** A simple figure standing on y: round head, rounded body. */
const Person = ({ x, y, s = 1, c, hair = INK }: { x: number; y: number; s?: number; c: string; hair?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-9 0v-9a9 9 0 0 1 18 0v9z" fill={c} strokeWidth={2.5 / s} />
    <circle cy="-24" r="6.5" fill={SKIN} strokeWidth={2.5 / s} />
    <path d="M-6.5-25a6.5 6.5 0 0 1 13 0q-6-4-13 0z" fill={hair} strokeWidth={2 / s} />
  </g>
);
const Wheel = ({ x, y, r = 6 }: { x: number; y: number; r?: number }) => (
  <g className="msa-spin"><circle cx={x} cy={y} r={r} fill={INK} /><circle cx={x} cy={y} r={r * 0.38} fill={W} strokeWidth="1.5" /><path d={`M${x - r + 1.5} ${y}h${r * 0.5}`} stroke={W} strokeWidth="1.4" /></g>
);

const ART: Record<AmenityKind, ReactNode> = {
  produce: <>
    <Ground />
    <path d="M22 40c-5-9 0-18 9-18s14 8 9 18z" fill={LEAF} /><path d="M31 24v15M26 31l5 4 5-5" fill="none" strokeWidth="2" />
    <g className="msa-bob"><circle cx="19" cy="35" r="9" fill={RD} /><path d="M14 27.5q5 3 5-1q0 4 5 1" fill={LEAF} strokeWidth="2" /><Shine d="M14 34a5 5 0 0 1 3-4" /></g>
    <g className="msa-bob msa-d1"><path d="M38 28q7-5 13 1L41 46q-2 1-3-1z" fill={OR} /><path d="M42 33l4 1M40 38l4 1" fill="none" strokeWidth="1.8" /><path d="M45 27l-3-10M47 27l3-10M49 29l8-6" fill="none" stroke={LEAF} strokeWidth="3.5" /></g>
    <path d="M9 41h46l-3 16H12z" fill={WOOD} /><path d="M11 49h42" fill="none" strokeWidth="2" /><rect x="27" y="43.5" width="10" height="3" rx="1.5" fill={INK} stroke="none" opacity=".35" />
  </>,
  bakery: <>
    <Ground />
    <Steam x={29} y={22} />
    <path d="M13 44L45 14a5 5 0 0 1 7 7L21 52z" fill={CRUST} /><path d="M26 34l4 3M33 27l4 3M40 21l4 3" fill="none" stroke="#f7dcaa" strokeWidth="2.2" />
    <path d="M9 50c0-12 10-19 23-19s23 7 23 19c0 4-2 7-6 7H15c-4 0-6-3-6-7z" fill={WOOD} />
    <path d="M21 38q5 4 4 11M31 35q5 5 4 13M41 38q4 4 3 10" fill="none" stroke="#f7dcaa" strokeWidth="2.6" /><Shine d="M15 46a12 12 0 0 1 4-7" />
  </>,
  food: <>
    <Ground rx={16} />
    <Steam x={22} y={20} />
    <path d="M14 33q18-15 36 0z" fill={Y} /><path d="M20 30q3-3 6 0t6 0t6 0t6 0" fill="none" strokeWidth="1.8" />
    <g className="msa-swing"><path d="M40 32L54 8M45 33L60 12" fill="none" stroke={WOOD} strokeWidth="6" /></g>
    <path d="M7 32h50c0 13-10 22-25 22S7 45 7 32z" fill={RD} /><path d="M11 39h42" fill="none" stroke={W} strokeWidth="3" /><path d="M23 54h18l-2 4H25z" fill={RD} />
  </>,
  trucks: <>
    <Ground rx={26} y={58} />
    <g className="msa-bob">
      <path d="M5 50V24a4 4 0 0 1 4-4h30v30z" fill={Y} /><path d="M39 28h10l8 11v11H39z" fill={CY} /><path d="M43 31h5l5 7H43z" fill={W} strokeWidth="2" />
      <path d="M10 31h24v11H10z" fill={W} /><path d="M8 31l3-6h22l3 6z" fill={RD} /><path d="M14 25l-1 6M20 25v6M26 25v6M32 25l1 6" fill="none" stroke={W} strokeWidth="1.6" />
      <path d="M10 42h24" fill="none" strokeWidth="3.5" /><path d="M3 50h56" fill="none" />
    </g>
    <Wheel x={17} y={51} /><Wheel x={48} y={51} />
  </>,
  coffee: <>
    <ellipse cx="30" cy="57" rx="23" ry="4" fill={W} />
    <Steam x={23} y={18} />
    <path d="M44 31h4a7.5 7.5 0 0 1 0 15h-4" fill="none" strokeWidth="7" /><path d="M44 31h4a7.5 7.5 0 0 1 0 15h-4" fill="none" stroke={BL} strokeWidth="2.5" />
    <path d="M12 25h32v22a9 9 0 0 1-9 9H21a9 9 0 0 1-9-9z" fill={BL} /><ellipse cx="28" cy="25" rx="16" ry="3.6" fill="#6b3f1f" />
    <path d="M28 46c-9-5-5-11 0-7c5-4 9 2 0 7z" fill={Y} strokeWidth="2" /><Shine d="M16 31v10" />
  </>,
  crafts: <>
    <Ground rx={18} />
    <path d="M46 50L58 12" fill="none" stroke={BL} strokeWidth="5" /><circle cx="58.5" cy="11" r="3.5" fill={Y} />
    <path d="M30 52q10 6 20 0" fill="none" stroke={RD} strokeWidth="2.5" />
    <circle cx="28" cy="37" r="19" fill={RD} />
    <path d="M12 30q18 3 31 21M19 20q17 7 27 24M10 41q14 1 23 14M14 49q17-13 19-31" fill="none" stroke={W} strokeWidth="1.8" opacity=".85" />
    <g className="msa-swing"><path d="M32 46L54 8" fill="none" stroke={CY} strokeWidth="5" /><path d="M32 46L54 8" fill="none" strokeWidth="1.2" opacity=".4" /><circle cx="54.5" cy="7.5" r="3.5" fill={Y} /></g>
  </>,
  antiques: <>
    <Ground rx={24} />
    <path className="msa-glow" d="M2 28l12-6h20l12 6z" fill={Y} stroke="none" opacity=".35" />
    <path d="M10 24l6-16h16l6 16z" fill={Y} /><path d="M16 14h16" fill="none" strokeWidth="1.8" opacity=".5" />
    <path d="M22 24h4v10h-4z" fill={WOOD} /><path d="M24 34c-12 3-11 17-3 19h6c8-2 9-16-3-19z" fill={BL} /><path d="M17 53h14l2 4H15z" fill={WOOD} /><Shine d="M20 40a7 7 0 0 1 2-3" />
    <path d="M38 57V44a10 10 0 0 1 20 0v13z" fill={WOOD} /><path d="M36 57h24" fill="none" />
    <circle cx="48" cy="45" r="6.5" fill={W} /><path d="M48 39.5v1.5M48 49v1.5M42.5 45h1.5M52 45h1.5" fill="none" strokeWidth="1.4" />
    <path className="msa-swing" d="M48 45v-4M48 45h3" fill="none" strokeWidth="2" />
  </>,
  vintage: <>
    <Ground rx={24} />
    <rect x="5" y="10" width="54" height="46" rx="8" fill={WOOD} /><path d="M5 48h54" fill="none" strokeWidth="2" />
    <g className="msa-spin"><circle cx="27" cy="29" r="17" fill={INK} /><circle cx="27" cy="29" r="12.5" fill="none" stroke={W} strokeWidth="1" opacity=".35" /><circle cx="27" cy="29" r="8.5" fill="none" stroke={W} strokeWidth="1" opacity=".25" /><circle cx="27" cy="29" r="5.5" fill={RD} strokeWidth="1.5" /><circle cx="27" cy="29" r="1.4" fill={W} stroke="none" /><path d="M16 22a13 13 0 0 1 6-5" fill="none" stroke={W} strokeWidth="1.8" opacity=".6" /></g>
    <circle cx="51" cy="17" r="4.5" fill={CY} /><path d="M51 17v18l-7 7" fill="none" strokeWidth="6" /><path d="M51 17v18l-7 7" fill="none" stroke={W} strokeWidth="2" />
    <circle cx="13" cy="52" r="1.6" fill={Y} strokeWidth="1.2" /><circle cx="20" cy="52" r="1.6" fill={Y} strokeWidth="1.2" />
  </>,
  art: <>
    <Ground rx={18} />
    <path d="M17 60l9-18M47 60l-9-18M32 46v12" fill="none" stroke={WOOD} strokeWidth="4.5" /><path d="M17 60l9-18M47 60l-9-18M32 46v12" fill="none" strokeWidth="1.5" opacity=".5" />
    <rect x="8" y="6" width="48" height="40" rx="3" fill={W} />
    <rect x="13" y="11" width="38" height="30" fill={CY} strokeWidth="2" />
    <path d="M13 41l10-15 7 8 7-10 14 17z" fill={LEAF} strokeWidth="2" /><path d="M20 30.5l3-4.5 3 4-3-1zM34 28l3-4 3 4-3-1z" fill={W} strokeWidth="1.4" />
    <circle className="msa-pop" cx="43" cy="18" r="4" fill={Y} strokeWidth="2" />
    <path d="M6 44h52" fill="none" stroke={WOOD} strokeWidth="5" /><path d="M6 44h52" fill="none" strokeWidth="1.2" opacity=".5" />
  </>,
  makers: <>
    <Ground rx={24} />
    <path d="M11 24v34M53 24v34" fill="none" strokeWidth="3.5" />
    <rect x="13" y="26" width="38" height="18" fill={W} strokeWidth="2" />
    <circle cx="21" cy="40" r="3.5" fill={RD} strokeWidth="2" /><rect x="28" y="34" width="8" height="10" rx="2" fill={Y} strokeWidth="2" /><path d="M41 44l4-9 4 9z" fill={CY} strokeWidth="2" />
    <path d="M7 44h50v14H7z" fill={BL} /><path d="M7 48h50" fill="none" stroke={W} strokeWidth="1.6" opacity=".6" />
    <path d="M5 20l5-12h44l5 12z" fill={Y} /><path d="M19 8l-3 12M32 8v12M45 8l3 12" fill="none" strokeWidth="1.8" />
    <g className="msa-flap">{[0, 1, 2, 3, 4, 5].map(i => <path key={i} d={`M${5 + i * 9} 20h9v4a4.5 4.5 0 0 1-9 0z`} fill={i % 2 ? W : RD} strokeWidth="2" />)}</g>
  </>,
  music: <>
    <Ground rx={16} />
    <g className="msa-bob">
      <path d="M22 46V15l28-7v32" fill="none" strokeWidth="6" /><path d="M22 46V15l28-7v32" fill="none" stroke={BL} strokeWidth="2" />
      <path d="M22 21l28-7" fill="none" strokeWidth="6" />
      <ellipse cx="15.5" cy="47" rx="8" ry="6" fill={Y} transform="rotate(-18 15.5 47)" /><ellipse cx="43.5" cy="41" rx="8" ry="6" fill={CY} transform="rotate(-18 43.5 41)" />
    </g>
    <path className="msa-pop" d="M56 48l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2z" fill={RD} strokeWidth="2" />
    <path className="msa-pop msa-d1" d="M8 16l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4z" fill={Y} strokeWidth="1.6" />
  </>,
  fun: <>
    <Ground rx={24} />
    <path d="M32 10v46" fill="none" strokeWidth="3" /><path d="M32 4l8 4-8 3z" fill={RD} strokeWidth="1.8" />
    <path d="M9 56h46v3H9z" fill={Y} />
    <g className="msa-bob"><path d="M17 30v24" fill="none" strokeWidth="2" /><path d="M9 43h11l4-5 3 1-2 6v2H10z" fill={W} /><path d="M12 47v5M19 47v5" fill="none" strokeWidth="2" /><path d="M12 43q2-3 5 0" fill="none" stroke={RD} strokeWidth="2.5" /></g>
    <g className="msa-bob msa-d1"><path d="M47 30v24" fill="none" strokeWidth="2" /><path d="M55 41H44l-4-5-3 1 2 6v2h15z" fill={Y} /><path d="M52 45v5M45 45v5" fill="none" strokeWidth="2" /><path d="M52 41q-2-3-5 0" fill="none" stroke={BL} strokeWidth="2.5" /></g>
    <path d="M5 26L32 10l27 16z" fill={RD} /><path d="M19 18l-5 8M32 10v16M45 18l5 8" fill="none" stroke={W} strokeWidth="2" opacity=".8" />
    <path d="M5 26h54" fill="none" />
    <g>{[0, 1, 2, 3, 4, 5].map(i => <path key={i} d={`M${5 + i * 9} 26h9v3a4.5 4.5 0 0 1-9 0z`} fill={i % 2 ? W : Y} strokeWidth="2" />)}</g>
  </>,
  kids: <>
    <Ground rx={14} />
    <g className="msa-float"><path d="M40 33q-6 10-10 21" fill="none" strokeWidth="1.8" /><ellipse cx="42" cy="18" rx="12" ry="14" fill={RD} /><path d="M40 32l4 0-2 3z" fill={RD} strokeWidth="1.8" /><Shine d="M35 12a7 7 0 0 1 5-4" /></g>
    <Person x={24} y={58} s={0.95} c={Y} hair={WOOD} />
    <path d="M30 46l2 6" fill="none" strokeWidth="2.5" />
  </>,
  family: <>
    <Ground rx={26} />
    <Person x={17} y={58} s={1.15} c={BL} />
    <Person x={47} y={58} s={1.15} c={RD} hair={WOOD} />
    <g className="msa-bob"><Person x={32} y={58} s={0.75} c={Y} hair="#8a5a2b" /></g>
  </>,
  accessible: <>
    <rect x="6" y="6" width="52" height="52" rx="14" fill={BL} />
    <g fill="none" stroke={W} strokeWidth="4"><circle cx="30" cy="15" r="3" fill={W} strokeWidth="1" /><path d="M29 22v15h12l5 11" /><path d="M29 29h10" />
      <path className="msa-swing" d="M22 29a12 12 0 1 0 17 16" /></g>
  </>,
  indoor: <>
    <Ground rx={24} />
    <path d="M42 18v-9h6v14" fill={RD} />
    <path d="M10 28h44v30H10z" fill={W} /><path d="M4 31L32 8l28 23" fill="none" strokeWidth="6" /><path d="M4 31L32 8l28 23" fill="none" stroke={RD} strokeWidth="2" />
    <path className="msa-glow" d="M16 34h18v14H16z" fill={Y} stroke="none" /><path d="M16 34h18v14H16zM25 34v14M16 41h18" fill="none" strokeWidth="2" />
    <path d="M40 58V40h9v18" fill={BL} /><circle cx="42.5" cy="49" r="1" fill={W} stroke="none" />
  </>,
  outdoor: <>
    <g className="msa-spin"><g stroke={Y} strokeWidth="3"><path d="M44 4v4M44 30v4M30 19h4M54 19h4M34 9l3 3M51 26l3 3M54 9l-3 3M37 26l-3 3" /></g><circle cx="44" cy="19" r="8" fill={Y} /></g>
    <path d="M2 58l18-32 11 16 7-9 22 25z" fill="#2f6fd6" /><path d="M15 35l5-9 5 8-3-2-2 3-2-2z" fill={W} strokeWidth="2" />
    <path d="M2 58c10-10 20-12 30-8s18 2 30-4v12z" fill={LEAF} />
  </>,
  huts: <>
    <Ground rx={24} />
    <path d="M12 30h40v28H12z" fill={WOOD} /><path d="M12 38h40M12 46h40" fill="none" strokeWidth="1.5" opacity=".35" />
    <path d="M24 38h16v12H24z" fill={Y} /><path d="M24 44h16M32 38v12" fill="none" strokeWidth="1.8" />
    <path d="M5 32L32 9l27 23z" fill={RD} /><path d="M8 30L32 10l24 20q-4 2-6-1-3 3-6 0-3 3-6 0-3 3-6 0-3 3-6 0-3 3-6 0-3 3-6 0z" fill={W} strokeWidth="2" />
    <path d="M10 34q22 8 44 0" fill="none" strokeWidth="1.5" />
    {[15, 24, 33, 42, 50].map((x, i) => <circle key={x} className={`msa-glow${i % 2 ? ' msa-d1' : ''}`} cx={x} cy={34 + (i === 0 || i === 4 ? 1 : 3)} r="2.6" fill={i % 2 ? CY : Y} strokeWidth="1.5" />)}
  </>,
  parking: <>
    <Ground rx={10} />
    <path d="M29 42h6v17h-6z" fill={INK} />
    <g className="msa-pop"><rect x="11" y="4" width="42" height="42" rx="10" fill={BL} /><rect x="15" y="8" width="34" height="34" rx="7" fill="none" stroke={W} strokeWidth="1.6" opacity=".55" />
      <path d="M26 36V14h8a7 7 0 0 1 0 14h-8" fill="none" stroke={W} strokeWidth="5.5" /></g>
  </>,
  dogs: <>
    <Ground rx={20} />
    <g className="msa-swing"><path d="M44 52q14-2 12-18" fill="none" strokeWidth="7" /><path d="M44 52q14-2 12-18" fill="none" stroke={WOOD} strokeWidth="2.5" /></g>
    <path d="M20 58c-3-15 4-26 15-26 9 0 13 8 13 17v9z" fill={WOOD} />
    <path d="M28 44v14M38 50v8" fill="none" strokeWidth="2" />
    <circle cx="21" cy="27" r="10.5" fill={WOOD} />
    <path d="M11 20q-6 2-4 14q4 1 7-4zM31 20q6 2 4 14q-4 1-7-4z" fill="#8a5a2b" />
    <path d="M15 31a6 5 0 0 0 12 0q-2-3-6-3t-6 3z" fill="#f3d9b1" strokeWidth="2" />
    <ellipse cx="21" cy="29.5" rx="2.6" ry="1.9" fill={INK} stroke="none" />
    <circle cx="17" cy="24" r="1.6" fill={INK} stroke="none" /><circle cx="25" cy="24" r="1.6" fill={INK} stroke="none" />
    <path d="M14 38q7 3 14 0" fill="none" stroke={RD} strokeWidth="3.5" /><circle cx="21" cy="40.5" r="2.3" fill={Y} strokeWidth="1.5" />
  </>,
  free: <>
    <Ground rx={16} />
    <g className="msa-swing"><path d="M28 4L14 4" fill="none" strokeWidth="2" /><path d="M8 8h24l26 26-22 22L10 30z" fill={Y} /><circle cx="19" cy="18" r="4" fill={W} /><path d="M24 35l7 7 13-14" fill="none" strokeWidth="4.5" /><Shine d="M14 26l8 8" /></g>
  </>,
  ticket: <>
    <Ground rx={22} />
    <g className="msa-pop"><path d="M5 17h54v10a6 6 0 0 0 0 12v10H5V39a6 6 0 0 0 0-12z" fill={Y} transform="rotate(-6 32 33)" /><path d="M42 18v30" strokeDasharray="3 4" fill="none" transform="rotate(-6 32 33)" />
      <path d="M22 22l3.5 7 7.5 1-5.5 5 1.5 7.5-7-3.8-7 3.8 1.5-7.5-5.5-5 7.5-1z" fill={RD} strokeWidth="2" transform="rotate(-6 32 33)" /></g>
  </>,
  charity: <>
    <Ground rx={18} />
    <path className="msa-pop" d="M32 36C8 22 18 2 32 14C46 2 56 22 32 36z" fill={RD} />
    <path d="M23 12a7 7 0 0 1 5 0" fill="none" stroke={W} strokeWidth="2" opacity=".75" />
    <path d="M6 44h10l9 5h12a3.5 3.5 0 0 1 0 7H23l-17-2z" fill={SKIN} /><path d="M30 56l13-5 10-9a3.5 3.5 0 0 1 5 5L45 58l-15 1" fill={SKIN} />
    <path d="M2 42h8v16H2z" fill={CY} />
  </>,
  floors: <>
    <Ground rx={22} />
    <path d="M10 14h44v44H10z" fill={W} /><path d="M6 14h52" fill="none" strokeWidth="4" /><path d="M10 36h44" fill="none" />
    <path d="M15 19h14v10H15zM15 41h14v10H15z" fill={Y} strokeWidth="2" /><path d="M35 58V44h10v14" fill={BL} strokeWidth="2" />
    <g className="msa-bob"><circle cx="42" cy="25" r="7.5" fill={CY} strokeWidth="2" /><path d="M42 29v-8m-3.5 3.5L42 21l3.5 3.5" fill="none" strokeWidth="2.4" /></g>
  </>,
  alberta: <>
    <Ground rx={16} />
    <path d="M16 5h30v53H31l-2-5-3-3-1-5-4-3-1-5-4-3z" fill={Y} />
    <path d="M19 48l7-10 4 5 5-7 10 14z" fill={BL} strokeWidth="2" /><path d="M24 41l2-3 2 2.5zM33 38.5L35 36l2 2.5z" fill={W} strokeWidth="1.2" />
    <path className="msa-pop" d="M31 29c-12-7-7-16 0-10 7-6 12 3 0 10z" fill={RD} strokeWidth="2.2" />
  </>,
  shop: <>
    <Ground rx={20} />
    <g className="msa-swing">
      <path d="M22 26v-6a10 10 0 0 1 20 0v6" fill="none" strokeWidth="3.5" />
      <path d="M12 24h40l4 34H8z" fill={CY} /><path d="M12 24h40l1 8H11z" fill={BL} strokeWidth="2" />
      <circle cx="22" cy="28" r="1.8" fill={INK} stroke="none" /><circle cx="42" cy="28" r="1.8" fill={INK} stroke="none" />
      <path d="M32 50c-8-5-5-12 0-8 5-4 8 3 0 8z" fill={Y} strokeWidth="2" />
    </g>
  </>,
  spark: <>
    <path className="msa-pop" d="M30 6l6 18 18 6-18 6-6 18-6-18-18-6 18-6z" fill={Y} />
    <path className="msa-pop msa-d1" d="M52 44l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill={CY} strokeWidth="2" />
    <circle cx="12" cy="12" r="2.2" fill={RD} strokeWidth="1.5" />
  </>,
};

/** One 64x64 illustration for an amenity. Decorative: the tile prints the label. */
export function AmenityArt({ kind, size = 56 }: { kind: AmenityKind; size?: number }) {
  return (
    <svg className={`msa msa-${kind} mpa-am`} viewBox="0 0 64 64" width={size} height={size} stroke={INK} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ART[kind]}
    </svg>
  );
}

/** Big drawn quote marks for the guide take. */
export function QuoteMarks() {
  return (
    <svg className="msa-quote" viewBox="0 0 88 60" width="66" height="45" aria-hidden="true" focusable="false">
      {[0, 46].map(x => (
        <path key={x} transform={`translate(${x} 0)`} d="M22 4h16v12c-7 1-10 5-11 11h11v29H3V33C3 16 10 7 22 4z" fill={Y} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

/** The organizer's picture, taped up like a notice on a stall. Never cropped; credit always printed. */
export function PhotoFrame({ src, alt, credit, onOpen }: { src: string; alt: string; credit: string; onOpen: () => void }) {
  return (
    <figure className="msa-frame">
      <button type="button" onClick={onOpen} aria-label={`Enlarge picture: ${alt}`}>
        <img src={src} alt={alt} loading="lazy" decoding="async" />
        <span className="msa-zoom">Tap to enlarge</span>
      </button>
      <figcaption>{credit}</figcaption>
    </figure>
  );
}
