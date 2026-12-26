import type { ReactNode } from 'react';
import {
  LEVEL_CLASS,
  LEVEL_LABEL,
  agoLabel,
  corridorHeadline,
  HIGHWAYS_STALE_MS,
  type Corridor,
  type CorridorSnapshot,
  type HighwaysSnapshot,
  type Level,
} from '../../lib/highways';
import type { HighwaysState } from '../../hooks/useHighways';

/** An Alberta highway shield: white crest on green, the number in the middle. */
export function Shield({ n, size = 34 }: { n: string; size?: number }) {
  const wide = n.length > 2;
  return (
    <svg className="hw-shield" width={wide ? size * 1.2 : size} height={size} viewBox={wide ? '0 0 48 40' : '0 0 40 40'} role="img" aria-label={`Highway ${n}`}>
      <path d={wide ? 'M4,3H44C44,22 36,32 24,38C12,32 4,22 4,3Z' : 'M3,3H37C37,22 30,32 20,38C10,32 3,22 3,3Z'} className="hw-shield-face" />
      <text x={wide ? 24 : 20} y="22" textAnchor="middle" dominantBaseline="middle">{n}</text>
    </svg>
  );
}

export function LevelPill({ level, children }: { level: Level; children?: ReactNode }) {
  return <span className={`hw-pill hw-${LEVEL_CLASS[level]}`}><i aria-hidden="true" />{children ?? LEVEL_LABEL[level]}</span>;
}

/**
 * The route as a strip from Calgary to the far end: each 511 report paints
 * its stretch, towns sit underneath, closures get a marker. `reverse` draws
 * the far end first ("Edmonton to Calgary").
 */
export function RouteStrip({ corridor, snap, reverse = false, compact = false }: { corridor: Corridor; snap?: CorridorSnapshot; reverse?: boolean; compact?: boolean }) {
  const x = (at: number) => `${(reverse ? 1 - at : at) * 100}%`;
  const segs = snap?.segments ?? [];
  // Each report covers from halfway to its previous neighbour to halfway to its next.
  const spans = segs.map((s, i) => {
    const prev = i ? (segs[i - 1].at + s.at) / 2 : Math.max(0, s.at - 0.04);
    const next = i < segs.length - 1 ? (segs[i + 1].at + s.at) / 2 : Math.min(1, s.at + 0.04);
    const [a, b] = reverse ? [1 - next, 1 - prev] : [prev, next];
    return { s, left: `${a * 100}%`, width: `${Math.max(1.5, (b - a) * 100)}%` };
  });
  const stops = compact ? corridor.stops.filter((_, i, all) => i === 0 || i === all.length - 1) : corridor.stops;
  return (
    <div className={`hw-strip${compact ? ' hw-strip-compact' : ''}`} role="img" aria-label={`${reverse ? `${corridor.to} to Calgary` : corridor.title}: ${segs.length ? `${segs.length} road reports` : 'no road reports'}`}>
      <div className="hw-track">
        {spans.map(({ s, left, width }) => <span key={s.id} className={`hw-span hw-${LEVEL_CLASS[s.level]}`} style={{ left, width }} title={`${s.where}: ${s.condition}`} />)}
        {(snap?.events ?? []).filter(e => e.fullClosure || e.kind === 'collision').map(e => (
          <span key={e.id} className={`hw-mark hw-mark-${e.fullClosure ? 'closed' : 'crash'}`} style={{ left: x(e.at) }} title={e.text} />
        ))}
      </div>
      <ol className="hw-stops">
        {stops.map(s => {
          const pos = reverse ? 1 - s.at : s.at;
          const cls = [s.at === 0 || s.at === 1 ? 'hw-end' : '', pos <= 0.02 ? 'hw-at-left' : pos >= 0.98 ? 'hw-at-right' : ''].filter(Boolean).join(' ');
          return <li key={s.name} style={{ left: x(s.at) }} className={cls || undefined}><span>{s.name}</span></li>;
        })}
      </ol>
    </div>
  );
}

export function snapshotAge(state: HighwaysState, now = Date.now()): { text: string; stale: boolean } | null {
  if (state.status !== 'ready') return null;
  const age = now - state.snapshot.updatedAt;
  return { text: `511 Alberta, updated ${agoLabel(state.snapshot.updatedAt, now)}`, stale: age > HIGHWAYS_STALE_MS };
}

export function corridorSnap(state: HighwaysState, c: Corridor): CorridorSnapshot | undefined {
  return state.status === 'ready' ? (state.snapshot as HighwaysSnapshot).corridors[c.id] : undefined;
}

/** What the card says before any data, or when 511 can't be read. */
export function statusLine(state: HighwaysState, c: Corridor): { level: Level; text: string } {
  if (state.status === 'loading') return { level: -1, text: 'Checking 511 Alberta…' };
  const snap = corridorSnap(state, c);
  if (!snap) return { level: -1, text: 'Live conditions aren’t loading. Check 511 Alberta.' };
  return { level: snap.level, text: corridorHeadline(c, snap) };
}
