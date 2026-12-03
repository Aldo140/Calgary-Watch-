import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { collection, getCountFromServer, query, where } from 'firebase/firestore';
import { db } from '@/src/firebase';
import { ADS_WEBINAR_SIGNUPS } from '@/src/lib/adsWebinar';
import {
  arrivalSince, badgeFor, emptySeen, entryAt, markSeen, parseSeen, reconcileSeen, unreadTotal,
  type Badge, type InboxEntry, type SeenState,
} from '@/src/lib/adminInbox';

const KEY = 'cw-admin-inbox-v1';

function readStore(): SeenState {
  try { return parseSeen(window.localStorage.getItem(KEY)); } catch { return emptySeen(); }
}
function writeStore(seen: SeenState) {
  try { window.localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* private mode: in-memory only */ }
}

export function useSeenState() {
  const [seen, setSeen] = useState<SeenState>(() => (typeof window === 'undefined' ? emptySeen() : readStore()));
  const update = useCallback((fn: (s: SeenState) => SeenState) => {
    setSeen((prev) => {
      const next = fn(prev);
      if (next !== prev) writeStore(next);
      return next;
    });
  }, []);
  return [seen, update] as const;
}

/**
 * New webinar sign-ups and new members since you last opened their tabs.
 * Two server-side counts (one read each) on open, every 10 minutes, and after
 * you open the tab.
 */
export function useAdminArrivals(enabled: boolean, seen: SeenState) {
  const [now] = useState(() => Date.now());
  const webinarSince = arrivalSince(seen, 'webinar-signups', now);
  const membersSince = arrivalSince(seen, 'new-members', now);
  const [state, setState] = useState<{ newWebinarSignups?: number; newMembers?: number }>({});
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const t = window.setInterval(() => { if (!document.hidden) setTick((n) => n + 1); }, 10 * 60 * 1000);
    return () => clearInterval(t);
  }, [enabled]);
  useEffect(() => {
    if (!enabled || !db) return;
    let live = true;
    const count = (name: string, since: number) =>
      getCountFromServer(query(collection(db!, name), where('createdAt', '>', since))).then((s) => s.data().count).catch(() => undefined);
    void Promise.all([count(ADS_WEBINAR_SIGNUPS, webinarSince), count('users', membersSince)]).then(([w, m]) => {
      if (live) setState({ newWebinarSignups: w, newMembers: m });
    });
    return () => { live = false; };
  }, [enabled, webinarSince, membersSince, tick]);
  return state;
}

type Ctx = {
  entries: InboxEntry[];
  seen: SeenState;
  unread: number;
  badge: (section: string, view?: string) => Badge | undefined;
  /** For arrival tabs: the time before which rows were already seen this visit. */
  openedSince: (id: string) => number | undefined;
};
const AdminInboxContext = createContext<Ctx>({
  entries: [], seen: emptySeen(), unread: 0, badge: () => undefined, openedSince: () => undefined,
});
export const AdminInboxProvider = AdminInboxContext.Provider;
export const useAdminInbox = () => useContext(AdminInboxContext);
export const useAdminBadge = (section: string, view?: string) => useAdminInbox().badge(section, view);

/** Builds the context value and marks whatever is on screen as read. */
export function useInboxController(
  entries: InboxEntry[],
  seen: SeenState,
  update: (fn: (s: SeenState) => SeenState) => void,
  location: { section: string; view?: string | null; queue?: string | null },
): Ctx & { markAll: () => void } {
  const opened = useRef<Record<string, number>>({});
  const [, force] = useState(0);
  useEffect(() => { update((s) => reconcileSeen(s, entries)); }, [entries, update]);
  useEffect(() => {
    const here = entries.filter((e) => entryAt(e, location.section, location.view, location.queue));
    if (!here.length) return;
    // A short delay so a quick pass through a tab doesn't clear its badge.
    const t = window.setTimeout(() => {
      const now = Date.now();
      for (const e of here) if (e.kind === 'arrival' && opened.current[e.id] === undefined) opened.current[e.id] = arrivalSince(seen, e.id, now);
      update((s) => markSeen(s, here, now));
      force((n) => n + 1);
    }, 1200);
    return () => clearTimeout(t);
    // seen is read only to remember the cutoff; it must not re-trigger marking.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, location.section, location.view, location.queue, update]);
  return useMemo(() => ({
    entries,
    seen,
    unread: unreadTotal(entries, seen),
    badge: (section: string, view?: string) => badgeFor(entries, seen, section, view),
    openedSince: (id: string) => opened.current[id],
    markAll: () => update((s) => markSeen(s, entries, Date.now())),
  }), [entries, seen, update]);
}
