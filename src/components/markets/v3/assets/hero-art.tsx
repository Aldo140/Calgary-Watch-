/**
 * /markets v3 hero art. A Calgary market at night: navy sky with a chinook
 * arch, the Rockies, the downtown skyline, a row of stalls under string
 * lights, people passing, snow when it's really snowing, and the
 * CalgaryWatch tow-banner plane. All SVG + CSS, transform/opacity motion only.
 *
 * Brief: docs/markets-v3/briefs/hero.md. The asset agent may replace any
 * implementation here; keep the exported names and props.
 * Styles live in src/styles/markets-v3/hero-art.css (classes prefixed mk3a-).
 */
import type { CSSProperties } from 'react';
import '../../../../styles/markets-v3/hero-art.css';

export type HeroVariant = 'phone' | 'desk';
export type StallHue = 'yellow' | 'blue' | 'red' | 'cyan';
export type StallGoods = 'produce' | 'bakery' | 'craft' | 'food' | 'holiday';
/** open: trading right now. soon: opens within a day. later: further off. closed: no date (empty state). */
export type StallState = 'open' | 'soon' | 'later' | 'closed';

/** Deterministic PRNG so the art never shifts between renders. */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/* ── Sky ─────────────────────────────────────────────────────────────── */

const STARS = (() => {
  const r = rng(41);
  return Array.from({ length: 90 }, () => ({ x: r() * 1440, y: r() * 520, s: r() < .12 ? 1.6 : r() < .5 ? 1.05 : .7, tw: r() < .28, d: r() * 6 }));
})();

/**
 * The night sky: navy gradient, stars (a few twinkle), the real moon phase
 * and the chinook arch, the clear band under a cloud deck Calgarians know.
 */
export function HeroNightSky({ variant, moonPhase = .3 }: { variant: HeroVariant; moonPhase?: number }) {
  const phone = variant === 'phone';
  // The shadow disc slides off the moon as it waxes (lit side right) and back on as it wanes.
  const shadowX = moonPhase < .5 ? -44 * (moonPhase / .5) : 44 * (1 - (moonPhase - .5) / .5);
  return (
    <svg className="mk3a-sky" viewBox={phone ? '620 0 420 900' : '0 0 1440 900'} preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="mk3a-sky-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#060e26" />
          <stop offset=".55" stopColor="#0b1838" />
          <stop offset="1" stopColor="#1a2d62" />
        </linearGradient>
        <linearGradient id="mk3a-arch" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a3f7a" stopOpacity="0" />
          <stop offset=".6" stopColor="#3a5aa8" stopOpacity=".28" />
          <stop offset="1" stopColor="#ffb86b" stopOpacity=".12" />
        </linearGradient>
        <radialGradient id="mk3a-moonglow">
          <stop offset="0" stopColor="#fff6d8" stopOpacity=".32" />
          <stop offset="1" stopColor="#fff6d8" stopOpacity="0" />
        </radialGradient>
        <mask id="mk3a-moonmask">
          <circle cx="0" cy="0" r="22" fill="#fff" />
          <circle cx={shadowX.toFixed(1)} cy="0" r="22" fill="#000" />
        </mask>
      </defs>
      <rect x="0" y="0" width="1440" height="900" fill="url(#mk3a-sky-g)" />
      <path className="mk3a-arch" d="M-40 250 C 300 170, 1140 170, 1480 250 L1480 300 C 1140 228, 300 228, -40 300 Z" fill="url(#mk3a-arch)" />
      <path d="M-40 250 C 300 170, 1140 170, 1480 250 L1480 200 C 1140 120, 300 120, -40 200 Z" fill="#050b1f" opacity=".35" />
      {STARS.map((s, i) => (
        <circle key={i} className={s.tw ? 'mk3a-star is-tw' : 'mk3a-star'} cx={s.x} cy={s.y} r={s.s} style={{ animationDelay: `${-s.d}s` }} />
      ))}
      <g transform={phone ? 'translate(985 150)' : 'translate(1270 170)'}>
        <circle r="90" fill="url(#mk3a-moonglow)" />
        <circle r="22" fill="#1b2a55" />
        <circle r="22" fill="#fbf3d5" mask="url(#mk3a-moonmask)" />
      </g>
    </svg>
  );
}

/* ── Mountains + skyline ─────────────────────────────────────────────── */

/** The Rockies to the west, snow on the peaks. Sits behind the skyline. */
export function HeroMountains({ variant }: { variant: HeroVariant }) {
  return (
    <svg className="mk3a-mtn" viewBox={variant === 'phone' ? '380 0 720 300' : '0 0 1440 300'} preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <path d="M0 300 L0 190 L90 120 L150 160 L240 70 L320 150 L400 110 L470 170 L560 90 L650 160 L720 120 L800 175 L880 100 L960 160 L1050 80 L1130 150 L1210 110 L1300 170 L1380 120 L1440 150 L1440 300 Z" fill="#1c2b5c" />
      <path d="M240 70 L268 96 L254 94 L240 104 L226 92 L212 98 Z M560 90 L586 114 L570 110 L558 120 L546 110 L534 116 Z M1050 80 L1078 106 L1062 102 L1050 112 L1038 102 L1024 108 Z M880 100 L902 120 L888 118 L878 126 L868 118 L858 122 Z" fill="#c9d6f2" opacity=".7" />
      <path d="M0 300 L0 230 L120 180 L220 220 L330 170 L450 215 L560 185 L700 230 L820 190 L940 225 L1060 180 L1180 220 L1300 195 L1440 225 L1440 300 Z" fill="#17244f" />
    </svg>
  );
}

type Tower = { x: number; w: number; h: number; c?: string };
const TOWERS: Tower[] = (() => {
  const r = rng(7);
  const list: Tower[] = [];
  for (let x = 170; x < 1300;) {
    const mid = 1 - Math.min(1, Math.abs(x - 800) / 600);
    const w = 26 + r() * 34;
    list.push({ x, w, h: 40 + mid * 140 + r() * 60, c: r() < .5 ? '#1f2d5e' : '#24336a' });
    x += w + 2 + r() * 8;
  }
  return list;
})();

const WINDOWS = (() => {
  const r = rng(19);
  const out: { x: number; y: number; tw: boolean; cool: boolean }[] = [];
  TOWERS.forEach(t => {
    for (let y = 300 - t.h + 10; y < 292; y += 11) for (let x = t.x + 5; x < t.x + t.w - 5; x += 8) {
      if (r() < .3) out.push({ x, y, tw: r() < .08, cool: r() < .15 });
    }
  });
  return out;
})();

/**
 * Downtown Calgary: the Calgary Tower, the Bow's crescent, Brookfield Place,
 * Telus Sky and the Suncor twins among generic towers, with lit windows.
 */
export function HeroSkyline({ variant }: { variant: HeroVariant }) {
  return (
    <svg className="mk3a-city" viewBox={variant === 'phone' ? '470 0 640 300' : '0 0 1440 300'} preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      {TOWERS.map((t, i) => <rect key={i} x={t.x} y={300 - t.h} width={t.w} height={t.h} fill={t.c} />)}
      <path d="M860 300 V52 L884 40 L912 52 V300 Z" fill="#26376f" />
      <path d="M770 300 V70 C 800 80, 820 80, 846 70 V300 C 826 290, 790 290, 770 300 Z" fill="#2a3b74" />
      <path d="M778 80 C 800 88, 818 88, 838 80" stroke="#3d54a0" strokeWidth="2" fill="none" />
      <path d="M930 300 V74 L960 66 L962 300 Z" fill="#22326a" />
      <path d="M990 300 V96 L1006 76 L1022 96 V300 Z M1026 300 V108 L1040 90 L1054 108 V300 Z" fill="#25356c" />
      {WINDOWS.map((w, i) => <rect key={i} className={w.tw ? 'mk3a-win is-tw' : 'mk3a-win'} x={w.x} y={w.y} width="3" height="4" fill={w.cool ? '#9fdcf0' : '#ffd36b'} style={w.tw ? { animationDelay: `${-(i % 9)}s` } : undefined} />)}
      <g>
        <path d="M672 300 L678 118 H690 L696 300 Z" fill="#2f4180" />
        <path d="M662 104 H706 L700 120 H668 Z" fill="#3b4f94" />
        <rect x="660" y="96" width="48" height="9" rx="2" fill="#e5483b" />
        <rect x="682" y="66" width="4" height="30" fill="#3b4f94" />
        <circle className="mk3a-beacon" cx="684" cy="64" r="3" fill="#ff5a4e" />
      </g>
      <rect x="0" y="296" width="1440" height="4" fill="#15214a" />
    </svg>
  );
}

/* ── Stall ───────────────────────────────────────────────────────────── */

const HUES: Record<StallHue, string> = { yellow: '#ffdf4f', blue: '#2f6bff', red: '#e5483b', cyan: '#22c3e6' };
const OL = '#0b1433';
const ol = { stroke: OL, strokeWidth: 1.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** Goods on the counter (y ~64 to 98) and a piece on the back wall, per kind of market. */
function Goods({ kind }: { kind: StallGoods }) {
  switch (kind) {
    case 'bakery':
      return (
        <g {...ol}>
          <path d="M14 62h28v6H14z" fill="#8a5a2e" />
          {[18, 28, 36].map((x, i) => <rect key={x} x={x - 3} y={i === 1 ? 44 : 48} width="7" height="18" rx="3.5" fill="#e0a95a" transform={`rotate(${(i - 1) * 10} ${x} 62)`} />)}
          <path d="M14 98q-2-20 20-20t20 20z" fill="#d98e3f" /><path d="M24 86l5 5M34 84l5 5" fill="none" stroke="#f6d29a" strokeWidth="2" />
          <path d="M60 98v-14h30v14z" fill="#c98a4b" />
          {[64, 74, 84].map(x => <rect key={x} x={x - 4} y="68" width="8" height="18" rx="4" fill="#e0a95a" transform={`rotate(${x === 74 ? 0 : x < 74 ? -12 : 12} ${x} 86)`} />)}
          <path d="M94 92h20l-3 6h-14z" fill="#e0a95a" /><path d="M95 92q9-9 18 0" fill="#e5483b" /><path d="M98 90l4-3M104 88l4 2" fill="none" stroke="#f6d29a" strokeWidth="1.4" />
        </g>
      );
    case 'craft':
      return (
        <g {...ol}>
          <rect x="70" y="50" width="26" height="20" fill="#fbf3dc" /><rect x="73" y="53" width="20" height="14" fill="#9fdcf0" strokeWidth="1" />
          <path d="M73 67l6-7 4 4 5-6 5 9z" fill="#2f6bff" strokeWidth="1" />
          <circle cx="30" cy="60" r="8" fill="#e58bd0" /><path d="M24 56q6 2 10 10M23 61q4 1 7 6" fill="none" strokeWidth="1" />
          <path d="M14 98v-4q-4-6 0-14h4v-4h6v4h4q4 8 0 14v4z" fill="#2f6bff" /><path d="M13 88h16" fill="none" stroke="#ffdf4f" strokeWidth="2.4" />
          <path d="M38 98l2-16h14l2 16z" fill="#ff9a6b" /><path d="M39 90h16" fill="none" strokeWidth="1" />
          <path d="M62 98v-22h4v-6h6v6h4v22z" fill="#8fd48a" />
          <rect x="82" y="84" width="14" height="14" rx="3" fill="#ffdf4f" /><rect x="81" y="80" width="16" height="5" fill={OL} />
          <path d="M100 98v-10q0-6 7-6t7 6v10z" fill="#e5483b" />
        </g>
      );
    case 'food':
      return (
        <g {...ol}>
          <path d="M70 52h34v16H70z" fill="#151a30" /><path d="M74 57h14M74 62h20" fill="none" stroke="#ffdf4f" strokeWidth="1.8" />
          <path d="M30 98V80h40v18z" fill="#3a3f55" /><path d="M26 80h48v-5H26z" fill="#5a6078" /><path d="M46 75v-4h8v4" fill="#5a6078" />
          <path d="M26 86h-5M74 86h5" fill="none" strokeWidth="2.4" />
          <path d="M82 90h26q-2 8-13 8t-13-8z" fill="#22c3e6" /><path d="M84 90q11-4 22 0" fill="#ffdf4f" strokeWidth="1" />
          <path d="M8 90h18q-1 8-9 8t-9-8z" fill="#ffdf4f" />
          <rect x="98" y="74" width="10" height="12" rx="2" fill="#fbf3dc" />
        </g>
      );
    case 'holiday':
      return (
        <g {...ol}>
          <circle cx="60" cy="58" r="8" fill="none" stroke="#2f9e5b" strokeWidth="4" /><circle cx="60" cy="58" r="8" fill="none" strokeWidth="1" />
          <path d="M57 65l3 4 3-4z" fill="#e5483b" strokeWidth="1" />
          {[[22, 1], [96, .85]].map(([x, k]) => (
            <g key={x} transform={`translate(${x} 98) scale(${k})`}>
              <path d="M0-34l9 12h-4l10 14h-5l10 8h-40l10-8h-5l10-14h-4z" fill="#2f9e5b" />
              <circle cx="-5" cy="-10" r="2" fill="#e5483b" strokeWidth=".8" /><circle cx="5" cy="-17" r="2" fill="#22c3e6" strokeWidth=".8" /><circle cx="3" cy="-5" r="2" fill="#ffdf4f" strokeWidth=".8" />
              <path d="M0-39l1.6 3.4 3.6.3-2.8 2.3.9 3.5-3.3-2-3.3 2 .9-3.5-2.8-2.3 3.6-.3z" fill="#ffdf4f" strokeWidth=".8" />
            </g>
          ))}
          <rect x="44" y="84" width="16" height="14" fill="#e5483b" /><path d="M52 84v14M44 90h16" fill="none" stroke="#ffdf4f" strokeWidth="2" />
          <rect x="62" y="88" width="14" height="10" fill="#22c3e6" /><path d="M69 88v10" fill="none" stroke="#fbf3dc" strokeWidth="2" />
        </g>
      );
    default:
      return (
        <g {...ol}>
          <path d="M72 50h30v10H72z" fill="#fbf3dc" /><path d="M76 55h22" fill="none" stroke="#2f9e5b" strokeWidth="2" />
          {[[12, ['#e5483b', '#e5483b', '#ff9a6b']], [42, ['#8fd48a', '#8fd48a', '#2f9e5b']], [72, ['#ffb347', '#ff9a6b', '#ffb347']]].map(([x, cs]) => (
            <g key={x as number}>
              {[5, 13, 21, 9, 17].map((dx, j) => <circle key={j} cx={(x as number) + dx} cy={j < 3 ? 84 : 78} r="4.6" fill={(cs as string[])[j % 3]} strokeWidth="1.1" />)}
              <path d={`M${x} 98v-12h26v12z`} fill="#b7773f" /><path d={`M${x} 92h26`} fill="none" strokeWidth="1" />
            </g>
          ))}
          <ellipse cx="106" cy="90" rx="8" ry="7" fill="#f08a3c" /><path d="M106 83q1-3 4-4" fill="none" stroke="#2f9e5b" strokeWidth="2" />
        </g>
      );
  }
}

/**
 * One market stall. The selected stall and any open one glow; a stall that
 * opens within a day is half-lit; later ones have the shutter half down; a
 * closed stall (no dates) is shuttered and dark.
 */
export function MarketStall({ hue, goods, state, selected = false, snowy = false, steam = false }: {
  hue: StallHue; goods: StallGoods; state: StallState; selected?: boolean; snowy?: boolean; steam?: boolean;
}) {
  const c = HUES[hue];
  const lit = state === 'open' || state === 'soon' || selected;
  const shutter = (state === 'later' && !selected) || state === 'closed';
  const full = state === 'closed';
  const id = `mk3a-aw-${hue}`;
  return (
    <svg className={`mk3a-stall is-${state}${selected ? ' is-sel' : ''}`} viewBox="0 0 120 140" aria-hidden="true" focusable="false">
      <ellipse className="mk3a-stall-pool" cx="60" cy="134" rx="76" ry="12" fill="#ffcf6b" />
      <ellipse cx="60" cy="137" rx="60" ry="3.5" fill="#050b1f" opacity=".55" />
      {/* back wall + warm light */}
      <rect x="10" y="40" width="100" height="60" fill="#121c3e" />
      <rect className="mk3a-stall-glow" x="10" y="40" width="100" height="60" fill="#ffc863" />
      <path className="mk3a-stall-glow" d="M10 40h100v14H10z" fill="#fff0b8" />
      <path d="M12 74h96" stroke={OL} strokeWidth="1.2" opacity=".35" />
      <Goods kind={goods} />
      {steam ? (
        <g className="mk3a-steam" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round">
          <path d="M48 72 C 44 64, 52 60, 48 52" />
          <path d="M58 70 C 54 62, 62 58, 58 48" />
          <path d="M68 72 C 64 64, 72 60, 68 52" />
        </g>
      ) : null}
      {shutter ? (
        <g {...ol} strokeWidth="1.2">
          <rect x="10" y="40" width="100" height={full ? 60 : 30} fill="#2a3a70" />
          {Array.from({ length: full ? 9 : 4 }, (_, i) => <path key={i} d={`M10 ${46 + i * 6.4}h100`} fill="none" stroke="#1a2650" strokeWidth="1.6" />)}
          <rect x="54" y={full ? 94 : 66} width="12" height="3" rx="1.5" fill="#8ea2d8" stroke="none" />
        </g>
      ) : null}
      {/* poles and a lantern on the left one */}
      <g {...ol}>
        <rect x="6" y="22" width="5" height="114" rx="1.5" fill="#1a2550" />
        <rect x="109" y="22" width="5" height="114" rx="1.5" fill="#1a2550" />
      </g>
      <g className="mk3a-lantern">
        <path d="M8.5 50h-6v6" fill="none" stroke={OL} strokeWidth="1.4" />
        <circle className="mk3a-stall-bulb" cx="2.5" cy="62" r="8" opacity=".25" />
        <rect x="-1" y="56" width="7" height="10" rx="2" fill="#ffdf4f" stroke={OL} strokeWidth="1.3" className="mk3a-lantern-body" />
      </g>
      {/* counter */}
      <g {...ol}>
        <rect x="3" y="96" width="114" height="40" rx="3" fill="#8a5a2e" />
        <rect x="3" y="96" width="114" height="7" rx="3" fill="#b27a44" />
        <path d="M10 108h100v20H10z" fill={c} opacity={lit ? 1 : .55} />
        <path d="M10 114h100" fill="none" stroke="#fbf3dc" strokeWidth="3" opacity={lit ? .9 : .4} />
        <path d="M10 114h100" fill="none" strokeWidth="1" />
      </g>
      {/* awning */}
      <g className="mk3a-awn">
        <clipPath id={id}><path d="M3 40 L18 12 H102 L117 40 Z" /></clipPath>
        <g clipPath={`url(#${id})`}>
          <rect x="0" y="10" width="120" height="32" fill="#fbf3dc" />
          {[0, 2, 4, 6, 8].map(i => <path key={i} d={`M${18 + 8.4 * i} 12h8.4L${3 + 11.4 * (i + 1)} 40h-11.4z`} fill={c} />)}
        </g>
        <path d="M3 40 L18 12 H102 L117 40 Z" fill="none" {...ol} strokeWidth="1.8" />
        {[10, 26, 42, 58, 74, 90, 106].map((x, i) => <path key={x} d={`M${x - 8} 40 a8 7 0 0 0 16 0 Z`} fill={i % 2 ? '#fbf3dc' : c} {...ol} strokeWidth="1.3" />)}
        {[10, 26, 42, 58, 74, 90, 106].map(x => <circle key={x} className="mk3a-stall-bulb" cx={x} cy="51" r="2.4" />)}
        {!lit ? <path d="M3 40 L18 12 H102 L117 40 Z M2 40 h116 v8 h-116 Z" fill="#050b1f" opacity=".4" /> : null}
        {snowy ? <path d="M16 15 C 22 7, 30 12, 38 8 C 46 4, 52 11, 60 7 C 68 4, 74 10, 82 7 C 90 5, 97 10, 104 14 L103 18 Q100 22 97 18 Q94 21 90 17 H30 Q26 22 22 17 Q19 21 17 18 Z" fill="#f4f8ff" stroke={OL} strokeWidth="1.2" strokeLinejoin="round" /> : null}
      </g>
    </svg>
  );
}

/* ── String lights ───────────────────────────────────────────────────── */

const BULB_COLOURS = ['#ffdf4f', '#22c3e6', '#ff6b5e', '#fff3c4'];

/**
 * A festoon of bulbs strung over the stalls in `swoops` arcs. When `lit`,
 * the bulbs glow and a soft chase runs along them.
 */
export function StringLights({ swoops = 3, lit = true, sag = 22 }: { swoops?: number; lit?: boolean; sag?: number }) {
  const perSwoop = 7;
  const bulbs: { l: number; t: number; c: string; i: number }[] = [];
  for (let s = 0; s < swoops; s++) for (let b = 0; b < perSwoop; b++) {
    const t = (b + .5) / perSwoop;
    bulbs.push({ l: ((s + t) / swoops) * 100, t: 4 * sag * t * (1 - t), c: BULB_COLOURS[(s * perSwoop + b) % 4], i: s * perSwoop + b });
  }
  const d = Array.from({ length: swoops }, (_, s) => `M${(s / swoops) * 1000} 0 Q${((s + .5) / swoops) * 1000} ${sag * 2} ${((s + 1) / swoops) * 1000} 0`).join(' ');
  return (
    <div className={`mk3a-lights${lit ? ' is-lit' : ''}`} aria-hidden="true" style={{ height: sag + 12 }}>
      <svg viewBox={`0 0 1000 ${sag}`} preserveAspectRatio="none" style={{ height: sag }}><path d={d} fill="none" stroke="#0a1230" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
      {bulbs.map(b => <i key={b.i} style={{ left: `${b.l}%`, top: b.t, ['--c' as string]: b.c, animationDelay: `${(b.i % 7) * .22}s` } as CSSProperties} />)}
    </div>
  );
}

/* ── People ──────────────────────────────────────────────────────────── */

type WalkerKind = 'toque' | 'bag' | 'kid' | 'dog';
const COATS = ['#4a6bd1', '#2f9e5b', '#e5483b', '#8e5bd1', '#22c3e6'];

/** A faceless walker with swinging legs: coat colour plus one prop (toque, tote, or a kid's pom hat); or a dog. */
function Walker({ k, coat }: { k: WalkerKind; coat: string }) {
  if (k === 'dog') return (
    <svg viewBox="0 0 30 44" className="mk3a-walker is-dog">
      <g stroke={OL} strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
        <g className="mk3a-leg"><path d="M7 36v7M21 36v7" fill="none" strokeWidth="2.4" stroke="#c98a4b" /></g>
        <g className="mk3a-leg is-b"><path d="M10 36v7M24 36v7" fill="none" strokeWidth="2.4" stroke="#8a5a34" /></g>
        <path d="M4 30q0-6 8-6h10l3-5h3l1 4-2 2v5q0 6-6 6H10q-6 0-6-6z" fill="#c98a4b" />
        <path d="M4 28q-4-2-3-7" fill="none" stroke="#c98a4b" strokeWidth="2.4" />
        <path d="M24 19l1-3 2 3" fill="#8a5a34" />
        <path d="M18 24h6" fill="none" stroke="#e5483b" strokeWidth="2" />
      </g>
    </svg>
  );
  const kid = k === 'kid';
  const s = kid ? .72 : 1;
  return (
    <svg viewBox="0 0 30 44" className={`mk3a-walker is-${k}`}>
      <g transform={`translate(${15 - 15 * s} ${44 - 44 * s}) scale(${s})`} stroke={OL} strokeWidth={1.4 / s} strokeLinejoin="round" strokeLinecap="round">
        <g className="mk3a-leg"><path d="M13 30l-1 13" fill="none" strokeWidth={3 / s} /></g>
        <g className="mk3a-leg is-b"><path d="M17 30l1 13" fill="none" strokeWidth={3 / s} /></g>
        <path d="M8 16q0-4 7-4t7 4l1 16H7z" fill={coat} />
        <circle cx="15" cy="7.5" r="4.6" fill="#f2c9a0" />
        {k === 'toque' || kid ? <g><path d="M10.4 6.5a4.6 4.6 0 0 1 9.2 0z" fill={kid ? '#ffdf4f' : '#e5483b'} /><circle cx="15" cy="1.6" r="1.8" fill={kid ? '#e5483b' : '#ffdf4f'} /></g> : <path d="M10.4 6.5a4.6 4.6 0 0 1 9.2 0z" fill="#3a2a1f" />}
        <path d="M8 19h14" fill="none" stroke="#fbf3dc" strokeWidth={1.6 / s} opacity=".7" />
        {k === 'bag' ? <g><path d="M21 17q3 0 3 4" fill="none" /><rect x="20" y="21" width="8" height="9" rx="1.5" fill="#ffdf4f" /></g> : null}
      </g>
    </svg>
  );
}

/**
 * People crossing the plaza: a toque, a shopper with a tote, a kid, a dog.
 * `busy` (a market is open) brings more of them out. Decorative only.
 */
export function PlazaCrowd({ busy }: { busy: boolean }) {
  const people: { k: WalkerKind; dur: number; delay: number; dir: 1 | -1 }[] = busy
    ? [{ k: 'toque', dur: 38, delay: -4, dir: 1 }, { k: 'bag', dur: 44, delay: -20, dir: -1 }, { k: 'kid', dur: 36, delay: -11, dir: 1 }, { k: 'dog', dur: 36, delay: -12.5, dir: 1 }, { k: 'bag', dur: 50, delay: -33, dir: 1 }]
    : [{ k: 'toque', dur: 52, delay: -18, dir: -1 }, { k: 'dog', dur: 52, delay: -19.6, dir: -1 }];
  return (
    <div className="mk3a-crowd" aria-hidden="true">
      {people.map((p, i) => (
        <span key={i} className={`${p.dir < 0 ? 'is-rev ' : ''}is-${p.k}`} style={{ animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s` }}>
          <Walker k={p.k} coat={COATS[i % COATS.length]} />
        </span>
      ))}
    </div>
  );
}

/* ── Snow ────────────────────────────────────────────────────────────── */

const FLAKES = (() => {
  const r = rng(77);
  return Array.from({ length: 60 }, () => ({ l: r() * 100, s: 2 + r() * 3.5, d: 7 + r() * 9, delay: -r() * 16, drift: (r() - .5) * 60 }));
})();

/** Falling snow, only when Calgary's current weather says snow. */
export function Snowfall({ intensity = 1 }: { intensity?: number }) {
  const n = Math.round(FLAKES.length * Math.min(1, Math.max(.2, intensity)));
  return (
    <div className="mk3a-snow" aria-hidden="true">
      {FLAKES.slice(0, n).map((f, i) => <i key={i} style={{ left: `${f.l}%`, width: f.s, height: f.s, animationDuration: `${f.d}s`, animationDelay: `${f.delay}s`, ['--drift' as string]: `${f.drift}px` } as CSSProperties} />)}
    </div>
  );
}

/* ── Tow banner ──────────────────────────────────────────────────────── */

/** The home page's little plane, towing a market banner (with the CalgaryWatch city-spark mark) across the sky. */
export function MarketTowBanner({ text }: { text: string }) {
  return (
    <div className="mk3a-tow" aria-hidden="true">
      <div className="mk3a-tow-fly">
        <div className="mk3a-tow-bob">
          <svg className="mk3a-tow-plane" viewBox="0 0 112 52" width="112" height="52">
            <ellipse className="mk3a-tow-prop" cx="9" cy="27" rx="2.5" ry="13" />
            <path d="M10,27C10,22 15,19 24,19H70L94,12C97,11 99,13 98,16L92,30C91,33 88,35 84,35H24C15,35 10,32 10,27Z" fill="#fffaf0" stroke="#151515" strokeWidth="2" strokeLinejoin="round" />
            <path d="M84,19L93,4C94,2 97,2 98,4L96,19Z" fill="#e2403a" stroke="#151515" strokeWidth="2" strokeLinejoin="round" />
            <path d="M24,28H86" stroke="#e2403a" strokeWidth="3" />
            <path d="M22,22C24,20 28,19 33,19H40V26H22Z" fill="#9fdcf0" stroke="#151515" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M40,29L62,29L50,48H40Z" fill="#1554d1" stroke="#151515" strokeWidth="2" strokeLinejoin="round" />
            <circle className="mk3a-strobe" cx="47" cy="45" r="2" fill="#ff5a4e" />
          </svg>
          <svg className="mk3a-tow-rope" viewBox="0 0 64 52" width="64" height="52">
            <path d="M0,28C18,30 34,28 46,26M46,26L64,8M46,26L64,46" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <div className="mk3a-banner">
            <img src="/images/brand/calgarywatch-city-spark-v2.webp" width="28" height="28" alt="" />
            <span>{text}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Tether ──────────────────────────────────────────────────────────── */

/**
 * The lit cord between the selected stall and the live card. A spark runs
 * along it while the market is open.
 */
export function LightTether({ live }: { live: boolean }) {
  return (
    <span className={`mk3a-tether${live ? ' is-live' : ''}`} aria-hidden="true">
      <i />
    </span>
  );
}
