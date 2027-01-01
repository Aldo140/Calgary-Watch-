/**
 * Market page hero art (every /markets/:slug). One identity scene per market:
 * the sky as it is in Calgary right now (day, dusk or night), the Rockies and
 * the skyline on the horizon, and this market's own front: its building (a
 * Quonset, a barn, a brick hall, a gallery, a chalet) or an open-air gateway
 * of booths, with its name up in marquee lights. The lights come on when the
 * market is open. Plus the CalgaryWatch Partner seal for claimed markets.
 *
 * Brief: docs/market-page/briefs/hero.md. The asset agent may replace any
 * implementation here; keep the exported names and props.
 * Styles: src/styles/market-page/hero-art.css (classes prefixed mpa-).
 * SVG + CSS only, transform/opacity motion, everything still under reduced motion.
 */
import type { CSSProperties, ReactNode } from 'react';
import '../../../../styles/market-page/hero-art.css';

export type HeroPhase = 'day' | 'dusk' | 'night';
export type HeroVariant = 'phone' | 'desk';
/** open: trading now. soon: opens within a day. later: a date further off. none: no date on file. */
export type LightState = 'open' | 'soon' | 'later' | 'none';
/** The front we draw. Building styles for indoor markets, `gate` for open-air ones. */
export type FrontStyle = 'quonset' | 'hall' | 'barn' | 'gallery' | 'chalet' | 'gate';
/** What is on the counters and out on the sidewalk. */
export type FrontGoods = 'produce' | 'vintage' | 'craft' | 'holiday' | 'food' | 'general';
export type FrontHue = 'yellow' | 'cyan' | 'red' | 'blue' | 'green';

const INK = '#0d1b2a';
const OL = '#0b1433';
const HUES: Record<FrontHue, string> = { yellow: '#ffdf4f', cyan: '#22c3e6', red: '#e5483b', blue: '#2f6bff', green: '#2fb36b' };
const ol = { stroke: OL, strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

function rng(seed: number) {
  let s = seed || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/* ── Sky ─────────────────────────────────────────────────────────────── */

const STARS = (() => {
  const r = rng(23);
  return Array.from({ length: 80 }, () => ({ x: r() * 1440, y: r() * 560, s: r() < .12 ? 1.7 : r() < .5 ? 1.1 : .7, tw: r() < .3, d: r() * 6 }));
})();

/**
 * The whole hero's backdrop: Calgary's sky right now. Night is the /markets
 * navy with stars and the real moon phase; dusk warms the horizon; day is a
 * deep brand blue with the sun and a chinook arch. White type reads on all three.
 */
export function HeroSky({ phase, variant, moonPhase = .3 }: { phase: HeroPhase; variant: HeroVariant; moonPhase?: number }) {
  const phone = variant === 'phone';
  const shadowX = moonPhase < .5 ? -44 * (moonPhase / .5) : 44 * (1 - (moonPhase - .5) / .5);
  const stops = phase === 'day'
    ? ['#0f3a9e', '#1a52c2', '#3f7fdc']
    : phase === 'dusk' ? ['#0c1440', '#3a2a6e', '#c8607a'] : ['#060e26', '#0b1838', '#1a2d62'];
  const orb = phone ? 'translate(356 318)' : 'translate(1290 150)';
  return (
    <svg className={`mpa-sky is-${phase}`} viewBox={phone ? '0 0 390 900' : '0 0 1440 900'} preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="mpa-sky-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={stops[0]} /><stop offset=".55" stopColor={stops[1]} /><stop offset="1" stopColor={stops[2]} />
        </linearGradient>
        <radialGradient id="mpa-orbglow"><stop offset="0" stopColor={phase === 'night' ? '#fff6d8' : '#ffe9a0'} stopOpacity=".38" /><stop offset="1" stopColor="#fff6d8" stopOpacity="0" /></radialGradient>
        <mask id="mpa-moonmask"><circle r="22" fill="#fff" /><circle cx={shadowX.toFixed(1)} r="22" fill="#000" /></mask>
      </defs>
      <rect width="1440" height="900" fill="url(#mpa-sky-g)" />
      {/* the chinook arch: a clear band of sky under the cloud deck */}
      <path className="mpa-arch" d="M-40 260 C 300 180, 1140 180, 1480 260 L1480 310 C 1140 238, 300 238, -40 310 Z" fill={phase === 'day' ? '#bfe0ff' : phase === 'dusk' ? '#ffb38a' : '#3a5aa8'} opacity={phase === 'day' ? .28 : .2} />
      <path d="M-40 260 C 300 180, 1140 180, 1480 260 L1480 196 C 1140 116, 300 116, -40 196 Z" fill={phase === 'day' ? '#0a2c80' : '#050b1f'} opacity={phase === 'day' ? .22 : .32} />
      {phase !== 'day' ? STARS.slice(0, phase === 'dusk' ? 26 : 80).map((s, i) => (
        <circle key={i} className={s.tw ? 'mpa-star is-tw' : 'mpa-star'} cx={s.x} cy={s.y * (phase === 'dusk' ? .6 : 1)} r={s.s} style={{ animationDelay: `${-s.d}s` }} />
      )) : null}
      {phase === 'day' ? (
        <g className="mpa-clouds" fill="#fff" opacity=".16">
          <path className="mpa-cloud" d="M120 150 q30-34 70-10 q30-20 56 8 q30 0 30 22 h-186 q0-18 30-20z" />
          <path className="mpa-cloud is-b" d="M860 90 q26-30 62-8 q26-18 50 8 q26 0 26 20 h-164 q0-16 26-20z" />
        </g>
      ) : null}
      <g transform={orb}>
        <circle r={phase === 'night' ? 90 : 120} fill="url(#mpa-orbglow)" />
        {phase === 'night' ? (
          <g><circle r="22" fill="#1b2a55" /><circle r="22" fill="#fbf3d5" mask="url(#mpa-moonmask)" /></g>
        ) : (
          <g className="mpa-sun" transform={phase === 'dusk' ? 'translate(0 60)' : undefined}>
            <g className="mpa-rays" stroke="#ffe27a" strokeWidth="4" strokeLinecap="round" opacity=".7">
              {Array.from({ length: 10 }, (_, i) => <path key={i} d="M0 -38 V -50" transform={`rotate(${i * 36})`} />)}
            </g>
            <circle r="26" fill={phase === 'dusk' ? '#ffb15c' : '#ffdf4f'} stroke={OL} strokeWidth="2" />
          </g>
        )}
      </g>
    </svg>
  );
}

/* ── Horizon ─────────────────────────────────────────────────────────── */

type Tower = { x: number; w: number; h: number; tone: 0 | 1 };
const TOWERS: Tower[] = (() => {
  const r = rng(11);
  const out: Tower[] = [];
  for (let x = 0; x < 1440;) {
    const mid = 1 - Math.min(1, Math.abs(x - 720) / 760);
    const w = 24 + r() * 34;
    out.push({ x, w, h: 24 + mid * 120 + r() * 50, tone: r() < .5 ? 0 : 1 });
    x += w + 2 + r() * 10;
  }
  return out;
})();
const WINDOWS = (() => {
  const r = rng(31);
  const out: { x: number; y: number; tw: boolean }[] = [];
  TOWERS.forEach(t => { for (let y = 240 - t.h + 8; y < 232; y += 11) for (let x = t.x + 5; x < t.x + t.w - 5; x += 8) if (r() < .26) out.push({ x, y, tw: r() < .07 }); });
  return out;
})();

/**
 * The Rockies and downtown on the horizon, behind the market. Colours follow
 * the phase through CSS variables; windows are lit at dusk and night.
 */
export function HeroHorizon({ phase, variant }: { phase: HeroPhase; variant: HeroVariant }) {
  return (
    <svg className={`mpa-horizon is-${phase}`} viewBox={variant === 'phone' ? '420 0 600 240' : '0 0 1440 240'} preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <path className="mpa-mtn-far" d="M0 240 V150 L90 92 L150 124 L240 44 L320 118 L400 80 L470 136 L560 62 L650 128 L720 92 L800 140 L880 72 L960 128 L1050 52 L1130 118 L1210 80 L1300 136 L1380 90 L1440 118 V240 Z" />
      <path className="mpa-snowcap" d="M240 44 L268 70 L254 68 L240 78 L226 66 L212 72 Z M560 62 L586 86 L570 82 L558 92 L546 82 L534 88 Z M1050 52 L1078 78 L1062 74 L1050 84 L1038 74 L1024 80 Z M880 72 L902 92 L888 90 L878 98 L868 90 L858 94 Z" />
      <path className="mpa-mtn-near" d="M0 240 V186 L120 150 L220 180 L330 140 L450 176 L560 152 L700 186 L820 156 L940 182 L1060 150 L1180 180 L1300 160 L1440 182 V240 Z" />
      {TOWERS.map((t, i) => <rect key={i} className={t.tone ? 'mpa-tower is-b' : 'mpa-tower'} x={t.x} y={240 - t.h} width={t.w} height={t.h} />)}
      {/* Calgary Tower */}
      <g className="mpa-ctower">
        <path d="M712 240 L718 70 H730 L736 240 Z" />
        <path d="M702 56 H746 L740 72 H708 Z" />
        <rect x="700" y="48" width="48" height="9" rx="2" fill="#e5483b" />
        <rect x="722" y="22" width="4" height="26" />
        <circle className="mpa-beacon" cx="724" cy="20" r="3" fill="#ff5a4e" />
      </g>
      {/* the Bow */}
      <path className="mpa-tower is-b" d="M810 240 V40 C 840 50, 860 50, 886 40 V240 Z" />
      {phase !== 'day' ? WINDOWS.map((w, i) => <rect key={i} className={w.tw ? 'mpa-win is-tw' : 'mpa-win'} x={w.x} y={w.y} width="3" height="4" style={w.tw ? { animationDelay: `${-(i % 9)}s` } : undefined} />) : null}
    </svg>
  );
}

/* ── The market's front ──────────────────────────────────────────────── */

/** Bulbs every ~`gap` units around a rectangle, clockwise from top-left. */
function perimeter(x: number, y: number, w: number, h: number, gap: number) {
  const pts: [number, number][] = [];
  const nx = Math.max(2, Math.round(w / gap)), ny = Math.max(1, Math.round(h / gap));
  for (let i = 0; i < nx; i++) pts.push([x + (w * i) / nx, y]);
  for (let i = 0; i < ny; i++) pts.push([x + w, y + (h * i) / ny]);
  for (let i = 0; i < nx; i++) pts.push([x + w - (w * i) / nx, y + h]);
  for (let i = 0; i < ny; i++) pts.push([x, y + h - (h * i) / ny]);
  return pts;
}

/** Split a long name onto two balanced lines. */
function signLines(name: string): string[] {
  if (name.length <= 15) return [name];
  const words = name.split(' ');
  if (words.length < 2) return [name];
  let best = 1, diff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
    if (d < diff) { diff = d; best = i; }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

/**
 * The market's name up in lights. Bulbs run round the board; they switch on
 * one after another when the market opens, chase while it's open, glow half
 * bright when it opens within a day and sit dark otherwise.
 */
export function MarqueeSign({ name, state, hue = 'yellow', cx = 300, y = 70, maxW = 380 }: {
  name: string; state: LightState; hue?: FrontHue; cx?: number; y?: number; maxW?: number;
}) {
  const lines = signLines(name);
  const longest = Math.max(...lines.map(l => l.length));
  const font = Math.min(46, (maxW - 56) / (longest * .56));
  const w = Math.min(maxW, Math.max(180, longest * font * .56 + 60));
  const h = lines.length * font * 1.02 + 34;
  const x = cx - w / 2;
  const bulbs = perimeter(x + 7, y + 7, w - 14, h - 14, 19);
  return (
    <g className={`mpa-marquee is-${state}`}>
      <path d={`M${x + 24} ${y + h} V${y + h + 60} M${x + w - 24} ${y + h} V${y + h + 60}`} stroke={OL} strokeWidth="6" />
      <rect x={x} y={y} width={w} height={h} rx="12" fill={INK} stroke={OL} strokeWidth="3" />
      <rect x={x + 4} y={y + 4} width={w - 8} height={h - 8} rx="9" fill="none" stroke={HUES[hue]} strokeWidth="3" />
      <rect className="mpa-marquee-glow" x={x + 14} y={y + 14} width={w - 28} height={h - 28} rx="6" fill={HUES[hue]} />
      {lines.map((l, i) => (
        <text key={i} className="mpa-marquee-text" x={cx} y={y + 17 + font * .8 + i * font * 1.02} textAnchor="middle" fontSize={font}
          {...(l.length * font * .56 > w - 50 ? { textLength: w - 50, lengthAdjust: 'spacingAndGlyphs' } : {})}>{l}</text>
      ))}
      {bulbs.map(([bx, by], i) => <circle key={i} className="mpa-bulb" cx={bx} cy={by} r="3.6" style={{ ['--i' as string]: i } as CSSProperties} />)}
    </g>
  );
}

/** A lit shop window with goods on shelves. */
function Window({ x, y, w, h, goods, r }: { x: number; y: number; w: number; h: number; goods: FrontGoods; r: () => number }) {
  const palette: Record<FrontGoods, string[]> = {
    produce: ['#e5483b', '#8fd48a', '#ffb347', '#2f9e5b'], vintage: ['#c98a4b', '#e58bd0', '#22c3e6', '#ffdf4f'],
    craft: ['#e58bd0', '#2f6bff', '#ffdf4f', '#ff9a6b'], holiday: ['#e5483b', '#2f9e5b', '#ffdf4f', '#22c3e6'],
    food: ['#ffb347', '#e5483b', '#fbf3dc', '#8fd48a'], general: ['#ffdf4f', '#e5483b', '#22c3e6', '#8fd48a'],
  };
  const cs = palette[goods];
  const shelves = [y + h * .42, y + h * .78];
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#16234d" stroke={OL} strokeWidth="2.5" />
      <rect className="mpa-window-lit" x={x + 2} y={y + 2} width={w - 4} height={h - 4} fill="url(#mpa-win-g)" />
      <g className="mpa-window-goods">
        {shelves.map((sy, si) => (
          <g key={si}>
            {Array.from({ length: Math.floor((w - 10) / 11) }, (_, i) => {
              const c = cs[Math.floor(r() * cs.length)];
              const tall = r() < .4;
              return tall
                ? <rect key={i} x={x + 6 + i * 11} y={sy - 14} width="7" height="14" rx="2" fill={c} stroke={OL} strokeWidth="1" />
                : <circle key={i} cx={x + 9.5 + i * 11} cy={sy - 5} r="4.6" fill={c} stroke={OL} strokeWidth="1" />;
            })}
            <rect x={x + 2} y={sy} width={w - 4} height="3" fill="#6b4425" />
          </g>
        ))}
      </g>
      <path d={`M${x + 8} ${y + h - 8} L${x + w * .45} ${y + 8}`} stroke="#fff" strokeWidth="5" opacity=".1" />
      <path d={`M${x + w / 2} ${y} V${y + h}`} stroke={OL} strokeWidth="2" />
    </g>
  );
}

/** Scalloped striped awning between x0 and x1 with its top at y. */
function Awning({ x0, x1, y, depth = 26, hue, id }: { x0: number; x1: number; y: number; depth?: number; hue: string; id: string }) {
  const n = Math.max(4, Math.round((x1 - x0) / 22));
  const sw = (x1 - x0) / n;
  return (
    <g className="mpa-awning">
      <clipPath id={id}><path d={`M${x0 + 8} ${y} H${x1 - 8} L${x1} ${y + depth} H${x0} Z`} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <rect x={x0} y={y} width={x1 - x0} height={depth} fill="#fbf3dc" />
        {Array.from({ length: n }, (_, i) => i % 2 ? null : <rect key={i} x={x0 + i * sw} y={y} width={sw} height={depth} fill={hue} />)}
      </g>
      <path d={`M${x0 + 8} ${y} H${x1 - 8} L${x1} ${y + depth} H${x0} Z`} fill="none" {...ol} />
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={`M${x0 + i * sw} ${y + depth} a${sw / 2} ${sw * .42} 0 0 0 ${sw} 0 Z`} fill={i % 2 ? '#fbf3dc' : hue} {...ol} strokeWidth="1.6" />
      ))}
    </g>
  );
}

/** A festoon of bulbs from (x0,y) to (x1,y), sagging by `sag`. */
function Festoon({ x0, x1, y, sag = 18, swoops = 3, offset = 0 }: { x0: number; x1: number; y: number; sag?: number; swoops?: number; offset?: number }) {
  const span = (x1 - x0) / swoops;
  const d = Array.from({ length: swoops }, (_, s) => `M${x0 + s * span} ${y} Q${x0 + (s + .5) * span} ${y + sag * 2} ${x0 + (s + 1) * span} ${y}`).join(' ');
  const colours = ['#ffdf4f', '#22c3e6', '#ff6b5e', '#fff3c4'];
  const bulbs: ReactNode[] = [];
  for (let s = 0; s < swoops; s++) for (let b = 1; b < 6; b++) {
    const t = b / 6;
    const bx = x0 + (s + t) * span, by = y + 4 * sag * t * (1 - t) + 3;
    const i = s * 6 + b + offset;
    bulbs.push(<circle key={i} className="mpa-fbulb" cx={bx} cy={by} r="3.4" style={{ ['--c' as string]: colours[i % 4], ['--i' as string]: i } as CSSProperties} />);
  }
  return <g className="mpa-festoon"><path d={d} fill="none" stroke={OL} strokeWidth="1.8" />{bulbs}</g>;
}

/** The hanging neon sign in the window: "Open" glows when trading, else "Closed" sits dark. */
function Neon({ x, y, state }: { x: number; y: number; state: LightState }) {
  if (state === 'none') return null;
  const open = state === 'open';
  return (
    <g className={`mpa-neon${open ? ' is-on' : ''}`} transform={`translate(${x} ${y})`}>
      <path d="M-22 -26 L0 -40 L22 -26" fill="none" stroke={OL} strokeWidth="1.4" />
      <rect x="-34" y="-26" width="68" height="28" rx="14" fill="#0a1230" stroke={open ? '#5dfc9b' : '#5a6488'} strokeWidth="2.5" />
      <text x="0" y="-6.5" textAnchor="middle" className="mpa-neon-text">{open ? 'Open' : 'Closed'}</text>
    </g>
  );
}

/** The sidewalk A-frame chalkboard: the next day, in chalk. */
function Chalkboard({ x, lines }: { x: number; lines: string[] }) {
  return (
    <g className="mpa-chalk" transform={`translate(${x} 0)`}>
      <path d="M-30 356 L-22 290 H22 L30 356" fill="none" stroke="#6b4425" strokeWidth="5" strokeLinecap="round" />
      <rect x="-24" y="292" width="48" height="50" rx="3" fill="#1d2b2a" stroke="#6b4425" strokeWidth="4" />
      {lines.slice(0, 2).map((l, i) => (
        <text key={i} x="0" y={i ? 332 : 313} textAnchor="middle" className={i ? 'mpa-chalk-text is-sub' : 'mpa-chalk-text'}
          {...(l.length > 6 ? { textLength: 40, lengthAdjust: 'spacingAndGlyphs' } : {})}>{l}</text>
      ))}
    </g>
  );
}

/** Things out front, per kind of market. */
function Props({ goods, side }: { goods: FrontGoods; side: 'left' | 'right' }) {
  const x = side === 'left' ? 96 : 504;
  switch (goods) {
    case 'produce':
      return (
        <g {...ol} strokeWidth="1.6">
          {[-34, 0].map((dx, i) => (
            <g key={dx} transform={`translate(${x + dx} ${i ? 0 : 0})`}>
              {[-9, 0, 9, -4.5, 4.5].map((cx, j) => <circle key={j} cx={cx} cy={j < 3 ? 326 : 318} r="5.6" fill={i ? ['#e5483b', '#ff9a6b', '#e5483b'][j % 3] : ['#8fd48a', '#2f9e5b', '#8fd48a'][j % 3]} />)}
              <rect x="-16" y="328" width="32" height="24" fill="#b7773f" /><path d={`M-16 338 h32`} fill="none" strokeWidth="1.2" />
            </g>
          ))}
          <ellipse cx={x + 30} cy="340" rx="13" ry="12" fill="#f08a3c" /><path d={`M${x + 30} 328 q2-6 7-6`} fill="none" stroke="#2f9e5b" strokeWidth="3" />
        </g>
      );
    case 'vintage':
      return (
        <g {...ol} strokeWidth="1.6">
          <path d={`M${x - 36} 352 V300 H${x + 6} V352 M${x - 40} 300 H${x + 10}`} fill="none" strokeWidth="3" />
          {['#e58bd0', '#22c3e6', '#ffdf4f'].map((c, i) => <path key={c} d={`M${x - 30 + i * 12} 302 l-6 8 v30 h14 v-30 z`} fill={c} />)}
          <path d={`M${x + 22} 352 v-40 M${x + 12} 312 h20 l-4 -14 h-12 z`} fill="#ffdf4f" className="mpa-lamp" />
        </g>
      );
    case 'craft':
      return (
        <g {...ol} strokeWidth="1.6">
          <path d={`M${x - 20} 352 L${x} 290 L${x + 20} 352 M${x} 290 V352`} fill="none" stroke="#6b4425" strokeWidth="3" />
          <rect x={x - 22} y="296" width="44" height="34" fill="#fbf3dc" />
          <path d={`M${x - 18} 326 l10-12 8 7 9-14 11 19 z`} fill="#2f6bff" strokeWidth="1" /><circle cx={x + 10} cy="306" r="4" fill="#ffdf4f" strokeWidth="1" />
        </g>
      );
    case 'holiday':
      return (
        <g {...ol} strokeWidth="1.6" transform={`translate(${x} 352)`}>
          <path d="M0-74 l18 24 h-8 l20 26 h-10 l18 18 h-76 l18-18 h-10 l20-26 h-8 z" fill="#2f9e5b" />
          <rect x="-5" y="-6" width="10" height="6" fill="#6b4425" />
          {[[-8, -40, '#e5483b'], [9, -30, '#22c3e6'], [-14, -18, '#ffdf4f'], [14, -14, '#e5483b'], [2, -52, '#ffdf4f']].map(([cx, cy, c], i) => <circle key={i} className="mpa-orn" cx={cx as number} cy={cy as number} r="3.4" fill={c as string} strokeWidth="1" style={{ ['--i' as string]: i } as CSSProperties} />)}
          <path d="M0-82 l2.6 5.4 5.8.6-4.4 3.8 1.4 5.6-5.4-3.2-5.4 3.2 1.4-5.6-4.4-3.8 5.8-.6z" fill="#ffdf4f" strokeWidth="1.2" />
        </g>
      );
    case 'food':
      return (
        <g {...ol} strokeWidth="1.6">
          <path d={`M${x} 352 V296`} stroke={OL} strokeWidth="3" />
          <path d={`M${x - 34} 300 Q${x} 272 ${x + 34} 300 Z`} fill="#e5483b" /><path d={`M${x - 12} 293 Q${x} 280 ${x + 12} 293`} fill="none" stroke="#fbf3dc" strokeWidth="3" />
          <rect x={x - 22} y="326" width="44" height="5" fill="#fbf3dc" /><path d={`M${x - 16} 331 v21 M${x + 16} 331 v21`} stroke={OL} strokeWidth="3" />
        </g>
      );
    default:
      return (
        <g {...ol} strokeWidth="1.6">
          <rect x={x - 20} y="318" width="40" height="34" rx="6" fill="#3a6b4a" />
          <circle cx={x - 8} cy="312" r="10" fill="#2f9e5b" /><circle cx={x + 8} cy="308" r="12" fill="#3fae6b" /><circle cx={x} cy="300" r="9" fill="#8fd48a" />
        </g>
      );
  }
}

/** One open-air booth for the gateway front. */
function Booth({ x, w, hue, goods, id, r }: { x: number; w: number; hue: string; goods: FrontGoods; id: string; r: () => number }) {
  return (
    <g>
      <rect x={x + 6} y="238" width={w - 12} height="62" fill="#121c3e" />
      <rect className="mpa-booth-glow" x={x + 6} y="238" width={w - 12} height="62" fill="url(#mpa-win-g)" />
      <g className="mpa-window-goods">
        {Array.from({ length: Math.floor((w - 24) / 12) }, (_, i) => <circle key={i} cx={x + 18 + i * 12} cy={292} r="5" fill={['#e5483b', '#ffdf4f', '#8fd48a', '#22c3e6', '#ff9a6b'][Math.floor(r() * 5)]} stroke={OL} strokeWidth="1" />)}
      </g>
      <path d={`M${x + 4} 206 V352 M${x + w - 4} 206 V352`} stroke={OL} strokeWidth="5" />
      <g {...ol}>
        <rect x={x} y="298" width={w} height="54" rx="3" fill="#8a5a2e" />
        <rect x={x} y="298" width={w} height="8" rx="3" fill="#b27a44" />
        <rect x={x + 8} y="314" width={w - 16} height="26" fill={hue} opacity=".9" />
      </g>
      <Awning x0={x - 6} x1={x + w + 6} y={206} depth={30} hue={hue} id={id} />
      {goods === 'holiday' ? <path d={`M${x} 208 q${w / 2} -20 ${w} 0`} fill="#f4f8ff" stroke={OL} strokeWidth="1.5" /> : null}
    </g>
  );
}

/**
 * This market's front, standing on the plaza. Indoor markets get their
 * building with the marquee over the door; open-air markets get a gateway
 * arch with the marquee on top and booths behind. State drives the lights:
 * windows, booths, marquee bulbs, festoons, the neon sign and the light pool.
 */
export function MarketFront({ style, goods, hue, name, state, chalk, snowy = false, seed = 1 }: {
  style: FrontStyle; goods: FrontGoods; hue: FrontHue; name: string; state: LightState;
  /** One or two short chalkboard lines: "Today", "Sat 9". Omit for none. */
  chalk?: string[]; snowy?: boolean; seed?: number;
}) {
  const c = HUES[hue];
  const r = rng(seed);
  const gate = style === 'gate';
  const walls: Record<Exclude<FrontStyle, 'gate'>, string> = { quonset: '#58698f', hall: '#8c3b2c', barn: '#a1322b', gallery: '#2b3f73', chalet: '#7a4a28' };
  const wall = gate ? '#000' : walls[style];
  const signY = style === 'quonset' ? 92 : style === 'hall' ? 52 : style === 'barn' ? 86 : style === 'chalet' ? 110 : 62;

  let body: ReactNode = null;
  if (style === 'quonset') {
    body = (
      <g>
        <clipPath id="mpa-qclip"><path d="M60 352 V220 C 60 90, 540 90, 540 220 V352 Z" /></clipPath>
        <path d="M60 352 V220 C 60 90, 540 90, 540 220 V352 Z" fill={wall} />
        <g clipPath="url(#mpa-qclip)">{Array.from({ length: 30 }, (_, i) => <rect key={i} x={60 + i * 16} y="80" width="7" height="280" fill="#fff" opacity=".07" />)}</g>
        <path d="M60 352 V220 C 60 90, 540 90, 540 220 V352" fill="none" stroke={OL} strokeWidth="4" />
        <path d="M76 352 V222 C 76 112, 524 112, 524 222 V352" fill="none" stroke="#8ea2c8" strokeWidth="3" opacity=".5" />
      </g>
    );
  } else if (style === 'hall') {
    body = (
      <g>
        <rect x="60" y="150" width="480" height="202" fill={wall} {...ol} strokeWidth="3" />
        <path d="M200 152 L300 100 L400 152 Z" fill={wall} {...ol} strokeWidth="3" />
        <g stroke="#5e2519" strokeWidth="1.4" opacity=".55">{Array.from({ length: 16 }, (_, i) => <path key={i} d={`M62 ${162 + i * 12} H538`} />)}</g>
        <rect x="52" y="142" width="496" height="14" fill="#c9b79a" {...ol} />
        <circle cx="300" cy="130" r="10" fill="#fbf3dc" {...ol} />
      </g>
    );
  } else if (style === 'barn') {
    body = (
      <g>
        <path d="M70 178 L120 118 L300 72 L480 118 L530 178 V352 H70 Z" fill={wall} {...ol} strokeWidth="3" />
        <g stroke="#6e1f1a" strokeWidth="2" opacity=".5">{Array.from({ length: 22 }, (_, i) => <path key={i} d={`M${86 + i * 20} 160 V352`} />)}</g>
        <path d="M58 184 L120 112 L300 62 L480 112 L542 184" fill="none" stroke="#fbf3dc" strokeWidth="8" strokeLinejoin="round" />
        <path d="M58 184 L120 112 L300 62 L480 112 L542 184" fill="none" stroke={OL} strokeWidth="2" strokeLinejoin="round" />
      </g>
    );
  } else if (style === 'gallery') {
    body = (
      <g>
        <path d="M70 352 V112 H150 V96 H450 V112 H530 V352 Z" fill={wall} {...ol} strokeWidth="3" />
        <rect x="62" y="150" width="476" height="10" fill="#f6f3ec" {...ol} />
      </g>
    );
  } else if (style === 'chalet') {
    body = (
      <g>
        <rect x="90" y="196" width="420" height="156" fill={wall} {...ol} strokeWidth="3" />
        <g stroke="#5a3418" strokeWidth="2" opacity=".6">{Array.from({ length: 12 }, (_, i) => <path key={i} d={`M92 ${206 + i * 12.5} H508`} />)}</g>
        <path d="M50 212 L300 60 L550 212" fill="#5a3418" {...ol} strokeWidth="3" />
        <path d="M70 206 L300 66 L530 206 L520 214 Q500 226 486 212 Q470 226 454 210 L300 96 L146 210 Q130 226 114 212 Q100 226 80 214 Z" fill="#f4f8ff" {...ol} />
      </g>
    );
  }

  const front = !gate ? (
    <g>
      {body}
      <Window x={style === 'chalet' ? 112 : 92} y={226} w={style === 'chalet' ? 112 : 128} h={76} goods={goods} r={r} />
      <Window x={style === 'chalet' ? 376 : 380} y={226} w={style === 'chalet' ? 112 : 128} h={76} goods={goods} r={r} />
      {/* doors */}
      <g {...ol} strokeWidth="2.5">
        <rect x="250" y="236" width="100" height="116" fill="#1a2550" />
        <rect className="mpa-window-lit" x="254" y="240" width="92" height="112" fill="url(#mpa-win-g)" stroke="none" />
        <path d="M300 236 V352" />
        <path d="M288 296 v14 M312 296 v14" strokeWidth="3.5" stroke="#e8b64a" />
      </g>
      <Awning x0={236} x1={364} y={206} depth={28} hue={c} id={`mpa-aw-${seed}`} />
      <Awning x0={84} x1={228} y={206} depth={20} hue={c} id={`mpa-aw2-${seed}`} />
      <Awning x0={372} x1={516} y={206} depth={20} hue={c} id={`mpa-aw3-${seed}`} />
      <Neon x={300} y={284} state={state} />
      <Festoon x0={style === 'quonset' ? 96 : 66} x1={style === 'quonset' ? 504 : 534} y={194} sag={7} swoops={4} />
    </g>
  ) : (
    <g>
      <Booth x={104} w={118} hue={c} goods={goods} id={`mpa-b1-${seed}`} r={r} />
      <Booth x={241} w={118} hue={HUES[hue === 'yellow' ? 'cyan' : 'yellow']} goods={goods} id={`mpa-b2-${seed}`} r={r} />
      <Booth x={378} w={118} hue={HUES[hue === 'red' ? 'blue' : 'red']} goods={goods} id={`mpa-b3-${seed}`} r={r} />
      <Festoon x0={70} x1={530} y={178} sag={12} swoops={3} offset={7} />
      {/* gateway posts */}
      <g {...ol} strokeWidth="2.5">
        <rect x="56" y="120" width="18" height="232" rx="3" fill="#2a3a70" />
        <rect x="526" y="120" width="18" height="232" rx="3" fill="#2a3a70" />
        <path d="M65 124 Q300 40 535 124" fill="none" stroke={OL} strokeWidth="8" />
        <path d="M65 124 Q300 40 535 124" fill="none" stroke={c} strokeWidth="4" />
      </g>
    </g>
  );

  return (
    <svg className={`mpa-front is-${state} is-${style}`} viewBox="0 0 600 380" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="mpa-win-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff0b8" /><stop offset="1" stopColor="#ffb84d" /></linearGradient>
        <radialGradient id="mpa-pool-g"><stop offset="0" stopColor="#ffcf6b" stopOpacity=".7" /><stop offset="1" stopColor="#ffcf6b" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse className="mpa-pool" cx="300" cy="356" rx="330" ry="34" fill="url(#mpa-pool-g)" />
      <ellipse cx="300" cy="356" rx="270" ry="8" fill="#050b1f" opacity=".45" />
      {!gate && style !== 'quonset' && style !== 'chalet' ? (
        <g className="mpa-flags">{[130, 210, 390, 470].map((fx, i) => (
          <g key={fx} transform={`translate(${fx} ${style === 'barn' ? 138 - (i === 1 || i === 2 ? 30 : 0) : style === 'hall' ? 142 : 112})`}>
            <path d="M0 0 V-34" stroke={OL} strokeWidth="2.5" />
            <path className="mpa-flag" d="M0 -34 L22 -28 L0 -20 Z" fill={i % 2 ? c : '#fbf3dc'} stroke={OL} strokeWidth="1.5" style={{ animationDelay: `${-i * .4}s` }} />
          </g>
        ))}</g>
      ) : null}
      {front}
      <MarqueeSign name={name} state={state} hue={hue} cx={300} y={signY} maxW={gate ? 400 : 360} />
      <Props goods={goods} side="left" />
      {goods !== 'holiday' ? <Props goods={goods === 'produce' ? 'general' : goods} side="right" /> : <Props goods="general" side="right" />}
      {chalk?.length ? <Chalkboard x={gate ? 300 : 196} lines={chalk} /> : null}
      {snowy ? <path d="M40 354 q30-7 60-1 t70-1 t80 1 t80-2 t80 2 t60-1 t50 1 v4 H40 Z" fill="#eef3fb" opacity=".9" /> : null}
    </svg>
  );
}

/* ── Glow and beams ──────────────────────────────────────────────────── */

/**
 * Light behind the front. A soft warm halo always (brighter when open), and
 * two searchlight beams sweeping the sky while the market is open after dark.
 * Sits behind MarketFront inside the same box.
 */
export function FrontGlow({ state, phase }: { state: LightState; phase: HeroPhase }) {
  const beams = state === 'open' && phase !== 'day';
  return (
    <span className={`mpa-glow is-${state} is-${phase}`} aria-hidden="true">
      <i className="mpa-halo" />
      {beams ? <><i className="mpa-beam" /><i className="mpa-beam is-b" /></> : null}
    </span>
  );
}

/* ── Partner seal ────────────────────────────────────────────────────── */

/**
 * The CalgaryWatch Partner seal for claimed markets: a yellow rosette with the
 * city-spark mark, ring text that slowly turns, a foil glint and two ribbon
 * tails. It stamps in once when the page opens.
 */
export function PartnerSeal({ size = 120, ring = 'CalgaryWatch Partner  ✦  Confirmed by the organizer  ✦  ' }: { size?: number; ring?: string }) {
  const petals = 24;
  const rosette = Array.from({ length: petals * 2 }, (_, i) => {
    const a = (i / (petals * 2)) * Math.PI * 2;
    const rad = i % 2 ? 90 : 98;
    return `${(100 + Math.cos(a) * rad).toFixed(1)},${(100 + Math.sin(a) * rad).toFixed(1)}`;
  }).join(' ');
  return (
    <span className="mpa-seal" style={{ width: size, height: size * 1.18 }} aria-hidden="true">
      <svg viewBox="0 0 200 236" width={size} height={size * 1.18} focusable="false">
        <defs>
          <path id="mpa-seal-ring" d="M100 100 m-70 0 a70 70 0 1 1 140 0 a70 70 0 1 1 -140 0" />
          <linearGradient id="mpa-seal-foil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff1a0" /><stop offset=".45" stopColor="#ffdf4f" /><stop offset="1" stopColor="#f2b928" /></linearGradient>
          <clipPath id="mpa-seal-clip"><polygon points={rosette} /></clipPath>
        </defs>
        <g className="mpa-seal-tails" stroke={OL} strokeWidth="3" strokeLinejoin="round">
          <path d="M70 160 L52 230 L72 218 L84 234 L98 168 Z" fill="#1554d1" />
          <path d="M130 160 L148 230 L128 218 L116 234 L102 168 Z" fill="#22c3e6" />
        </g>
        <polygon points={rosette} fill="url(#mpa-seal-foil)" stroke={OL} strokeWidth="3" strokeLinejoin="round" />
        <g clipPath="url(#mpa-seal-clip)"><rect className="mpa-seal-glint" x="-60" y="-20" width="40" height="260" fill="#fff" opacity=".55" transform="rotate(24 100 100)" /></g>
        <circle cx="100" cy="100" r="80" fill="none" stroke={OL} strokeWidth="2" />
        <g className="mpa-seal-ring">
          <text className="mpa-seal-text"><textPath href="#mpa-seal-ring" startOffset="0">{ring}</textPath></text>
        </g>
        <circle cx="100" cy="100" r="52" fill={INK} stroke={OL} strokeWidth="3" />
        <circle cx="100" cy="100" r="47" fill="none" stroke="#ffdf4f" strokeWidth="1.5" strokeDasharray="2 5" />
        <image href="/images/brand/calgarywatch-city-spark-v2.webp" x="70" y="62" width="60" height="60" />
        <text x="100" y="138" textAnchor="middle" className="mpa-seal-mid">Partner</text>
      </svg>
    </span>
  );
}
