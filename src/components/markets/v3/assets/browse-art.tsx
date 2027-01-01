import { useEffect, useRef, type ReactNode } from 'react';
import type { Market } from '../../../../types/discovery';
import { isIndoor, season } from '../../../../lib/marketDays';
import { MarketMap } from '../../MarketMap';
import '../../../../styles/markets-v3/assets.css';

/**
 * Browse assets. Spec: docs/markets-v3/briefs/browse.md.
 * MarketEmblem draws a small night-time diorama per market: a Calgary sky
 * (Rockies or the downtown skyline with the Tower) and one hero subject per
 * kind of market. Everything is seeded by market.id, so a market always gets
 * the same picture and two markets of one kind still differ. Motion lives in
 * styles/markets-v3/assets.css (mka-*), all off under reduced motion.
 */

export type EmblemKind = 'lights' | 'vintage' | 'craft' | 'produce' | 'hall' | 'stall' | 'winter' | 'night';

export function emblemKind(market: Market): EmblemKind {
  const t = `${market.title} ${market.tags.join(' ')}`.toLowerCase();
  if (season(market) === 'Holiday' || /christmas|holiday|festive/.test(t)) return 'lights';
  if (/night market/.test(t)) return 'night';
  if (/flea|vintage|antique/.test(t)) return 'vintage';
  if (/farmers|harvest/.test(t)) return 'produce';
  if (/makers|artists?\b|artisan|craft/.test(t)) return 'craft';
  if (/food hall|public market|kitchens/.test(t)) return 'hall';
  if (/winter/.test(t)) return 'winter';
  return 'stall';
}

const INK = '#0d1b2a', YEL = '#ffdf4f', BLUE = '#1554d1', CYAN = '#22c3e6', RED = '#e5483b', PAPER = '#f6f3ec', SNOW = '#eef3fb';
const BRICK = '#b4533a', LEAF = '#3f8f5b', PLUM = '#5b3a78', ORANGE = '#f08a3c', WOOD = '#c98a4b', WOOD_D = '#8a5a34', BRASS = '#e8b64a';

const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const pick = <T,>(r: Rand, a: readonly T[]) => a[Math.floor(r() * a.length)];

/** Sky sets: sky, horizon band, far mountains, near hills/city. */
const SKIES = [
  { sky: '#0b1633', band: '#1a2b5e', mtn: '#2b3d74', city: '#101d44' },
  { sky: '#13275a', band: '#2a4587', mtn: '#3a5596', city: '#152a5c' },
  { sky: '#221a4a', band: '#43306e', mtn: '#5a4484', city: '#1c1640' },
  { sky: '#0b2a3d', band: '#15485c', mtn: '#235e72', city: '#0a2333' },
  { sky: '#1b1a45', band: '#4b2d5a', mtn: '#5d3f6e', city: '#181538' },
] as const;
const WALLS = [
  { wall: '#7a3b2e', trim: '#5a2a21', floor: '#4a2a1f' },
  { wall: '#1f4b43', trim: '#163a34', floor: '#13302b' },
  { wall: '#33406b', trim: '#252f52', floor: '#1d2542' },
  { wall: '#5b3a55', trim: '#442a40', floor: '#35202f' },
] as const;
const BRIGHTS = [YEL, CYAN, RED, '#7fd08a', ORANGE, '#f2a7c8'] as const;

const S = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

type Ctx = { r: Rand; open: boolean; indoor: boolean; snow: boolean; lit: string; accent: string; accent2: string };

/* ---------- Background pieces ---------- */

function Stars({ r, n }: { r: Rand; n: number }) {
  return (
    <g fill="#fff">
      {Array.from({ length: n }, (_, i) => {
        const x = 150 + r() * 210 - (i % 3 === 0 ? 150 : 0), y = -50 + r() * 110, big = i % 6 === 0;
        return big
          ? <path key={i} className="mka-twinkle" style={{ animationDelay: `${(i % 5) * -0.7}s` }} d={`M${x} ${y - 4}q.6 3.4 4 4q-3.4.6-4 4q-.6-3.4-4-4q3.4-.6 4-4z`} />
          : <circle key={i} className={i % 3 ? undefined : 'mka-twinkle'} style={i % 3 ? undefined : { animationDelay: `${(i % 7) * -0.5}s` }} cx={x} cy={y} r={0.9 + r() * 0.8} opacity={0.75} />;
      })}
    </g>
  );
}

function Moon({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="17" fill="#fff3c4" opacity=".1" />
      <path d={`M${x + 3} ${y - 10}a10 10 0 1 0 8 15a8 8 0 0 1-8-15z`} fill="#fff3c4" />
    </g>
  );
}

function Rockies({ r, fill, y = 100, x0 = -10, x1 = 370 }: { r: Rand; fill: string; y?: number; x0?: number; x1?: number }) {
  const pts: [number, number][] = [];
  for (let x = x0, i = 0; x <= x1 + 30; x += 22 + r() * 18, i++) pts.push([x, i % 2 ? y - 8 - r() * 10 : y - 24 - r() * 26]);
  const d = `M${x0} 132L${pts.map(p => p.join(' ')).join('L')}L${x1 + 30} 132Z`;
  const caps = pts.filter((p, i) => i % 2 === 0 && p[1] < y - 30).map(([x, py]) => `M${x} ${py}l-7 9 4-1 3 3 3-3 4 1z`).join('');
  return <g><path d={d} fill={fill} /><path d={caps} fill="#c9d4ee" opacity=".85" /></g>;
}

/** Downtown Calgary: boxes with a few lit windows, the Calgary Tower and the curved Bow. */
function Skyline({ r, x0, fill, lit, base = 112 }: { r: Rand; x0: number; fill: string; lit: string; base?: number }) {
  const blocks: ReactNode[] = [];
  let x = x0;
  const tx = x0 + 34 + Math.floor(r() * 30);
  for (let i = 0; i < 7; i++) {
    const w = 10 + Math.floor(r() * 12), h = 18 + Math.floor(r() * 34);
    blocks.push(<rect key={i} x={x} y={base - h} width={w} height={h} fill={fill} />);
    for (let wy = base - h + 5; wy < base - 4; wy += 7) for (let wx = x + 3; wx < x + w - 3; wx += 5) if (r() < 0.22) blocks.push(<rect key={`${i}-${wx}-${wy}`} x={wx} y={wy} width="2" height="3" fill={lit} opacity=".85" />);
    x += w + 1;
  }
  return (
    <g>
      <path d={`M${x0 + 18} ${base}V${base - 56}c2-6 8-9 15-10l6-1V${base}z`} fill={fill} />
      {blocks}
      <g fill={fill}>
        <path d={`M${tx - 3} ${base}L${tx - 1.6} ${base - 62}h3.2L${tx + 3} ${base}z`} />
        <rect x={tx - 7} y={base - 70} width="14" height="8" rx="2.5" />
      </g>
      <rect x={tx - 5} y={base - 74} width="10" height="4" rx="1.5" fill={RED} />
      <path d={`M${tx} ${base - 74}v-6`} stroke={fill} strokeWidth="1.5" />
      <rect x={tx - 5} y={base - 67} width="10" height="2" fill={lit} opacity=".9" />
    </g>
  );
}

/** A sagging wire of bulbs. Halos show when the market is open or hovered. */
function Bulbs({ x0, y0, x1, y1, sag, n, r, wire = '#ffffff' }: { x0: number; y0: number; x1: number; y1: number; sag: number; n: number; r: Rand; wire?: string }) {
  const at = (t: number) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)];
  const off = Math.floor(r() * 6);
  return (
    <g>
      <path d={`M${x0} ${y0}Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + sag * 2} ${x1} ${y1}`} fill="none" stroke={wire} strokeWidth="1.4" opacity=".55" />
      {Array.from({ length: n }, (_, i) => {
        const [x, y] = at((i + 0.5) / n), c = BRIGHTS[(i + off) % BRIGHTS.length];
        return (
          <g key={i} className="mka-bulb" style={{ animationDelay: `${(i % 4) * -0.65}s` }}>
            <circle className="mka-halo" cx={x} cy={y + 3} r="7" fill={c} />
            <path d={`M${x} ${y}v1`} stroke={INK} strokeWidth="2" />
            <ellipse cx={x} cy={y + 3.6} rx="2.6" ry="3.2" fill={c} stroke={INK} strokeWidth="1.2" />
          </g>
        );
      })}
    </g>
  );
}

function Bunting({ x0, x1, y, r }: { x0: number; x1: number; y: number; r: Rand }) {
  const n = 9, off = Math.floor(r() * 6);
  return (
    <g className="mka-flutter">
      <path d={`M${x0} ${y}Q${(x0 + x1) / 2} ${y + 14} ${x1} ${y}`} fill="none" stroke="#fff" strokeWidth="1.2" opacity=".6" />
      {Array.from({ length: n }, (_, i) => {
        const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, yy = y + 7 * 4 * t * (1 - t) * 0.5 * 2;
        return <path key={i} d={`M${x - 6} ${yy}h12l-6 10z`} fill={BRIGHTS[(i + off) % BRIGHTS.length]} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />;
      })}
    </g>
  );
}

function Snowfall({ r }: { r: Rand }) {
  return (
    <g fill="#fff">
      {Array.from({ length: 16 }, (_, i) => (
        <circle key={i} className="mka-snow" style={{ animationDelay: `${-r() * 8}s`, animationDuration: `${7 + (i % 4)}s` }} cx={r() * 360} cy={r() * 112} r={1 + (i % 3) * 0.6} opacity=".9" />
      ))}
    </g>
  );
}

function Steam({ x, y, d = 0 }: { x: number; y: number; d?: number }) {
  return (
    <g className="mka-steam" style={{ animationDelay: `${d}s` }}>
      <path d={`M${x} ${y}q-5-6 0-11t0-11`} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity=".75" />
    </g>
  );
}

/* ---------- Subjects, drawn facing right around x=180, ground at y=116 ---------- */

function Pumpkin({ x, y, s = 1, c = ORANGE }: { x: number; y: number; s?: number; c?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} {...S} strokeWidth={2.2 / s}>
      <ellipse cx="0" cy="0" rx="11" ry="8.5" fill={c} />
      <path d="M-4-7.5q-3 7.5 0 15.5M4-7.5q3 7.5 0 15.5" fill="none" strokeWidth={1.4 / s} />
      <path d="M0-8q1-4 4-5" fill="none" stroke={LEAF} strokeWidth={2.6 / s} />
    </g>
  );
}

function Produce({ c, flipTruck }: { c: Ctx; flipTruck: boolean }) {
  const { r } = c;
  const body = pick(r, [RED, '#2a9d8f', CYAN, BLUE, LEAF, YEL]);
  const trim = body === YEL ? BLUE : YEL;
  const win = c.open ? YEL : '#9fdcf0';
  const load = Array.from({ length: 6 }, (_, i) => ({ k: pick(r, ['p', 'p', 'c', 'a', 's', 'g'] as const), x: 116 + i * 14 + r() * 4, y: 74 - (i % 2) * 7 - r() * 3 }));
  return (
    <g>
      <g transform={flipTruck ? 'translate(360 0) scale(-1 1)' : undefined}>
        {/* headlight beam */}
        <path className="mka-glow" d="M262 88l60-14v30z" fill={YEL} opacity=".28" />
        {/* load, drawn before the bed so it sits inside */}
        {load.map((o, i) => o.k === 'p' ? <Pumpkin key={i} x={o.x} y={o.y} c={pick(r, [ORANGE, '#f2a33c', '#e86f2d'])} />
          : o.k === 'c' ? <g key={i} {...S} strokeWidth="2"><circle cx={o.x} cy={o.y} r="9" fill="#7fd08a" /><path d={`M${o.x - 6} ${o.y - 1}q6-7 12 0M${o.x} ${o.y - 9}v13`} fill="none" strokeWidth="1.3" /></g>
          : o.k === 'a' ? <g key={i} {...S} strokeWidth="1.8">{[-5, 5, 0].map((dx, j) => <circle key={j} cx={o.x + dx} cy={o.y + (j === 2 ? -6 : 2)} r="5" fill={j === 1 ? '#f2a33c' : RED} />)}</g>
          : o.k === 's' ? <g key={i} {...S} strokeWidth="2"><path d={`M${o.x - 10} ${o.y + 3}q0-8 8-7q3-6 9-4q5 3 0 10q-6 6-17 1z`} fill="#f2c15a" /></g>
          : <g key={i} {...S} strokeWidth="2"><path d={`M${o.x} ${o.y + 6}l-6-14M${o.x} ${o.y + 6}l0-16M${o.x} ${o.y + 6}l6-14`} stroke={LEAF} strokeWidth="3.2" /><circle cx={o.x} cy={o.y + 6} r="4" fill={ORANGE} /></g>)}
        <g {...S}>
          {/* bed */}
          <path d="M106 106V78h90v28z" fill={body} />
          <path d="M106 86h90M124 78v28M142 78v28M160 78v28M178 78v28" fill="none" strokeWidth="1.4" opacity=".55" />
          {/* cab + hood */}
          <path d="M196 106V64q0-7 7-7h24q5 0 8 5l11 20h15q7 0 7 7v17z" fill={body} />
          <path d="M204 64h20l10 18h-30z" fill={win} />
          <path className="mka-glow" d="M204 64h20l10 18h-30z" fill="#fff" opacity=".35" />
          <path d="M196 92h72" fill="none" stroke={trim} strokeWidth="4" />
          <path d="M196 92h72" fill="none" strokeWidth="1.2" />
          <rect x="264" y="84" width="6" height="7" rx="2" fill={YEL} />
          <path d="M100 106h172" strokeWidth="3" />
          {/* wheels */}
          {[130, 240].map(x => <g key={x}><circle cx={x} cy="108" r="12" fill={INK} /><circle cx={x} cy="108" r="5" fill={PAPER} stroke="none" /></g>)}
        </g>
      </g>
      {/* apple crate and a sunflower pail on the ground */}
      <g {...S} strokeWidth="2.2">
        <g transform={flipTruck ? 'translate(262 0)' : undefined}>
          {[0, 9, 18].map((dx, j) => <circle key={j} cx={58 + dx} cy={96 - (j === 1 ? 4 : 0)} r="5.5" fill={j === 1 ? '#7fd08a' : RED} />)}
          <path d="M50 98h34l-3 18H53z" fill={WOOD} /><path d="M52 106h30" fill="none" strokeWidth="1.3" />
        </g>
        <g transform={flipTruck ? 'translate(-258 0)' : undefined}>
          <path d="M290 116l3-18h16l3 18z" fill={BLUE} />
          {[[294, 76], [303, 70], [310, 80]].map(([x, y], j) => (
            <g key={j}><path d={`M${x} ${y}L301 100`} fill="none" stroke={LEAF} strokeWidth="2.6" />
              <circle cx={x} cy={y} r="6.5" fill={YEL} /><circle cx={x} cy={y} r="2.6" fill={WOOD_D} strokeWidth="1.2" /></g>
          ))}
        </g>
      </g>
    </g>
  );
}

function Pendant({ x, len, c, d }: { x: number; len: number; c: string; d: number }) {
  return (
    <g className="mka-sway" style={{ animationDelay: `${d}s` }}>
      <path d={`M${x} -2V${len}`} stroke={INK} strokeWidth="1.8" />
      <path className="mka-glow" d={`M${x - 8} ${len + 8}l-16 40h48l-16-40z`} fill={YEL} opacity=".16" />
      <path d={`M${x - 11} ${len + 9}q0-11 11-11t11 11z`} fill={c} {...S} strokeWidth="2.2" />
      <circle className="mka-lamp" cx={x} cy={len + 10} r="3.2" fill={YEL} stroke={INK} strokeWidth="1.2" />
    </g>
  );
}

function ArchWindow({ x, w, top, r, c }: { x: number; w: number; top: number; r: Rand; c: Ctx }) {
  const id = `aw${Math.floor(r() * 1e9)}`;
  const d = `M${x} 98V${top + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V98z`;
  const sky = pick(r, SKIES);
  return (
    <g>
      <clipPath id={id}><path d={d} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <rect x={x} y={top} width={w} height={98 - top} fill={sky.sky} />
        <circle cx={x + w * 0.7} cy={top + 16} r="5" fill="#fff3c4" />
        <Skyline r={r} x0={x - 6} fill={sky.city} lit={c.lit} base={98} />
      </g>
      <path d={d} fill="none" {...S} strokeWidth="4" stroke={PAPER} />
      <path d={`M${x + w / 2} ${top}V98M${x} ${top + w / 2 + 10}h${w}`} stroke={PAPER} strokeWidth="2.5" opacity=".9" />
      <path d={d} fill="none" {...S} strokeWidth="1.6" />
    </g>
  );
}

function Hall({ c }: { c: Ctx }) {
  const { r } = c;
  const tile = pick(r, [CYAN, '#7fd08a', YEL, '#f2a7c8']);
  const shade = pick(r, [YEL, RED, CYAN, '#7fd08a']);
  return (
    <g>
      <ArchWindow x={130} w={100} top={8} r={r} c={c} />
      <ArchWindow x={40} w={56} top={44} r={r} c={c} />
      <ArchWindow x={264} w={56} top={44} r={r} c={c} />
      {[112, 180, 248].map((x, i) => <Pendant key={x} x={x} len={i === 1 ? 14 : 24} c={i === 1 ? shade : PAPER} d={i * -0.9} />)}
      <g {...S}>
        {/* counter */}
        <path d="M64 92h232v24H64z" fill={tile} />
        {Array.from({ length: 11 }, (_, i) => <path key={i} d={`M${64 + (i + 1) * 21} 96v20`} fill="none" strokeWidth="1.2" opacity=".5" />)}
        <path d="M58 86h244v8H58z" fill={WOOD} />
        {/* bowls, coffee, bread basket */}
        <path d="M120 74h34q-2 12-17 12t-17-12z" fill={RED} /><path d="M124 74q13-5 26 0" fill="none" strokeWidth="1.6" />
        <path d="M168 66h20l-2 20h-16z" fill={PAPER} /><path d="M166 66h24v-5h-24z" fill={INK} /><rect x="171" y="72" width="14" height="6" fill={tile} strokeWidth="1.2" />
        <path d="M204 76h40l-4 10h-32z" fill={WOOD} />
        <path d="M208 76q2-14 14-12q8 1 10 12z" fill="#e0a95a" /><path d="M214 70l5 4M220 67l5 4" fill="none" strokeWidth="1.4" />
        <path d="M226 76q4-16 16-10q-2 8-4 10z" fill="#d38b3e" />
      </g>
      <Steam x={131} y={70} /><Steam x={142} y={70} d={-1.2} /><Steam x={178} y={58} d={-0.6} />
    </g>
  );
}

function Vase({ x, shape, c }: { x: number; shape: number; c: string }) {
  const d = [
    `M${x - 5} 72h10v4q9 5 9 14t-14 10q-14-1-14-10t9-14z`,
    `M${x - 9} 74h18q4 12 0 26h-18q-4-14 0-26z`,
    `M${x - 3} 60h6v12q8 6 8 16q0 12-11 12t-11-12q0-10 8-16z`,
    `M${x - 10} 80h20v20h-20z`,
  ][shape];
  return (
    <g {...S} strokeWidth="2.2">
      <path d={d} fill={c} />
      <path d={`M${x - 8} 90h16`} fill="none" stroke={PAPER} strokeWidth="2.5" opacity=".8" />
      {shape === 3 ? <path d={`M${x + 10} 85q7 0 7 6t-7 6`} fill="none" /> : null}
    </g>
  );
}

function Craft({ c, easel }: { c: Ctx; easel: boolean }) {
  const { r } = c;
  const glazes = [c.accent, BLUE, c.accent2, PAPER, LEAF, RED];
  if (easel) return (
    <g>
      <g {...S}>
        <path d="M150 116l26-96M210 116l-26-96M180 20v96" fill="none" stroke={WOOD_D} strokeWidth="4" />
        <path d="M150 116l26-96M210 116l-26-96" fill="none" strokeWidth="1.4" />
        <rect x="136" y="30" width="88" height="62" rx="3" fill={PAPER} />
        <rect x="142" y="36" width="76" height="50" fill={pick(r, ['#9fdcf0', '#f7c98a', '#c7b8f0'])} strokeWidth="1.6" />
        <circle cx={pick(r, [160, 198])} cy="52" r="8" fill={YEL} strokeWidth="1.6" />
        <path d="M142 86l18-24 12 14 14-22 32 32z" fill={BLUE} strokeWidth="1.6" />
        <path d="M181 54l-5 8 5-2 4 3 3-3z" fill="#fff" strokeWidth="1.2" />
        <path d="M130 92h100v6H130z" fill={WOOD} />
        {/* palette and a jar of brushes */}
        <path d="M84 100q0-14 20-14t22 10q0 6-8 6q-6 0-6 6t-10 4q-18 0-18-12z" fill={PAPER} />
        {[[94, 96, RED], [103, 92, YEL], [114, 94, CYAN], [96, 106, LEAF]].map(([x, y, f], i) => <circle key={i} cx={x as number} cy={y as number} r="3.2" fill={f as string} strokeWidth="1.2" />)}
        <path d="M244 82h20l-2 34h-16z" fill={c.accent2} />
        <path d="M248 82l-6-24M254 82v-28M260 82l6-22" fill="none" stroke={WOOD_D} strokeWidth="2.6" />
        <path d="M240 56l4 4M252 52v5M267 58l-3 4" fill="none" stroke={RED} strokeWidth="3" />
      </g>
    </g>
  );
  const shapes = [0, 1, 2, 3].map(() => Math.floor(r() * 4));
  return (
    <g>
      {/* pegboard with hung prints */}
      <g {...S}>
        <rect x="96" y="14" width="168" height="62" rx="6" fill="#e9dcc3" />
        <path d="M96 14h168" fill="none" strokeWidth="1" />
      </g>
      <g fill={WOOD_D} opacity=".35">{Array.from({ length: 48 }, (_, i) => <circle key={i} cx={104 + (i % 12) * 14} cy={22 + Math.floor(i / 12) * 14} r="1.4" />)}</g>
      <g {...S} strokeWidth="2">
        <rect x="108" y="22" width="30" height="38" fill={PAPER} /><rect x="112" y="26" width="22" height="30" fill={c.accent} strokeWidth="1.3" />
        <circle cx="123" cy="36" r="5" fill={PAPER} strokeWidth="1.3" /><path d="M112 56l8-10 6 6 8-8v12z" fill={BLUE} strokeWidth="1.3" />
        <rect x="222" y="24" width="30" height="30" rx="15" fill={c.accent2} /><path d="M228 44q9-14 18 0" fill="none" strokeWidth="1.6" />
        <path d="M158 22h42v26h-42z" fill={PAPER} /><path d="M164 40q6-10 12-2t12-6t8 2" fill="none" stroke={RED} strokeWidth="2.4" />
      </g>
      {/* shelf of pottery */}
      <g {...S}><path d="M92 76h176v6H92z" fill={WOOD} /></g>
      <g transform="translate(0 -26)">{[132, 160, 196, 228].map((x, i) => <Vase key={x} x={x} shape={shapes[i]} c={glazes[(i + Math.floor(r() * 6)) % glazes.length]} />)}</g>
      {/* table: yarn, plant */}
      <g {...S}>
        <path d="M74 98h212v18H74z" fill={c.accent} /><path d="M74 98h212" fill="none" />
        <path d="M86 98l6 18M112 98l6 18M240 98l6 18M266 98l6 18" fill="none" strokeWidth="1.2" opacity=".5" />
        <circle cx="120" cy="88" r="10" fill={RED} /><path d="M112 82q8 4 14 14M111 90q6 2 10 8M118 78q8 4 12 14" fill="none" strokeWidth="1.3" />
        <circle cx="142" cy="90" r="8" fill={CYAN} /><path d="M136 86q6 3 10 10M140 82q5 3 8 10" fill="none" strokeWidth="1.3" />
        <path d="M128 76l22 20M134 74l12 24" fill="none" stroke={WOOD_D} strokeWidth="2.4" />
        <path d="M222 98l2-14h20l2 14z" fill={BRICK} />
        <path d="M234 84q-12-8-10-20q10 6 10 20q0-16 10-22q2 14-10 22z" fill={LEAF} />
      </g>
    </g>
  );
}

function Vintage({ c }: { c: Ctx }) {
  const { r } = c;
  const caseA = pick(r, [BRICK, '#2a9d8f', PLUM, BLUE]), caseB = pick(r, [YEL, '#e0a95a', '#f2a7c8']);
  const shade = pick(r, [RED, '#2a9d8f', YEL, '#f2a7c8']);
  return (
    <g>
      {/* rug */}
      <ellipse cx="180" cy="114" rx="120" ry="7" fill={RED} stroke={INK} strokeWidth="2" opacity=".9" />
      <g {...S}>
        {/* floor lamp */}
        <path d="M278 114h22M289 114V50" fill="none" strokeWidth="3" />
        <g className="mka-sway-soft">
          <path className="mka-glow" d="M274 56l-16 56h62l-16-56z" fill={YEL} opacity=".16" />
          <path d="M276 30h26l8 24h-42z" fill={shade} />
          <path d="M268 54h42" fill="none" />
          <path d="M272 54v5M280 54v5M288 54v5M296 54v5M304 54v5" fill="none" strokeWidth="1.6" />
          <ellipse className="mka-lamp" cx="289" cy="56" rx="6" ry="2.5" fill={YEL} strokeWidth="1.2" />
        </g>
        {/* suitcases */}
        <rect x="104" y="92" width="66" height="22" rx="4" fill={caseA} />
        <rect x="112" y="74" width="52" height="18" rx="4" fill={caseB} />
        <path d="M126 92v22M150 92v22M120 74v18M156 74v18" fill="none" strokeWidth="1.6" />
        <path d="M130 74v-4h16v4" fill="none" />
        <circle cx="162" cy="101" r="4" fill={CYAN} strokeWidth="1.4" /><rect x="138" y="97" width="8" height="6" fill={PAPER} strokeWidth="1.2" />
        {/* gramophone on the cases */}
        <path d="M120 74v-14h40v14z" fill={WOOD} />
        <ellipse className="mka-spin" cx="140" cy="58" rx="18" ry="4.5" fill={INK} />
        <ellipse cx="140" cy="58" rx="4" ry="1.5" fill={RED} stroke="none" />
        <path d="M150 58q4-14 14-22" fill="none" strokeWidth="3.5" />
        <path d="M160 40l12-34q22 6 30 28z" fill={BRASS} />
        <ellipse cx="187" cy="20" rx="11" ry="19" transform="rotate(-50 187 20)" fill={BRASS} />
        <ellipse cx="187" cy="20" rx="6" ry="12" transform="rotate(-50 187 20)" fill="#a8741f" strokeWidth="1.6" />
        <path d="M166 34l10-22M170 37l18-20" fill="none" strokeWidth="1.2" opacity=".6" />
        {/* gilt frame leaning */}
        <g transform="rotate(6 228 114)">
          <rect x="198" y="52" width="58" height="62" rx="4" fill={BRASS} />
          <path d="M198 60q-4-4 0-8h8M256 60q4-4 0-8h-8M198 106q-4 4 0 8h8M256 106q4 4 0 8h-8" fill="none" strokeWidth="1.6" />
          <rect x="206" y="60" width="42" height="46" fill="#2a4587" strokeWidth="1.8" />
          <path d="M206 96l10-14 8 8 10-16 14 22v10h-42z" fill="#7fd08a" strokeWidth="1.4" />
          <circle cx="238" cy="70" r="4" fill={YEL} strokeWidth="1.2" />
        </g>
      </g>
    </g>
  );
}

function Spruce({ x, s, r, lights }: { x: number; s: number; r: Rand; lights: boolean }) {
  const off = Math.floor(r() * 6);
  return (
    <g transform={`translate(${x} 116) scale(${s})`}>
      <g {...S} strokeWidth={2.5 / s}>
        <path d="M-3 0v-8h6v8z" fill={WOOD_D} />
        <path d="M0-74l16 22h-7l18 24h-9l20 22h-76l20-22h-9l18-24h-7z" fill={LEAF} />
        <path d="M-9-52q9 5 18 0M-18-28q18 7 36 0M-28-6q28 8 56 0" fill="none" stroke="#fff" strokeWidth={3.4 / s} />
      </g>
      {lights ? [[-6, -46], [8, -40], [-12, -22], [4, -18], [16, -24], [-20, -8], [-4, -4], [14, -6]].map(([bx, by], i) => (
        <g key={i} className="mka-bulb" style={{ animationDelay: `${(i % 4) * -0.6}s` }}>
          <circle className="mka-halo" cx={bx} cy={by} r="5" fill={BRIGHTS[(i + off) % 6]} />
          <circle cx={bx} cy={by} r="2.2" fill={BRIGHTS[(i + off) % 6]} stroke={INK} strokeWidth="1" />
        </g>
      )) : null}
      {lights ? <path className="mka-twinkle-star" d="M0-86l3 7 7 .5-5.5 4.5 2 7-6.5-4-6.5 4 2-7-5.5-4.5 7-.5z" fill={YEL} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" /> : null}
    </g>
  );
}

function Lights({ c, r2 }: { c: Ctx; r2: Rand }) {
  const { r } = c;
  const hut = pick(r, [RED, '#2a7d5b', BLUE, WOOD, PLUM]);
  const second = r() < 0.5;
  return (
    <g>
      <Spruce x={118} s={1} r={r} lights />
      {second ? <Spruce x={262} s={0.62} r={r} lights={false} /> : (
        <g {...S}>
          <path d="M268 116V52" fill="none" strokeWidth="3.5" />
          <path className="mka-glow" d="M262 50l-14 66h40l-14-66z" fill={YEL} opacity=".18" />
          <path d="M260 40h16l-3 12h-10z" fill={INK} /><rect className="mka-lamp" x="263" y="42" width="10" height="8" fill={YEL} strokeWidth="1.2" />
          <path d="M268 40v-5" fill="none" />
          <circle cx="268" cy="70" r="7" fill="none" stroke={LEAF} strokeWidth="4" /><path d="M265 76l3 4 3-4" fill={RED} strokeWidth="1.4" />
        </g>
      )}
      <g {...S}>
        {/* chalet hut */}
        <path d="M156 116V68h84v48z" fill={hut} />
        <path d="M170 68v48M184 68v48M212 68v48M226 68v48" fill="none" strokeWidth="1.2" opacity=".45" />
        <path d="M172 80h52v24h-52z" fill={c.lit} />
        <path className="mka-glow" d="M172 104l-14 12h80l-14-12z" fill={YEL} opacity=".35" />
        <path d="M168 78l8-8h44l8 8z" fill={PAPER} />
        <path d="M168 104h60v6h-60z" fill={WOOD} />
        {/* steaming cups on the counter */}
        <path d="M182 96h9l-1 8h-7z" fill={PAPER} strokeWidth="1.6" /><path d="M204 96h9l-1 8h-7z" fill={RED} strokeWidth="1.6" />
        <path d="M148 72l50-38 50 38z" fill={WOOD_D} />
        <path d="M146 72l52-40 52 40q-6 6-12 0q-5 6-10 0q-6 7-12 0q-6 6-12 0q-6 7-12 0q-6 6-12 0q-5 6-10 0q-6 6-12 0z" fill={SNOW} />
        <circle cx="198" cy="52" r="8" fill="none" stroke={LEAF} strokeWidth="5" /><circle cx="198" cy="52" r="8" fill="none" strokeWidth="1.2" />
        <path d="M194 60l4 5 4-5z" fill={RED} strokeWidth="1.2" />
        {/* gifts */}
        <rect x="236" y="102" width="16" height="14" fill={YEL} strokeWidth="2" /><path d="M244 102v14M236 108h16" fill="none" stroke={RED} strokeWidth="2.4" />
        <rect x="140" y="106" width="14" height="10" fill={CYAN} strokeWidth="2" /><path d="M147 106v10" fill="none" stroke={PAPER} strokeWidth="2.4" />
      </g>
      <Bulbs x0={150} y0={72} x1={246} y1={72} sag={6} n={7} r={r2} wire={INK} />
      <Steam x={186} y={94} /><Steam x={208} y={94} d={-1.3} />
    </g>
  );
}

/** A small market hut with a snowy gable roof and a lit counter. */
function Hut({ x, w, top, fill, c }: { x: number; w: number; top: number; fill: string; c: Ctx }) {
  const m = x + w / 2, eave = top + w * 0.36;
  return (
    <g {...S}>
      <path d={`M${x + 4} 116V${eave}h${w - 8}V116z`} fill={fill} />
      <path d={`M${x + w * 0.2} ${eave + 12}h${w * 0.6}v${(116 - eave) * 0.45}h-${w * 0.6}z`} fill={c.lit} />
      <path className="mka-glow" d={`M${x + w * 0.2} ${eave + 12 + (116 - eave) * 0.45}l-10 ${116 - (eave + 12 + (116 - eave) * 0.45)}h${w * 0.6 + 20}l-10-${116 - (eave + 12 + (116 - eave) * 0.45)}z`} fill={YEL} opacity=".3" />
      <path d={`M${x + w * 0.16} ${eave + 12 + (116 - eave) * 0.45}h${w * 0.68}v5h-${w * 0.68}z`} fill={WOOD} />
      <path d={`M${x - 6} ${eave}L${m} ${top}L${x + w + 6} ${eave}`} fill={WOOD_D} />
      <path d={`M${x - 8} ${eave + 1}L${m} ${top - 2}L${x + w + 8} ${eave + 1}`} fill="none" stroke={SNOW} strokeWidth="6" />
      <path d={`M${x - 8} ${eave + 1}L${m} ${top - 2}L${x + w + 8} ${eave + 1}`} fill="none" strokeWidth="1.4" />
    </g>
  );
}

function LightsLane({ c, r2 }: { c: Ctx; r2: Rand }) {
  const { r } = c;
  const a = pick(r, [RED, '#2a7d5b', BLUE, PLUM]), b = pick(r, [WOOD, YEL, CYAN, RED]);
  return (
    <g>
      <Hut x={96} w={64} top={58} fill={a} c={c} />
      <Hut x={200} w={76} top={46} fill={b === a ? WOOD : b} c={c} />
      <Bulbs x0={128} y0={56} x1={238} y1={44} sag={10} n={7} r={r2} />
      <g {...S}>
        <path d="M180 116V64" fill="none" strokeWidth="3.5" />
        <path className="mka-glow" d="M174 62l-14 54h40l-14-54z" fill={YEL} opacity=".2" />
        <path d="M172 52h16l-3 12h-10z" fill={INK} /><rect className="mka-lamp" x="175" y="54" width="10" height="8" fill={YEL} strokeWidth="1.2" />
        <circle cx="180" cy="82" r="7" fill="none" stroke={LEAF} strokeWidth="4" /><path d="M177 88l3 4 3-4" fill={RED} strokeWidth="1.4" />
      </g>
      <path className="mka-twinkle-star" d="M180 10l4 9 9.5.8-7.2 6 2.3 9.2-8.6-5.2-8.6 5.2 2.3-9.2-7.2-6 9.5-.8z" fill={YEL} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M180 -10V10" stroke="#fff" strokeWidth="1.2" opacity=".5" />
      <g {...S} strokeWidth="2"><rect x="160" y="104" width="12" height="12" fill={RED} /><path d="M166 104v12" fill="none" stroke={YEL} strokeWidth="2.2" /></g>
    </g>
  );
}

function LightsTree({ c, r2 }: { c: Ctx; r2: Rand }) {
  const { r } = c;
  const sled = pick(r, [RED, BLUE, '#2a7d5b']);
  return (
    <g>
      <Spruce x={180} s={1.32} r={r2} lights />
      <g {...S} strokeWidth="2">
        <rect x="150" y="102" width="18" height="14" fill={RED} /><path d="M159 102v14M150 108h18" fill="none" stroke={YEL} strokeWidth="2.4" />
        <rect x="194" y="98" width="20" height="18" fill={CYAN} /><path d="M204 98v18" fill="none" stroke={PAPER} strokeWidth="2.4" />
        <rect x="212" y="106" width="12" height="10" fill={YEL} />
        {/* sled with parcels */}
        <path d="M232 110h46q8 0 8-8" fill="none" strokeWidth="3" />
        <path d="M236 104h40v6h-40z" fill={sled} />
        <rect x="240" y="90" width="14" height="14" fill={PAPER} /><rect x="256" y="94" width="16" height="10" fill={c.accent} />
        <path d="M247 90v14M256 99h16" fill="none" stroke={RED} strokeWidth="2" />
        {/* lantern post */}
        <path d="M108 116V60" fill="none" strokeWidth="3.5" />
        <path className="mka-glow" d="M102 58l-14 58h40l-14-58z" fill={YEL} opacity=".2" />
        <path d="M100 48h16l-3 12h-10z" fill={INK} /><rect className="mka-lamp" x="103" y="50" width="10" height="8" fill={YEL} strokeWidth="1.2" />
      </g>
    </g>
  );
}

function WinterHut({ c }: { c: Ctx }) {
  const { r } = c;
  const hut = pick(r, [RED, BLUE, '#2a9d8f', PLUM, WOOD]);
  return (
    <g>
      <Steam x={226} y={30} /><Steam x={230} y={26} d={-1.4} />
      <g {...S}>
        <path d="M222 48V30h10v18" fill="#5a6a8a" />
        <path d="M124 116V84a56 46 0 0 1 112 0v32z" fill={hut} />
        <path d="M142 116V72M160 116V56M180 116V52M200 116V56M218 116V72" fill="none" strokeWidth="1.2" opacity=".4" />
        <path d="M128 70q52-50 104 0q-8 6-14 0q-6 5-12 0q-7 6-14 0q-7 6-14 0q-7 6-14 0q-6 5-12 0q-6 5-12 0q-6 6-12 0z" fill={SNOW} />
        <path d="M166 116V84q14-14 28 0v32z" fill={c.lit} />
        <path className="mka-glow" d="M166 116l-16 0l16-8zM194 116l16 0l-16-8z" fill={YEL} opacity=".4" />
        <circle cx="190" cy="100" r="2" fill={INK} />
        {/* skates on a nail */}
        <path d="M140 84l-4 12M146 84l4 12" fill="none" strokeWidth="1.4" />
        <path d="M130 96h8v8h6v4h-14z" fill={PAPER} strokeWidth="1.8" /><path d="M129 111h16" fill="none" strokeWidth="1.8" />
        <path d="M146 96h8v8h6v4h-14z" fill={PAPER} strokeWidth="1.8" /><path d="M145 111h16" fill="none" strokeWidth="1.8" />
        {/* bench with mugs */}
        <path d="M240 104h40v5h-40zM244 109v7M276 109v7" fill={WOOD} />
        <path d="M248 96h9v8h-9z" fill={YEL} strokeWidth="1.6" /><path d="M264 96h9v8h-9z" fill={PAPER} strokeWidth="1.6" />
        {/* snowy spruce on the other side */}
      </g>
      <Steam x={252} y={92} d={-0.6} />
      <Spruce x={100} s={0.7} r={r} lights={false} />
    </g>
  );
}

function Mitten({ x, y, c, d }: { x: number; y: number; c: string; d: number }) {
  return (
    <g className="mka-swing" style={{ animationDelay: `${d}s` }}>
      <path d={`M${x} ${y}v3`} stroke={INK} strokeWidth="1.4" />
      <g {...S} strokeWidth="1.8">
        <path d={`M${x - 6} ${y + 3}h12v14q0 6-6 6t-6-6z`} fill={c} />
        <path d={`M${x + 6} ${y + 9}q5 0 4 6q-1 3-4 2`} fill={c} />
        <path d={`M${x - 6} ${y + 6}h12`} fill="none" stroke={PAPER} strokeWidth="2.6" />
      </g>
    </g>
  );
}

function Winter({ c }: { c: Ctx }) {
  const { r } = c;
  const cart = pick(r, [RED, BLUE, '#2a9d8f', PLUM]);
  const mits = [c.accent, RED, CYAN, YEL, '#f2a7c8', '#7fd08a'];
  return (
    <g>
      {/* mitten line between two poles */}
      <g {...S}><path d="M98 116V34M262 116V34" fill="none" stroke={WOOD_D} strokeWidth="4" /><path d="M98 116V34M262 116V34" fill="none" strokeWidth="1.2" /></g>
      <path d="M98 38Q180 56 262 38" fill="none" stroke="#fff" strokeWidth="1.4" opacity=".7" />
      {[0, 1, 2, 3, 4, 5].map(i => { const t = (i + 0.7) / 6.4, x = 98 + 164 * t, y = 38 + 18 * 4 * t * (1 - t) * 0.5 * 2; return <Mitten key={i} x={x} y={y - 1} c={mits[(i + Math.floor(r() * 6)) % 6]} d={i * -0.4} />; })}
      {/* toque on the left pole */}
      <g {...S} strokeWidth="2"><path d="M88 34q0-14 10-14t10 14z" fill={RED} /><rect x="86" y="31" width="24" height="6" rx="3" fill={PAPER} /><circle cx="98" cy="18" r="4.5" fill={YEL} /></g>
      <g {...S}>
        {/* cocoa cart on skis */}
        <path d="M124 110h112" fill="none" strokeWidth="3" />
        <path d="M120 116h60q6 0 8-6M184 116h60q6 0 8-6" fill="none" strokeWidth="3" />
        <path d="M132 110V80h96v30z" fill={cart} />
        <path d="M132 90h96" fill="none" stroke={PAPER} strokeWidth="4" /><path d="M132 88h96M132 92h96" fill="none" strokeWidth="1" />
        <path d="M126 80h108v-6H126z" fill={WOOD} />
        {/* kettle */}
        <path d="M150 74q-2-16 14-16t14 16z" fill={BRASS} />
        <path d="M178 66q10-2 12-10" fill="none" strokeWidth="3" /><path d="M156 58q8-10 16 0" fill="none" strokeWidth="2.4" />
        <circle cx="164" cy="56" r="2.6" fill={INK} />
        {/* mugs */}
        {[196, 212].map((x, i) => <g key={x}><path d={`M${x} 66h11v8h-11z`} fill={i ? YEL : PAPER} strokeWidth="1.8" /><path d={`M${x + 11} 68q4 0 4 3t-4 3`} fill="none" strokeWidth="1.6" /></g>)}
        {/* fire barrel */}
        <path d="M252 116l2-22h22l2 22z" fill="#5a6a8a" /><path d="M253 102h24M252 110h26" fill="none" strokeWidth="1.3" />
        <g className="mka-flame"><path d="M256 94q-2-12 6-18q0 8 4 8q2-10 8-14q2 12 0 24z" fill={ORANGE} /><path d="M262 94q0-6 4-9q1 5 4 4q1 3 0 5z" fill={YEL} strokeWidth="1.4" /></g>
      </g>
      <Steam x={190} y={52} /><Steam x={201} y={62} d={-1} /><Steam x={217} y={62} d={-1.8} />
    </g>
  );
}

function Lantern({ x, y, c, s = 1, d }: { x: number; y: number; c: string; s?: number; d: number }) {
  return (
    <g className="mka-swing" style={{ animationDelay: `${d}s` }}>
      <circle className="mka-halo" cx={x} cy={y + 9 * s} r={13 * s} fill={c} />
      <g {...S} strokeWidth="1.8">
        <ellipse cx={x} cy={y + 9 * s} rx={8 * s} ry={9 * s} fill={c} />
        <path d={`M${x - 4 * s} ${y + 1 * s}h${8 * s}M${x - 4 * s} ${y + 17 * s}h${8 * s}M${x} ${y}v${18 * s}`} fill="none" strokeWidth="1.2" />
      </g>
    </g>
  );
}

function Night({ c }: { c: Ctx }) {
  const { r } = c;
  const truck = pick(r, [CYAN, RED, YEL, '#7fd08a', '#f2a7c8']);
  const flap = truck === YEL ? RED : YEL;
  return (
    <g>
      {[[92, 20, 268, 26, 10], [70, 44, 290, 40, 8]].map(([x0, y0, x1, y1, sag], k) => (
        <g key={k}>
          <path d={`M${x0} ${y0}Q180 ${(y0 + y1) / 2 + sag * 2} ${x1} ${y1}`} fill="none" stroke="#fff" strokeWidth="1.2" opacity=".5" />
          {Array.from({ length: k ? 6 : 5 }, (_, i) => { const n = k ? 6 : 5, t = (i + 0.5) / n; const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + sag * 4 * t * (1 - t); return <Lantern key={i} x={x} y={y} s={k ? 0.8 : 1} c={BRIGHTS[(i + k * 2 + Math.floor(r() * 6)) % 6]} d={(i + k) * -0.5} />; })}
        </g>
      ))}
      <g {...S}>
        {/* food truck */}
        <path d="M112 106V62q0-6 6-6h100q6 0 10 6l16 22q4 4 4 10v12z" fill={truck} />
        <path d="M228 62l14 20h-20V62z" fill={c.open ? YEL : '#9fdcf0'} />
        <path d="M126 66h72v28h-72z" fill={c.lit} />
        <path className="mka-glow" d="M126 94l-18 22h108l-18-22z" fill={YEL} opacity=".3" />
        <path d="M120 66h88l6-12h-100z" fill={flap} />
        <path d="M120 94h88v5h-88z" fill={WOOD} />
        {/* cooks' goods in the window: skewers, cups */}
        <path d="M136 92v-14M144 92v-16M152 92v-12" fill="none" stroke={WOOD_D} strokeWidth="2" />
        <circle cx="136" cy="80" r="3" fill={RED} strokeWidth="1.2" /><circle cx="144" cy="79" r="3" fill={ORANGE} strokeWidth="1.2" /><circle cx="152" cy="83" r="3" fill={LEAF} strokeWidth="1.2" />
        <path d="M176 84h10l-1 10h-8z" fill={PAPER} strokeWidth="1.6" /><path d="M190 84h10l-1 10h-8z" fill={CYAN} strokeWidth="1.6" />
        <path d="M112 106h136" fill="none" strokeWidth="3" />
        {[140, 222].map(x => <g key={x}><circle cx={x} cy="108" r="10" fill={INK} /><circle cx={x} cy="108" r="4" fill={PAPER} stroke="none" /></g>)}
        {/* menu board */}
        <path d="M262 116l6-34h26l6 34" fill="none" stroke={WOOD_D} strokeWidth="3" />
        <rect x="264" y="76" width="32" height="26" rx="3" fill={INK} />
        <path d="M270 84h16M270 90h20M270 96h12" fill="none" stroke={c.accent} strokeWidth="2.4" />
      </g>
      <Steam x={184} y={80} />
    </g>
  );
}

function Stall({ c }: { c: Ctx }) {
  const { r } = c;
  const a = c.accent, n = 8;
  return (
    <g>
      <g {...S}>
        {/* parasol */}
        <path d="M180 22v84" fill="none" strokeWidth="3" />
        {Array.from({ length: n }, (_, i) => {
          const x0 = 102 + (156 / n) * i, x1 = x0 + 156 / n;
          return <path key={i} d={`M180 16L${x0} 50q${(x1 - x0) / 2} 7 ${x1 - x0} 0z`} fill={i % 2 ? PAPER : a} />;
        })}
        <circle cx="180" cy="14" r="3.5" fill={YEL} />
        {/* cart */}
        <path d="M124 80h112l-6 24h-100z" fill={WOOD} />
        <path d="M130 88h100M132 96h96" fill="none" strokeWidth="1.3" opacity=".5" />
        <path d="M236 84l26-6" fill="none" strokeWidth="3" />
        {[144, 216].map(x => <g key={x}><circle cx={x} cy="104" r="12" fill={PAPER} /><circle cx={x} cy="104" r="3" fill={INK} /><path d={`M${x - 12} 104h24M${x} 92v24M${x - 8} 96l16 16M${x + 8} 96l-16 16`} fill="none" strokeWidth="1.2" /></g>)}
        {/* goods: flowers in a pail, a basket of bread, jars */}
        <path d="M136 80l2-12h16l2 12z" fill={BLUE} />
        {[[140, 58, RED], [148, 54, YEL], [154, 60, '#f2a7c8']].map(([x, y, f], i) => <g key={i}><path d={`M${x} ${y}L146 70`} fill="none" stroke={LEAF} strokeWidth="2.2" /><circle cx={x as number} cy={y as number} r="5" fill={f as string} strokeWidth="1.6" /></g>)}
        <path d="M166 80q0-10 14-10t14 10z" fill="#e0a95a" /><path d="M172 74l4 4M180 72l4 4" fill="none" strokeWidth="1.3" />
        {[204, 218].map((x, i) => <g key={x}><rect x={x} y="66" width="11" height="14" rx="2" fill={i ? c.accent2 : ORANGE} strokeWidth="1.8" /><rect x={x - 1} y="62" width="13" height="4" fill={INK} strokeWidth="1" /></g>)}
      </g>
      {/* lantern hanging from the parasol edge */}
      <g className="mka-swing" style={{ animationDelay: `${-r() * 2}s` }}>
        <path d="M246 49v10" stroke={INK} strokeWidth="1.5" />
        <circle className="mka-halo" cx="246" cy="66" r="11" fill={YEL} />
        <rect x="240" y="59" width="12" height="15" rx="3" fill={YEL} stroke={INK} strokeWidth="2" />
      </g>
    </g>
  );
}

/** Square crop for the thumb: subject centre x and width, per kind (mirrored with the drawing). */
const THUMB: Record<EmblemKind, [number, number]> = {
  produce: [186, 166], hall: [180, 132], craft: [180, 150], vintage: [204, 152], lights: [188, 150], winter: [182, 158], night: [184, 150], stall: [182, 144],
};

/** Per-market identity drawing (the fallback when the organizer gave us no photo). */
export function MarketEmblem({ market, open, hot, variant = 'banner' }: { market: Market; open?: boolean; hot?: boolean; variant?: 'banner' | 'thumb' }) {
  const h = hash(market.id);
  const r = rng(h);
  const kind = emblemKind(market);
  const indoor = isIndoor(market) || kind === 'hall';
  const snow = kind === 'lights' || kind === 'winter' || season(market) === 'Holiday';
  const bunting = season(market) === 'Seasonal' && kind !== 'lights';
  const flip = ((h >>> 7) & 1) === 1;
  const sky = SKIES[h % SKIES.length];
  const wall = WALLS[(h >>> 4) % WALLS.length];
  const c: Ctx = { r: rng(h ^ 0x9e3779b9), open: !!open, indoor, snow, lit: open ? YEL : '#f3cf72', accent: BRIGHTS[(h >>> 3) % BRIGHTS.length], accent2: BRIGHTS[((h >>> 3) + 2) % BRIGHTS.length] };
  const far = (h >>> 9) % 3; // 0 Rockies, 1 skyline, 2 both
  const moonX = flip ? 170 + (h % 40) : 250 + (h % 44);

  const [tc, tw] = THUMB[kind];
  const cx = flip ? 360 - tc : tc;
  const thumbBox = `${cx - tw / 2} ${122 - tw} ${tw} ${tw}`;
  let subject: ReactNode;
  switch (kind) {
    case 'produce': subject = <Produce c={c} flipTruck={false} />; break;
    case 'hall': subject = <Hall c={c} />; break;
    case 'craft': subject = <Craft c={c} easel={/art\b|artisan|artist/i.test(market.title) || ((h >>> 11) & 3) === 0} />; break;
    case 'vintage': subject = <Vintage c={c} />; break;
    case 'lights': { const v = (h >>> 13) % 3; subject = v === 0 ? <Lights c={c} r2={rng(h + 7)} /> : v === 1 ? <LightsLane c={c} r2={rng(h + 7)} /> : <LightsTree c={c} r2={rng(h + 7)} />; break; }
    case 'winter': subject = ((h >>> 13) & 1) ? <WinterHut c={c} /> : <Winter c={c} />; break;
    case 'night': subject = <Night c={c} />; break;
    default: subject = <Stall c={c} />;
  }

  return (
    <svg className={`be mka-emb mka-${kind} be-${variant}${open ? ' is-open' : ''}${hot ? ' is-hot' : ''}`} viewBox={variant === 'thumb' ? thumbBox : '0 0 360 132'} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {indoor ? (
        <g>
          <rect y="-80" width="360" height="212" fill={wall.wall} />
          <g fill={wall.trim}>{Array.from({ length: 54 }, (_, i) => <rect key={i} x={(i % 6) * 64 + (Math.floor(i / 6) % 2 ? 32 : 0) - 20} y={Math.floor(i / 6) * 22 - 82} width="56" height="2" opacity=".6" />)}</g>
          <rect y="116" width="360" height="16" fill={wall.floor} />
        </g>
      ) : (
        <g>
          <rect y="-80" width="360" height="212" fill={sky.sky} />
          <path d="M0 70Q180 56 360 70V132H0z" fill={sky.band} opacity=".7" />
          <Stars r={r} n={30} />
          <Moon x={moonX} y={30} />
          <g transform={flip ? 'translate(360 0) scale(-1 1)' : undefined}>
            {far !== 1 ? <Rockies r={r} fill={sky.mtn} y={104} /> : null}
            {far !== 0 ? <Skyline r={r} x0={252} fill={sky.city} lit={c.lit} /> : null}
            {far === 1 ? <Skyline r={r} x0={6} fill={sky.city} lit={c.lit} /> : null}
          </g>
          <path d="M0 112h360v20H0z" fill={snow ? SNOW : '#16234a'} />
          {snow ? <path d="M0 114q30-6 60 0t60-2t60 2t60-3t60 3t60-2v4H0z" fill="#c8d6f0" /> : <path d="M0 112h360" stroke="#2e4178" strokeWidth="2" />}
        </g>
      )}
      {bunting ? <Bunting x0={96} x1={264} y={4} r={r} /> : null}
      <g className="mka-subject">
        <g transform={flip ? 'translate(360 0) scale(-1 1)' : undefined}>{subject}</g>
      </g>
      {!indoor && snow ? <Snowfall r={r} /> : null}
      {indoor ? <rect y="115" width="360" height="2" fill={INK} opacity=".5" /> : null}
    </svg>
  );
}

export type StatusState = 'open' | 'today' | 'later' | 'done' | 'none';

export function BrowseStatus({ state, label, progress }: { state: StatusState; label: string; progress?: number }) {
  return (
    <span className={`bs bs-${state}`}>
      {state === 'open' ? <i className="bs-dot" aria-hidden="true" /> : null}
      {label}
      {progress !== undefined ? <i className="bs-bar" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" /> : null}
    </span>
  );
}

export type FortnightDay = { key: string; letter: string; num: string; on: boolean; today: boolean; weekend: boolean };

export function FortnightStrip({ days }: { days: FortnightDay[] }) {
  return (
    <span className="bf" aria-hidden="true">
      {days.map((d, i) => (
        <span key={d.key} className={`bf-day${d.on ? ' is-on' : ''}${d.today ? ' is-today' : ''}${d.weekend ? ' is-weekend' : ''}`} style={{ ['--d' as string]: i }}>
          <i>{d.letter}</i><b>{d.num}</b>
        </span>
      ))}
    </span>
  );
}

export function BrowseMap({ markets, openIds, hotId, onPick, onHover }: { markets: Market[]; openIds?: Set<string>; hotId?: string; onPick: (id: string) => void; onHover?: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  // Toggled on the DOM so the pins are never reordered (that would replay their drop).
  useEffect(() => {
    box.current?.querySelectorAll('[data-pin]').forEach(p => p.classList.toggle('is-hot', p.getAttribute('data-pin') === hotId));
  });
  const idAt = (t: EventTarget) => (t as Element).closest?.('[data-pin]')?.getAttribute('data-pin') ?? '';
  return (
    <div className="bm" ref={box} onPointerOver={e => onHover?.(idAt(e.target))} onPointerLeave={() => onHover?.('')} onFocus={e => onHover?.(idAt(e.target))}>
      <MarketMap markets={markets} openIds={openIds} onPick={onPick} />
    </div>
  );
}

/** A packed-up stall at night: awning rolled, one lantern still lit. */
export function BrowseEmpty({ reason }: { reason: 'search' | 'day' | 'filter' }) {
  return (
    <svg className={`bx mka-empty bx-${reason}`} viewBox="0 0 200 130" aria-hidden="true" focusable="false">
      <rect width="200" height="130" rx="18" fill="#0b1633" />
      <path d="M0 80Q100 66 200 80V130H0z" fill="#1a2b5e" opacity=".8" />
      <g fill="#fff">{[[24, 20], [58, 34], [92, 14], [132, 30], [186, 48], [12, 54]].map(([x, y], i) => <circle key={i} className="mka-twinkle" style={{ animationDelay: `${i * -0.6}s` }} cx={x} cy={y} r="1.3" />)}</g>
      <Moon x={166} y={26} />
      <path d="M130 112V74h8V62h10v12h8V52h4v-8h3v8h4v22h9v38z" fill="#101d44" />
      <path d="M0 112h200v18H0z" fill="#16234a" /><path d="M0 112h200" stroke="#2e4178" strokeWidth="2" />
      <g {...S}>
        <path d="M58 112V50M142 112V50" fill="none" stroke={PAPER} strokeWidth="4" /><path d="M58 112V50M142 112V50" fill="none" strokeWidth="1.2" />
        {/* rolled awning */}
        <rect x="50" y="42" width="100" height="12" rx="6" fill={YEL} />
        <path d="M64 42v12M80 42v12M96 42v12M112 42v12M128 42v12" fill="none" stroke={PAPER} strokeWidth="5" />
        <rect x="50" y="42" width="100" height="12" rx="6" fill="none" />
        <path d="M62 54v8M138 54v8" fill="none" strokeWidth="1.6" />
        {/* empty counter and stacked crates */}
        <path d="M54 86h92v6H54z" fill={WOOD} />
        <path d="M64 112V98h30v14zM70 98V86" fill={WOOD_D} />
        <path d="M110 112V96h26v16z" fill={WOOD} /><path d="M114 100v12M122 100v12M130 100v12" fill="none" strokeWidth="1.2" />
      </g>
      <g className="mka-swing" style={{ transformOrigin: '100px 54px' }}>
        <path d="M100 54v10" stroke={INK} strokeWidth="1.6" />
        <circle className="mka-halo is-on" cx="100" cy="72" r="13" fill={YEL} />
        <rect x="93" y="64" width="14" height="16" rx="3" fill={YEL} stroke={INK} strokeWidth="2" />
        <path d="M95 64h10l-2-3h-6z" fill={INK} />
      </g>
      {reason === 'search' ? <g className="mka-peek" {...S}><circle cx="30" cy="92" r="12" fill="#9fdcf0" fillOpacity=".35" stroke={CYAN} strokeWidth="5" /><path d="M39 101l11 11" stroke={CYAN} strokeWidth="6" /></g> : null}
      {reason === 'day' ? (
        <g className="mka-peek" {...S} strokeWidth="2">
          <rect x="14" y="80" width="32" height="32" rx="4" fill="#fff" /><path d="M14 80h32v9H14z" fill={RED} />
          <path d="M22 76v8M38 76v8" fill="none" /><path d="M24 98l12 8M36 98l-12 8" fill="none" stroke={BLUE} strokeWidth="3" />
        </g>
      ) : null}
      {reason === 'filter' ? (
        <g className="mka-peek" {...S} strokeWidth="2.2">
          <path d="M12 88h38l-12 14v10l-14 0v-10z" fill="#9fdcf0" fillOpacity=".3" stroke={CYAN} strokeWidth="3.5" />
        </g>
      ) : null}
    </svg>
  );
}
