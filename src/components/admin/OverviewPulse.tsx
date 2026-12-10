/**
 * The "how's it going" pieces of the admin home, built to be read in two
 * seconds on a phone: three week rings, a sentence that says what changed, a
 * number that counts up, and a 14-day chart you can scrub with a thumb.
 *
 * Every ring compares this week with last week from the same 14-day series the
 * overview already loads, so nothing here is a target we made up.
 */
import React from 'react';
import { calgaryDateTimeFormat } from '@/src/lib/calgaryTz';

const nf = new Intl.NumberFormat('en-CA');
const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);

export function weekPair(series?: readonly number[]) {
  if (!series || series.length < 14) return null;
  return { now: sum(series.slice(-7)), before: sum(series.slice(-14, -7)) };
}

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Counts from 0 to `value` once, quickly. Shows the final value with reduced motion. */
export function useCountUp(value?: number | null, ms = 900) {
  const [shown, setShown] = React.useState<number | null | undefined>(reducedMotion() ? value : value == null ? value : 0);
  React.useEffect(() => {
    if (value == null || reducedMotion()) return setShown(value);
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

export function CountUp({ value }: { value?: number | null }) {
  const shown = useCountUp(value);
  return <>{shown == null ? '—' : nf.format(shown)}</>;
}

export type Ring = { id: string; label: string; value: number; color: string; caption: string; onClick?: () => void };

/** Concentric rings, outermost first. `value` is 0..1+ (past 1 draws a full ring with a glow). */
export function WeekRings({ rings }: { rings: Ring[] }) {
  const size = 132, stroke = 13, gap = 3;
  return (
    <div className="pr">
      <svg className="pr-svg" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={rings.map((r) => `${r.label}: ${r.caption}`).join('. ')}>
        {rings.map((r, i) => {
          const rad = size / 2 - stroke / 2 - i * (stroke + gap);
          const c = 2 * Math.PI * rad;
          const v = Math.max(0.015, Math.min(1, r.value));
          return (
            <g key={r.id} style={{ ['--ring' as string]: r.color }} className={r.value >= 1 ? 'is-full' : undefined}>
              <circle cx={size / 2} cy={size / 2} r={rad} className="pr-track" strokeWidth={stroke} />
              <circle
                cx={size / 2}
                cy={size / 2}
                r={rad}
                className="pr-arc"
                strokeWidth={stroke}
                strokeDasharray={c}
                style={{ ['--len' as string]: c, ['--off' as string]: c * (1 - v), animationDelay: `${i * 120}ms` }}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            </g>
          );
        })}
      </svg>
      <ul className="pr-legend">
        {rings.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={r.onClick} style={{ ['--ring' as string]: r.color }}>
              <i aria-hidden />
              <span>{r.label}</span>
              <strong>{r.caption}</strong>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One plain sentence about the week, from real counts only. */
export function weekHeadline(views: ReturnType<typeof weekPair>, joins: ReturnType<typeof weekPair>, newMembers?: number) {
  const parts: string[] = [];
  if (views && views.before) {
    const d = Math.round(((views.now - views.before) / views.before) * 100);
    parts.push(d >= 3 ? `Views are up ${d}% on last week` : d <= -3 ? `Views are down ${Math.abs(d)}% on last week` : 'Views are holding steady');
  }
  const n = newMembers ?? joins?.now;
  if (n !== undefined) parts.push(n === 0 ? 'no one new joined yet' : `${nf.format(n)} ${n === 1 ? 'person' : 'people'} joined`);
  if (!parts.length) return 'Here’s how CalgaryWatch is doing.';
  const s = parts.join(' and ');
  return s.charAt(0).toUpperCase() + s.slice(1) + '.';
}

/** 14-day area chart you can drag a finger across. */
export function ScrubChart({ data, now, label, onOpen }: { data?: number[]; now: number; label: string; onOpen?: () => void }) {
  const [active, setActive] = React.useState<number | null>(null);
  const ref = React.useRef<SVGSVGElement>(null);
  if (!data?.length) return <div className="sc sc-empty" aria-hidden />;
  const max = Math.max(...data, 1);
  const W = 100, H = 44;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * W, H - 3 - (v / max) * (H - 8)] as const);
  const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const day = (i: number) =>
    calgaryDateTimeFormat('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/Edmonton' }).format(now - (data.length - 1 - i) * 86_400_000);
  const pick = (clientX: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const i = Math.round(((clientX - box.left) / box.width) * (data.length - 1));
    setActive(Math.max(0, Math.min(data.length - 1, i)));
  };
  const at = active ?? data.length - 1;
  const [ax, ay] = pts[at];
  return (
    <div className="sc">
      <div className="sc-read" aria-live="polite">
        <strong>{nf.format(data[at])}</strong>
        <span>{active === null ? `${label} today` : `${label} · ${day(at)}`}</span>
      </div>
      <div className="sc-plot">
      <svg
        ref={ref}
        className="sc-svg"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); pick(e.clientX); }}
        onPointerMove={(e) => { if (e.buttons || e.pointerType === 'mouse') pick(e.clientX); }}
        onPointerLeave={() => setActive(null)}
        onPointerUp={(e) => { if (e.pointerType !== 'mouse') setActive(null); }}
        role="img"
        aria-label={`${label}, last 14 days: ${data.join(', ')}`}
      >
        <defs>
          <linearGradient id="sc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#3b8ef0" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#3b8ef0" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="50" x2="50" y1="0" y2={H} className="sc-mid" />
        <path d={`${path} L${W},${H} L0,${H} Z`} fill="url(#sc-fill)" />
        <path d={path} className="sc-line" vectorEffect="non-scaling-stroke" />
        <line x1={ax} x2={ax} y1="0" y2={H} className="sc-cursor" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="sc-dot" style={{ left: `${ax}%`, top: `${(ay / H) * 100}%` }} aria-hidden />
      </div>
      <div className="sc-axis" aria-hidden>
        <span>Last week</span>
        <span>This week</span>
      </div>
      {onOpen ? <button type="button" className="sc-open" onClick={onOpen}>Traffic details</button> : null}
    </div>
  );
}
