/**
 * Admin notifications, in one place.
 *
 * Before this, each workspace badge summed several queues (Partners = claims +
 * owner updates + market requests), but the tabs inside the workspace showed no
 * counts and the workspace opened on its default tab. The badge said "3" and the
 * 3 things were somewhere else. Every notification here carries the exact
 * destination (section, view, queue), so a badge, a tab and the inbox all read
 * the same numbers and a tap lands on the item.
 *
 * Unread state is per device (localStorage): a queue entry is "new" when its
 * count has grown since you last opened its tab; an arrival entry (webinar
 * sign-ups, new members) counts records created since you last opened its tab.
 * No extra Firestore writes, so it stays inside the free tier.
 */

export type InboxTone = 'critical' | 'attention' | 'signal';
export type InboxKind = 'queue' | 'arrival';

export type InboxEntry = {
  id: string;
  section: string;
  view?: string;
  queue?: string;
  /** Element id to scroll to after opening (desk attention queue). */
  anchor?: string;
  kind: InboxKind;
  label: string;
  title: string;
  detail?: string;
  count: number;
  tone: InboxTone;
};

export type InboxInput = {
  flaggedReports?: number;
  pendingReports?: number;
  failingFeeds?: number;
  stuckActions?: number;
  failedActions?: number;
  suggestions?: number;
  pendingClaims?: number;
  legacyUpdates?: number;
  marketRequests?: number;
  ownerUpdates?: number;
  socialCorrections?: number;
  socialReview?: number;
  readerReplies?: number;
  newWebinarSignups?: number;
  newMembers?: number;
};

/** The tab each workspace opens on when the URL names none. */
export const DEFAULT_VIEWS: Record<string, string | undefined> = {
  partners: 'claims',
  ops: 'queue',
  planner: 'overview',
  members: 'directory',
};
export const DEFAULT_QUEUE = 'review';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function buildInbox(input: InboxInput): InboxEntry[] {
  const n = (v?: number) => (Number.isFinite(v) && (v ?? 0) > 0 ? Math.floor(v!) : 0);
  const rows: Array<Omit<InboxEntry, 'count'> & { count: number }> = [
    { id: 'flagged-reports', section: 'desk', anchor: 'admin-attention', kind: 'queue', tone: 'critical', label: 'Reports',
      count: n(input.flaggedReports), title: `${plural(n(input.flaggedReports), 'flagged report')}`, detail: 'Residents flagged these. Restore or remove.' },
    { id: 'failing-feeds', section: 'feeds', kind: 'queue', tone: 'critical', label: 'Data feeds',
      count: n(input.failingFeeds), title: `${plural(n(input.failingFeeds), 'feed')} failing`, detail: 'A source is erroring or has not run for 8 hours.' },
    { id: 'stuck-actions', section: 'content', kind: 'queue', tone: 'critical', label: 'Listings',
      count: n(input.stuckActions), title: `${plural(n(input.stuckActions), 'listing change')} stuck over 2 hours`, detail: 'The moderation workflow may not be running.' },
    { id: 'failed-actions', section: 'content', kind: 'queue', tone: 'critical', label: 'Listings',
      count: n(input.failedActions), title: `${plural(n(input.failedActions), 'listing change')} couldn’t be applied`, detail: 'See the reason under Recent queued changes.' },
    { id: 'social-corrections', section: 'ops', view: 'queue', queue: 'corrections', kind: 'queue', tone: 'critical', label: 'Instagram',
      count: n(input.socialCorrections), title: `${plural(n(input.socialCorrections), 'post correction')} to handle`, detail: 'Posts from the last 14 days that need a fix.' },
    { id: 'claims', section: 'partners', view: 'claims', kind: 'queue', tone: 'attention', label: 'Claims',
      count: n(input.pendingClaims) + n(input.legacyUpdates), title: `${plural(n(input.pendingClaims) + n(input.legacyUpdates), 'claim')} waiting for you`, detail: 'Confirm who they are, then approve.' },
    { id: 'pending-reports', section: 'desk', anchor: 'admin-attention', kind: 'queue', tone: 'attention', label: 'Reports',
      count: n(input.pendingReports), title: `${plural(n(input.pendingReports), 'report')} to review`, detail: 'New resident reports waiting for approval.' },
    { id: 'reader-replies', section: 'planner', view: 'replies', kind: 'queue', tone: 'attention', label: 'Email',
      count: n(input.readerReplies), title: `${plural(n(input.readerReplies), 'reader reply', 'reader replies')}`, detail: 'Replies to the weekly emails.' },
    { id: 'suggestions', section: 'content', kind: 'queue', tone: 'attention', label: 'Listings',
      count: n(input.suggestions), title: `${plural(n(input.suggestions), 'event suggestion')} from residents`, detail: 'Check the source, then approve or reject.' },
    { id: 'social-review', section: 'ops', view: 'queue', queue: 'review', kind: 'queue', tone: 'attention', label: 'Instagram',
      count: n(input.socialReview), title: `${plural(n(input.socialReview), 'Instagram draft')} to review`, detail: 'Drafted each morning from verified listings.' },
    { id: 'market-requests', section: 'partners', view: 'markets', kind: 'queue', tone: 'attention', label: 'Market HQ',
      count: n(input.marketRequests), title: `${plural(n(input.marketRequests), 'market request')}`, detail: 'Managed market service requests.' },
    { id: 'owner-updates', section: 'partners', view: 'updates', kind: 'queue', tone: 'signal', label: 'Business updates',
      count: n(input.ownerUpdates), title: `${plural(n(input.ownerUpdates), 'business update')} published`, detail: 'Owners edited their listings. No approval needed.' },
    { id: 'webinar-signups', section: 'partners', view: 'webinar', kind: 'arrival', tone: 'signal', label: 'Webinar',
      count: n(input.newWebinarSignups), title: `${plural(n(input.newWebinarSignups), 'new webinar sign-up')}`, detail: 'Registered for the free ads webinar.' },
    { id: 'new-members', section: 'members', view: 'activity', kind: 'arrival', tone: 'signal', label: 'Members',
      count: n(input.newMembers), title: `${plural(n(input.newMembers), 'new member')} joined`, detail: 'New CalgaryWatch accounts.' },
  ];
  return rows.filter((r) => r.count > 0);
}

/** Does the entry live at this location? Missing view/queue mean the defaults. */
export function entryAt(entry: InboxEntry, section: string, view?: string | null, queue?: string | null) {
  if (entry.section !== section) return false;
  if (!entry.view) return true;
  if ((view || DEFAULT_VIEWS[section]) !== entry.view) return false;
  if (!entry.queue) return true;
  return (queue || DEFAULT_QUEUE) === entry.queue;
}

const worst = (tones: InboxTone[]): InboxTone =>
  tones.includes('critical') ? 'critical' : tones.includes('attention') ? 'attention' : 'signal';

export type Badge = { count: number; tone: InboxTone; unread: number };

export function badgeFor(entries: InboxEntry[], seen: SeenState, section: string, view?: string): Badge | undefined {
  const hit = entries.filter((e) => e.section === section && (view === undefined || e.view === view || (!e.view && view === DEFAULT_VIEWS[section])));
  if (!hit.length) return undefined;
  return {
    count: hit.reduce((a, e) => a + e.count, 0),
    tone: worst(hit.map((e) => e.tone)),
    unread: hit.reduce((a, e) => a + unreadOf(e, seen), 0),
  };
}

/** Where a workspace should open when the nav is tapped: the tab with work, unread first. */
export function landingView(entries: InboxEntry[], seen: SeenState, section: string): { view?: string; queue?: string } {
  const hit = entries.filter((e) => e.section === section && e.view);
  const pick = hit.find((e) => unreadOf(e, seen) > 0) ?? hit.find((e) => e.kind === 'queue') ?? hit[0];
  return pick ? { view: pick.view, queue: pick.queue } : {};
}

// ── Unread state ─────────────────────────────────────────────────────────────

export type SeenState = {
  /** Queue entries: the count you last saw. */
  counts: Record<string, number>;
  /** Arrival entries: when you last opened them (ms). */
  since: Record<string, number>;
};

export const ARRIVAL_LOOKBACK_MS = 7 * 86_400_000;
export const emptySeen = (): SeenState => ({ counts: {}, since: {} });

export function unreadOf(entry: InboxEntry, seen: SeenState) {
  if (entry.kind === 'arrival') return entry.count;
  return Math.max(0, entry.count - (seen.counts[entry.id] ?? 0));
}

export const unreadTotal = (entries: InboxEntry[], seen: SeenState) =>
  entries.reduce((a, e) => a + unreadOf(e, seen), 0);

/**
 * Marks entries read. Queue counts are remembered so a new arrival shows again;
 * a queue that emptied is forgotten so the next item is new. Returns the same
 * object when nothing changed, so callers can skip a write.
 */
export function markSeen(seen: SeenState, entries: InboxEntry[], now: number): SeenState {
  let changed = false;
  const next: SeenState = { counts: { ...seen.counts }, since: { ...seen.since } };
  for (const e of entries) {
    if (e.kind === 'arrival') {
      next.since[e.id] = now;
      changed = true;
    } else if (next.counts[e.id] !== e.count) {
      next.counts[e.id] = e.count;
      changed = true;
    }
  }
  return changed ? next : seen;
}

/** Keeps remembered queue counts honest when a queue shrinks (work was done). */
export function reconcileSeen(seen: SeenState, entries: InboxEntry[]): SeenState {
  let changed = false;
  const counts = { ...seen.counts };
  for (const [id, was] of Object.entries(counts)) {
    const now = entries.find((e) => e.id === id)?.count ?? 0;
    if (now < was) {
      counts[id] = now;
      changed = true;
    }
  }
  return changed ? { ...seen, counts } : seen;
}

export function parseSeen(raw: string | null): SeenState {
  try {
    const v = JSON.parse(raw ?? '');
    const clean = (o: unknown) =>
      Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, n]) => typeof n === 'number' && Number.isFinite(n))) as Record<string, number>;
    return { counts: clean(v?.counts), since: clean(v?.since) };
  } catch {
    return emptySeen();
  }
}

export function arrivalSince(seen: SeenState, id: string, now: number) {
  return seen.since[id] ?? now - ARRIVAL_LOOKBACK_MS;
}
