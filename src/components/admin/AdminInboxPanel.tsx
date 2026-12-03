import React from "react";
import { CheckCheck, ChevronRight, PartyPopper, X } from "lucide-react";
import { unreadOf, type InboxEntry } from "../../lib/adminInbox";
import { useAdminInbox } from "../../hooks/useAdminInbox";
import type { NavItem } from "./AdminShell";

/**
 * Every notification, grouped by the workspace it lives in. Each row opens the
 * exact tab (and queue filter) that holds the work, then marks itself read.
 */
export const AdminInboxPanel = React.forwardRef<
  HTMLDivElement,
  { items: NavItem[]; onOpen: (entry: InboxEntry) => void; onClose: () => void; onMarkAllRead: () => void }
>(function AdminInboxPanel({ items, onOpen, onClose, onMarkAllRead }, ref) {
  const { entries, seen, unread } = useAdminInbox();
  const [filter, setFilter] = React.useState<"all" | "new">(unread ? "new" : "all");
  const shown = filter === "new" ? entries.filter((e) => unreadOf(e, seen) > 0) : entries;
  const sections = [...new Set(shown.map((e) => e.section))];
  return (
    <div className="admin-inbox" role="dialog" aria-modal="true" aria-labelledby="admin-inbox-title" ref={ref}>
      <span className="admin-sheet-grip" aria-hidden />
      <header className="admin-inbox-head">
        <div>
          <h2 id="admin-inbox-title">Notifications</h2>
          <p>{unread ? `${unread} new since you last looked` : entries.length ? "Nothing new. Open work is below." : "You’re all caught up."}</p>
        </div>
        <button type="button" className="admin-inbox-close" aria-label="Close notifications" onClick={onClose}>
          <X size={20} />
        </button>
      </header>
      {entries.length ? (
        <div className="admin-inbox-bar">
          <div role="tablist" aria-label="Filter notifications" className="admin-inbox-filter">
            <button type="button" role="tab" aria-selected={filter === "new"} onClick={() => setFilter("new")}>
              New{unread ? <b>{unread}</b> : null}
            </button>
            <button type="button" role="tab" aria-selected={filter === "all"} onClick={() => setFilter("all")}>
              All open<b>{entries.length}</b>
            </button>
          </div>
          {unread ? (
            <button type="button" className="admin-inbox-markall" onClick={onMarkAllRead}>
              <CheckCheck size={15} /> Mark all read
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="admin-inbox-list">
        {!shown.length ? (
          <div className="admin-inbox-empty">
            <span><PartyPopper size={26} /></span>
            <strong>{entries.length ? "No new notifications" : "All caught up"}</strong>
            <p>{entries.length ? "Everything open has been seen. Switch to All open to work through it." : "Claims, replies, drafts and sign-ups show up here the moment they arrive."}</p>
            {entries.length ? <button type="button" onClick={() => setFilter("all")}>Show all open</button> : null}
          </div>
        ) : (
          sections.map((section) => {
            const nav = items.find((i) => i.id === section);
            const Icon = nav?.icon;
            return (
              <section key={section} className="admin-inbox-group">
                <h3>{Icon ? <Icon size={14} /> : null}{nav?.label ?? section}</h3>
                <ul>
                  {shown
                    .filter((e) => e.section === section)
                    .map((e) => {
                      const fresh = unreadOf(e, seen);
                      return (
                        <li key={e.id}>
                          <button type="button" data-tone={e.tone} data-unread={fresh ? "" : undefined} onClick={() => onOpen(e)}>
                            <span className="admin-inbox-count">{e.count > 99 ? "99+" : e.count}</span>
                            <span className="admin-inbox-text">
                              <small>{e.label}{fresh ? <em>{e.kind === "arrival" || fresh === e.count ? "New" : `${fresh} new`}</em> : null}</small>
                              <strong>{e.title}</strong>
                              {e.detail ? <span>{e.detail}</span> : null}
                            </span>
                            <ChevronRight size={18} className="admin-inbox-go" />
                          </button>
                        </li>
                      );
                    })}
                </ul>
              </section>
            );
          })
        )}
      </div>
      <p className="admin-inbox-foot">Read state is kept on this device. Counts refresh every 10 minutes.</p>
    </div>
  );
});

/**
 * Phone-only strip at the top of the overview: what needs you, one tap from
 * the item, before the growth stats.
 */
export function InboxStrip({ entries, onOpen }: { entries: InboxEntry[]; onOpen: (entry: InboxEntry) => void }) {
  const { seen } = useAdminInbox();
  if (!entries.length) return null;
  const ordered = [...entries].sort((a, b) => Number(unreadOf(b, seen) > 0) - Number(unreadOf(a, seen) > 0));
  return (
    <section className="admin-strip" aria-label="Needs you">
      <h2>Needs you</h2>
      <ul>
        {ordered.map((e) => (
          <li key={e.id}>
            <button type="button" data-tone={e.tone} data-unread={unreadOf(e, seen) ? "" : undefined} onClick={() => onOpen(e)}>
              <b>{e.count > 99 ? "99+" : e.count}</b>
              <small>{e.label}</small>
              <span>{e.title.replace(/^\d+\s/, "")}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
