import React from "react";
import {
  BadgeCheck, Building2, CalendarDays, Camera, ChevronRight, Mail, PartyPopper, ShieldAlert, Store, UserPlus, Video, Wifi,
} from "lucide-react";
import { unreadOf, type InboxEntry, type InboxTone } from "../../lib/adminInbox";
import { useAdminInbox } from "../../hooks/useAdminInbox";

/**
 * The overview's to-do list. One row per open queue, grouped by how much it
 * matters, the whole row is the button. It replaces the swipe strip and the
 * "Open" buttons that made the old queue three screens long on a phone.
 */
const ICONS: Record<string, React.ElementType> = {
  "flagged-reports": ShieldAlert,
  "pending-reports": ShieldAlert,
  "failing-feeds": Wifi,
  "stuck-actions": CalendarDays,
  "failed-actions": CalendarDays,
  suggestions: CalendarDays,
  "social-corrections": Camera,
  "social-review": Camera,
  claims: BadgeCheck,
  "reader-replies": Mail,
  "market-requests": Store,
  "owner-updates": Building2,
  "webinar-signups": Video,
  "new-members": UserPlus,
};

const GROUPS: Array<{ tone: InboxTone; title: string }> = [
  { tone: "critical", title: "Fix first" },
  { tone: "attention", title: "Waiting on you" },
  { tone: "signal", title: "Good to know" },
];

export function NeedsYou({ entries, onOpen, loading }: { entries: InboxEntry[]; onOpen: (e: InboxEntry) => void; loading?: boolean }) {
  const { seen } = useAdminInbox();
  const fresh = entries.filter((e) => unreadOf(e, seen) > 0).length;
  const byTone = (tone: InboxTone) => entries.filter((e) => e.tone === tone);
  const total = entries.reduce((a, e) => a + e.count, 0);
  return (
    <section className="ny" aria-labelledby="ny-title">
      <header className="ny-head">
        <div>
          <h2 id="ny-title">Needs you</h2>
          <p>
            {loading && !entries.length
              ? "Checking every queue…"
              : entries.length
                ? `${entries.length} open ${entries.length === 1 ? "queue" : "queues"}${fresh ? ` · ${fresh} new` : ""}`
                : "Every queue is clear."}
          </p>
        </div>
        {entries.length ? <span className="ny-total" aria-label={`${total} items`}>{total > 99 ? "99+" : total}</span> : null}
      </header>
      {entries.length ? (
        <div className="ny-meter" aria-hidden>
          {GROUPS.map(({ tone }) => {
            const n = byTone(tone).reduce((a, e) => a + e.count, 0);
            return n ? <span key={tone} data-tone={tone} style={{ flexGrow: n }} /> : null;
          })}
        </div>
      ) : null}
      {!entries.length && !loading ? (
        <div className="ny-clear">
          <span><PartyPopper size={22} /></span>
          <div>
            <strong>All caught up</strong>
            <p>Claims, replies, drafts and sign-ups land here the moment they arrive.</p>
          </div>
        </div>
      ) : null}
      {GROUPS.map(({ tone, title }) => {
        const rows = byTone(tone);
        if (!rows.length) return null;
        return (
          <div key={tone} className="ny-group" data-tone={tone}>
            <h3>{title}</h3>
            <ul>
              {rows.map((e) => {
                const Icon = ICONS[e.id] ?? BadgeCheck;
                const isNew = unreadOf(e, seen) > 0;
                return (
                  <li key={e.id}>
                    <button type="button" data-tone={e.tone} data-unread={isNew ? "" : undefined} onClick={() => onOpen(e)}>
                      <span className="ny-icon" aria-hidden><Icon size={18} /></span>
                      <span className="ny-text">
                        <strong>{e.title.charAt(0).toUpperCase() + e.title.slice(1)}</strong>
                        <small>{e.label}{e.detail ? ` · ${e.detail}` : ""}</small>
                      </span>
                      {isNew ? <em>New</em> : null}
                      <ChevronRight size={18} className="ny-go" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
