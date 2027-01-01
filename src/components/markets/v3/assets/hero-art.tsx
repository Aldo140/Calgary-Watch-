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

function Goods({ kind }: { kind: StallGoods }) {
  switch (kind) {
    case 'bakery':
      return <g>{[20, 42, 64, 86].map(x => <ellipse key={x} cx={x + 6} cy="91" rx="10" ry="5.5" fill="#d99a4e" stroke="#7a4a1c" strokeWidth="1.2" />)}</g>;
    case 'craft':
      return <g>{[18, 38, 58, 78, 96].map((x, i) => <rect key={x} x={x} y={i % 2 ? 80 : 84} width="11" height={i % 2 ? 16 : 12} rx="3" fill={['#9fdcf0', '#ffdf4f', '#e58bd0', '#8fd48a', '#ff9a6b'][i]} stroke="#151515" strokeWidth="1" />)}</g>;
    case 'food':
      return <g><rect x="40" y="78" width="40" height="18" rx="4" fill="#3a3f55" stroke="#151515" strokeWidth="1.2" /><rect x="36" y="76" width="48" height="4" rx="2" fill="#5a6078" /><circle cx="22" cy="90" r="6" fill="#ffb347" /><circle cx="98" cy="90" r="6" fill="#ffb347" /></g>;
    case 'holiday':
      return <g>{[24, 60, 96].map(x => <g key={x}><path d={`M${x} 72 L${x + 10} 95 H${x - 10} Z`} fill="#2f9e5b" stroke="#151515" strokeWidth="1" /><circle cx={x} cy="71" r="2.4" fill="#ffdf4f" /><circle cx={x - 3} cy="86" r="1.6" fill="#e5483b" /><circle cx={x + 4} cy="81" r="1.6" fill="#22c3e6" /></g>)}</g>;
    default:
      return <g>{[16, 40, 64, 88].map((x, i) => <g key={x}><rect x={x} y="86" width="18" height="10" fill="#b7773f" stroke="#5e3614" strokeWidth="1" />{[0, 6, 12].map(d => <circle key={d} cx={x + 3 + d} cy="84" r="3.6" fill={['#e5483b', '#8fd48a', '#ffb347', '#a66bd6'][i]} />)}</g>)}</g>;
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
  return (
    <svg className={`mk3a-stall is-${state}${selected ? ' is-sel' : ''}`} viewBox="0 0 120 140" aria-hidden="true" focusable="false">
      <ellipse className="mk3a-stall-pool" cx="60" cy="136" rx="74" ry="11" fill="#ffcf6b" />
      <ellipse cx="60" cy="137" rx="58" ry="3.5" fill="#050b1f" opacity=".55" />
      <rect x="8" y="24" width="4" height="112" fill="#0d1430" />
      <rect x="108" y="24" width="4" height="112" fill="#0d1430" />
      <rect x="12" y="44" width="96" height="54" fill="#0f1836" />
      <rect className="mk3a-stall-glow" x="12" y="44" width="96" height="54" fill="#ffc863" />
      {[24, 42, 60, 78, 96].map((x, i) => <circle key={x} className="mk3a-stall-bulb" cx={x} cy="52" r="2.6" style={{ animationDelay: `${-i * .4}s` }} />)}
      <Goods kind={goods} />
      {steam ? (
        <g className="mk3a-steam" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round">
          <path d="M52 74 C 48 66, 56 62, 52 54" />
          <path d="M62 74 C 58 64, 66 60, 62 50" />
          <path d="M72 74 C 68 66, 76 62, 72 54" />
        </g>
      ) : null}
      {(state === 'later' && !selected) || state === 'closed' ? (
        <g>
          <rect x="12" y="44" width="96" height={state === 'closed' ? 54 : 26} fill="#253364" />
          {Array.from({ length: state === 'closed' ? 9 : 4 }, (_, i) => <rect key={i} x="12" y={48 + i * 6} width="96" height="1.2" fill="#15214a" />)}
        </g>
      ) : null}
      <rect x="4" y="96" width="112" height="40" rx="3" fill="#8a5a2e" />
      <rect x="4" y="96" width="112" height="7" rx="3" fill="#a8703d" />
      <rect x="10" y="108" width="100" height="22" rx="2" fill={c} opacity={lit ? 1 : .5} />
      <path d="M10 119 H110" stroke="#151515" strokeOpacity=".18" strokeWidth="2" />
      <clipPath id={`mk3a-aw-${hue}`}><path d="M4 42 L18 14 H102 L116 42 Z" /></clipPath>
      <g clipPath={`url(#mk3a-aw-${hue})`}>
        <rect x="0" y="10" width="120" height="36" fill="#fbf3dc" />
        {[0, 24, 48, 72, 96].map(x => <rect key={x} x={x + 2} y="10" width="12" height="36" fill={c} />)}
      </g>
      <path d="M4 42 L18 14 H102 L116 42 Z" fill="none" stroke="#0b1433" strokeWidth="1.6" strokeLinejoin="round" />
      {[10, 26, 42, 58, 74, 90, 106].map((x, i) => <path key={x} d={`M${x - 7} 42 a7 7 0 0 0 14 0 Z`} fill={i % 2 ? '#fbf3dc' : c} stroke="#0b1433" strokeWidth="1.2" />)}
      {!lit ? <path d="M4 42 L18 14 H102 L116 42 Z M3 42 h114 v8 h-114 Z" fill="#050b1f" opacity=".42" /> : null}
      {snowy ? <path d="M17 16 C 24 9, 30 14, 38 10 C 46 6, 52 13, 60 9 C 68 6, 74 12, 82 9 C 90 7, 96 12, 103 15 L102 18 H18 Z" fill="#f4f8ff" /> : null}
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

const WALKER = {
  toque: 'M8 4 a5 5 0 0 1 10 0 v2 h-10 Z M9 7 a4 4 0 1 0 8 0 Z M7 12 h12 l2 18 h-4 l-1 14 h-3 l-1-12 -1 12 h-3 l-1-14 h-4 Z',
  bag: 'M13 2 a4.5 4.5 0 1 1 0 9 a4.5 4.5 0 1 1 0-9 Z M7 12 h12 l2 17 h-4 l-1 15 h-3 l-1-12 -1 12 h-3 l-1-15 h-4 Z M20 18 h6 v8 h-6 Z',
  kid: 'M10 14 a4 4 0 1 1 0 8 a4 4 0 1 1 0-8 Z M5 23 h10 l1 11 h-3 l-1 10 h-2 l-1-8 -1 8 h-2 l-1-10 h-3 Z',
  dog: 'M2 34 h16 l4-6 h4 l2 3 -3 2 v6 h-2 l-1-4 h-14 l-1 4 h-2 l-1-5 Z',
};

/**
 * Silhouettes crossing the plaza: a toque, a shopper with a tote, a kid, a
 * dog. `busy` (a market is open) brings more of them out. Decorative only.
 */
export function PlazaCrowd({ busy }: { busy: boolean }) {
  const people: { k: keyof typeof WALKER; dur: number; delay: number; dir: 1 | -1 }[] = busy
    ? [{ k: 'toque', dur: 38, delay: -4, dir: 1 }, { k: 'bag', dur: 44, delay: -20, dir: -1 }, { k: 'kid', dur: 36, delay: -11, dir: 1 }, { k: 'dog', dur: 36, delay: -12.5, dir: 1 }, { k: 'bag', dur: 50, delay: -33, dir: 1 }]
    : [{ k: 'toque', dur: 52, delay: -18, dir: -1 }, { k: 'dog', dur: 52, delay: -19.6, dir: -1 }];
  return (
    <div className="mk3a-crowd" aria-hidden="true">
      {people.map((p, i) => (
        <span key={i} className={p.dir < 0 ? 'is-rev' : undefined} style={{ animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s` }}>
          <svg viewBox="0 0 30 44" className="mk3a-walker"><path d={WALKER[p.k]} /></svg>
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
