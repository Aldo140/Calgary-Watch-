import { useEffect, useState } from 'react';
import type { Feature } from '../../content/features';
import { featureNudge, nudgeWhen, scheduleNudge, type LiveNudge } from '../../lib/featureClock';
import '../../styles/feature-live.css';

/** The current time, ticking every `ms`. Null until mounted so prerendered HTML never carries a stale countdown. */
export function useNow(ms = 30_000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

/** The live nudge a card or page shows, or null before mount and when nothing is on. */
export function useFeatureNudge(f: Feature, scheduleOnly = false): { n: LiveNudge; when: string } | null {
  const now = useNow();
  if (now == null) return null;
  const n = scheduleOnly ? scheduleNudge(f, now) : featureNudge(f, now);
  return n ? { n, when: nudgeWhen(n, now) } : null;
}

/** A small pill: pulsing dot, label, what's on, and the countdown. */
export function NudgePill({ n, when, className = '' }: { n: LiveNudge; when: string; className?: string }) {
  return (
    <span className={`fl-pill is-${n.tone} ${className}`.trim()}>
      <span className="fl-dot" aria-hidden="true" />
      <b>{n.label}</b>
      <span className="fl-what">{n.line}</span>
      <span className="fl-when">{when}</span>
    </span>
  );
}
