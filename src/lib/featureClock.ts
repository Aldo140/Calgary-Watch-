import type { Feature, FeaturePerk } from '../content/features';

/**
 * Live, time-based nudges for paid Features, built only from what the
 * business already publishes: today's deal and when it ends, the next class
 * and when it starts, a reader perk and how many days it has left. Nothing
 * here invents scarcity: every time comes from the feature's own data.
 *
 * Calgary is UTC-6 all year (no clock change since 2026-03-08), so times are
 * worked out with a fixed offset rather than the browser's time zone tables.
 */
const OFFSET_MIN = -6 * 60;
const DAY = 86_400_000;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Calgary wall clock for an instant: weekday (0 = Sunday), minutes past midnight, and that midnight as an instant. */
export function calgaryClock(now: Date) {
  const local = new Date(now.getTime() + OFFSET_MIN * 60_000);
  const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  const midnight = now.getTime() - (minutes * 60_000 + local.getUTCSeconds() * 1000 + local.getUTCMilliseconds());
  return { dow: local.getUTCDay(), minutes, midnight };
}

/** "13:00" or "7:30 am" to minutes past midnight. */
export function parseClock(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(s.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h * 60 + min;
}

export interface LiveNudge {
  /** 'live' while a deal runs, 'soon' before it opens or a class starts, 'perk' for a reader perk. */
  tone: 'live' | 'soon' | 'perk';
  /** Short label: "On now", "Next class", "Reader perk". */
  label: string;
  /** What it is: "Wednesday: Wings 50% off". */
  line: string;
  /** The instant it ends (live, perk) or starts (soon). */
  at: number;
  verb: 'ends' | 'starts' | 'left';
}

/** "38 min", "4h 12m", or "Mon 7:30 am" when more than a day away. */
export function untilLabel(at: number, now: number): string {
  const ms = Math.max(0, at - now);
  const mins = Math.ceil(ms / 60_000);
  if (mins < 60) return `${mins} min`;
  if (ms < DAY) { const h = Math.floor(mins / 60), m = mins % 60; return m ? `${h}h ${m}m` : `${h}h`; }
  const c = calgaryClock(new Date(at));
  const h = Math.floor(c.minutes / 60), m = c.minutes % 60;
  const t = `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
  return `${DAYS[c.dow].slice(0, 3)} ${t}`;
}

/** The whole phrase after the line: "ends in 4h 12m", "starts in 38 min", "starts Mon 7:30 am", "12 days left". */
export function nudgeWhen(n: LiveNudge, now: number): string {
  if (n.verb === 'left') {
    const days = Math.ceil((n.at - now) / DAY);
    if (days <= 1) return `ends in ${untilLabel(n.at, now)}`;
    return `${days} days left`;
  }
  const u = untilLabel(n.at, now);
  return n.at - now < DAY ? `${n.verb} in ${u}` : `${n.verb} ${u}`;
}

/** A reader perk that is live now (or any drafted perk when previewing). */
export function activePerk(f: Feature, now: number, preview = false): FeaturePerk | undefined {
  const p = f.perk;
  if (!p || (!p.live && !preview)) return undefined;
  if (now < Date.parse(p.from) && !preview) return undefined;
  if (now >= Date.parse(p.until)) return undefined;
  return p;
}

/** Today's deal or the next class, from the feature's own schedule. */
export function scheduleNudge(f: Feature, now: number): LiveNudge | undefined {
  const pub = f.pub;
  const clock = pub?.clock;
  if (!pub || !clock) return undefined;
  const c = calgaryClock(new Date(now));

  if (clock.kind === 'deals') {
    const opens = parseClock(clock.opens), closes = parseClock(clock.closes);
    if (opens == null || closes == null) return undefined;
    const overnight = closes <= opens;
    const dealFor = (dow: number) => pub.deals.find(d => d.day === DAYS[(dow + 7) % 7]);
    // After midnight but before closing, yesterday's deal is still on.
    if (overnight && c.minutes < closes) {
      const d = dealFor(c.dow - 1);
      return d ? { tone: 'live', label: 'On now', line: d.deal, at: c.midnight + closes * 60_000, verb: 'ends' } : undefined;
    }
    const d = dealFor(c.dow);
    if (!d) return undefined;
    if (c.minutes >= opens && (overnight || c.minutes < closes)) {
      const end = c.midnight + (overnight ? DAY : 0) + closes * 60_000;
      return { tone: 'live', label: 'On now', line: d.deal, at: end, verb: 'ends' };
    }
    if (c.minutes < opens) return { tone: 'soon', label: 'Today', line: d.deal, at: c.midnight + opens * 60_000, verb: 'starts' };
    return undefined;
  }

  // Classes: the next start time on a class day, up to a week ahead.
  const starts = pub.deals.map(d => ({ d, m: parseClock(d.day) })).filter((x): x is { d: typeof x.d; m: number } => x.m != null).sort((a, b) => a.m - b.m);
  for (let i = 0; i < 8; i++) {
    const dow = (c.dow + i) % 7;
    if (!clock.days.includes(dow)) continue;
    const date = new Date(c.midnight + i * DAY + OFFSET_MIN * 60_000 + 12 * 3_600_000).toISOString().slice(0, 10);
    if (clock.closed?.includes(date)) continue;
    const next = starts.find(s => i > 0 || s.m > c.minutes + 5);
    if (next) return { tone: 'soon', label: 'Next class', line: `${next.d.day} · ${next.d.deal}`, at: c.midnight + i * DAY + next.m * 60_000, verb: 'starts' };
  }
  return undefined;
}

/** The one nudge a card shows: a live perk first, then the schedule. */
export function featureNudge(f: Feature, now: number): LiveNudge | undefined {
  const p = activePerk(f, now);
  if (p) return { tone: 'perk', label: 'Reader perk', line: p.title, at: Date.parse(p.until), verb: 'left' };
  return scheduleNudge(f, now);
}
