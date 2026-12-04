import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Bell, Check, LayoutGrid, LogOut, Pencil, Search, X } from "lucide-react";
import { matchesAdminNavigation } from "../../lib/adminNavigation";
import { calgaryDateTimeFormat } from "../../lib/calgaryTz";
import type { InboxEntry } from "../../lib/adminInbox";
import { useAdminInbox } from "../../hooks/useAdminInbox";
import { AdminInboxPanel } from "./AdminInboxPanel";
import { type Tone } from "./ui";
import "../../styles/admin.css";
export type NavItem = {
  id: string;
  label: string;
  short?: string;
  icon: React.ElementType;
  count?: number;
  tone?: Tone;
  unread?: number;
  href?: string;
  group?: string;
  description?: string;
  keywords?: string;
};
const clock = calgaryDateTimeFormat("en-CA", {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** Count pill used by the rail, tool grid and bottom bar. */
export function AdminCount({ count, tone, unread }: { count?: number; tone?: Tone; unread?: number }) {
  if (!count) return null;
  return (
    <b className="admin-count" data-tone={tone ?? "attention"} data-unread={unread ? "" : undefined}>
      {count > 99 ? "99+" : count}
    </b>
  );
}

/** Phone tab bar: which three workspaces sit beside Inbox. Saved per device. */
const HOTBAR_KEY = "cw-admin-hotbar-v1";
export const HOTBAR_SLOTS = 3;
export const DEFAULT_HOTBAR = ["desk", "partners", "content"];
function readHotbar(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(HOTBAR_KEY) ?? "null");
    if (Array.isArray(v) && v.every((x) => typeof x === "string")) return v.slice(0, HOTBAR_SLOTS);
  } catch {
    /* private mode or bad JSON: use the default */
  }
  return DEFAULT_HOTBAR;
}
function useHotbar() {
  const [ids, setIds] = React.useState<string[]>(readHotbar);
  const save = (next: string[]) => {
    setIds(next);
    try { localStorage.setItem(HOTBAR_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };
  return [ids, save] as const;
}

function useDialog(open: boolean, close: () => void, ref: React.RefObject<HTMLDivElement | null>, returnTo: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() =>
      (ref.current?.querySelector<HTMLElement>("input,[data-autofocus]") ?? ref.current?.querySelector<HTMLElement>("button"))?.focus(),
    );
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab") return;
      const nodes = [...(ref.current?.querySelectorAll<HTMLElement>("button,a,input") ?? [])].filter(
        (el) => el.getClientRects().length && !el.hasAttribute("disabled"),
      );
      const first = nodes[0], last = nodes.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", key);
      returnTo.current?.focus();
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function AdminShell({
  items,
  activeId,
  onSelect,
  onOpenEntry,
  onMarkAllRead,
  title,
  subtitle,
  actions,
  children,
  onSignOut,
}: {
  items: NavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  onOpenEntry: (entry: InboxEntry) => void;
  onMarkAllRead: () => void;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  onSignOut?: () => void;
}) {
  const navigate = useNavigate();
  const inbox = useAdminInbox();
  const [hotbar, setHotbar] = useHotbar();
  const [editing, setEditing] = React.useState(false);
  const [sheet, setSheet] = React.useState<"tools" | "inbox" | null>(null),
    [search, setSearch] = React.useState(""),
    [now, setNow] = React.useState(Date.now());
  const toolsRef = React.useRef<HTMLDivElement>(null),
    inboxRef = React.useRef<HTMLDivElement>(null),
    trigger = React.useRef<HTMLElement | null>(null),
    main = React.useRef<HTMLElement>(null);
  const close = () => { setSheet(null); setEditing(false); };
  useDialog(sheet === "tools", close, toolsRef, trigger);
  useDialog(sheet === "inbox", close, inboxRef, trigger);
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const toTop = () =>
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      main.current?.focus({ preventScroll: true });
    });
  const go = (item: NavItem) => {
    setSheet(null);
    setSearch("");
    if (item.href) navigate(item.href);
    else onSelect(item.id);
    toTop();
  };
  const openEntry = (entry: InboxEntry) => {
    setSheet(null);
    onOpenEntry(entry);
    if (!entry.anchor) toTop();
  };
  const openSheet = (which: "tools" | "inbox") => (e: React.MouseEvent<HTMLElement>) => {
    trigger.current = e.currentTarget;
    setSheet(which);
  };
  const filtered = items.filter((item) => matchesAdminNavigation(item, search));
  const groups = [...new Set(filtered.map((i) => i.group || "Workspaces"))];
  const searchBox = (mobile: boolean) => (
    <label className="admin-nav-search">
      <Search size={16} />
      <input
        aria-label={mobile ? "Find an admin tool" : "Search admin tools"}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Find a tool or task…"
      />
      {search ? (
        <button type="button" aria-label="Clear navigation search" onClick={() => setSearch("")}>
          <X size={14} />
        </button>
      ) : null}
    </label>
  );
  const empty = !filtered.length ? (
    <p className="admin-nav-empty">No matching tools. Try “claims”, “email” or “reports”.</p>
  ) : null;
  const primary = hotbar
    .map((id) => items.find((i) => i.id === id && !i.href))
    .filter((i): i is NavItem => !!i);
  const togglePin = (item: NavItem) => {
    if (hotbar.includes(item.id)) setHotbar(hotbar.filter((id) => id !== item.id));
    else if (hotbar.length < HOTBAR_SLOTS) setHotbar([...hotbar, item.id]);
  };
  const split = Math.ceil(primary.length / 2);
  const moreActive = !primary.some((i) => i.id === activeId);
  const unread = inbox.unread;
  const bell = (className: string) => (
    <button
      type="button"
      className={className}
      aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
      aria-haspopup="dialog"
      aria-expanded={sheet === "inbox"}
      onClick={openSheet("inbox")}
    >
      <Bell size={19} />
      {unread ? <b className="admin-bell-dot">{unread > 99 ? "99+" : unread}</b> : inbox.entries.length ? <i className="admin-bell-quiet" aria-hidden /> : null}
    </button>
  );
  return (
    <div className="admin-shell">
      <a className="admin-skip" href="#admin-main">
        Skip to workspace
      </a>
      <aside className="admin-rail" aria-label="Admin sidebar">
        <Link className="admin-back" to="/">
          <ArrowLeft size={15} />
          Back to CalgaryWatch
        </Link>
        <div className="admin-brand">
          <img src="/images/brand/calgarywatch-city-spark-v2.webp" width="40" height="40" alt="" />
          <div>
            <small>CALGARYWATCH</small>
            <strong>Admin workspace</strong>
          </div>
        </div>
        <p className="admin-clock">{clock.format(now)} · Calgary</p>
        <button type="button" className="admin-rail-inbox" onClick={openSheet("inbox")} aria-haspopup="dialog">
          <span className="admin-rail-inbox-icon"><Bell size={17} />{unread ? <i aria-hidden /> : null}</span>
          <span>
            <strong>Notifications</strong>
            <small>{unread ? `${unread} new` : inbox.entries.length ? `${inbox.entries.length} open · all read` : "All caught up"}</small>
          </span>
          <AdminCount count={inbox.entries.reduce((a, e) => a + e.count, 0)} tone={unread ? "signal" : "neutral"} unread={unread} />
        </button>
        <nav aria-label="Admin workspaces">
          {searchBox(false)}
          {groups.map((group) => (
            <div key={group} className="admin-nav-group">
              <p>{group}</p>
              {filtered
                .filter((i) => (i.group || "Workspaces") === group)
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      aria-current={activeId === item.id ? "page" : undefined}
                      onClick={() => go(item)}
                      title={item.description}
                    >
                      <Icon size={18} />
                      <span>
                        <strong>{item.label}</strong>
                      </span>
                      <AdminCount count={item.count} tone={item.tone} unread={item.unread} />
                    </button>
                  );
                })}
            </div>
          ))}
          {empty}
        </nav>
        {onSignOut ? (
          <button className="admin-signout" type="button" onClick={onSignOut}>
            <LogOut size={16} />
            Sign out
          </button>
        ) : null}
      </aside>
      <div className="admin-canvas">
        <header className="admin-header">
          <Link className="admin-header-home" to="/" aria-label="Back to CalgaryWatch home">
            <img className="admin-header-mark" src="/images/brand/calgarywatch-city-spark-v2.webp" width="34" height="34" alt="" />
          </Link>
          <div className="admin-heading">
            <p>CalgaryWatch / Admin</p>
            <h1>{title}</h1>
            {subtitle ? <span>{subtitle}</span> : null}
          </div>
          {actions ? <div className="admin-header-actions">{actions}</div> : null}
          {bell("admin-header-bell")}
        </header>
        <main id="admin-main" tabIndex={-1} ref={main} className="admin-main">
          {children}
        </main>
      </div>
      <nav className="admin-mobile-tabs" aria-label="Frequent admin tools">
        {primary.slice(0, split).map((item) => <TabButton key={item.id} item={item} active={activeId === item.id} onClick={() => go(item)} />)}
        <button
          type="button"
          className="admin-tab-inbox"
          aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
          aria-haspopup="dialog"
          aria-expanded={sheet === "inbox"}
          onClick={openSheet("inbox")}
        >
          <span className="admin-tab-inbox-orb">
            <Bell size={21} />
            {unread ? <b>{unread > 99 ? "99+" : unread}</b> : null}
          </span>
          <span>Inbox</span>
        </button>
        {primary.slice(split).map((item) => <TabButton key={item.id} item={item} active={activeId === item.id} onClick={() => go(item)} />)}
        <button
          type="button"
          aria-label="All admin tools"
          aria-current={moreActive ? "page" : undefined}
          onClick={openSheet("tools")}
        >
          <LayoutGrid size={20} />
          <span>{moreActive ? (items.find((i) => i.id === activeId)?.short ?? "All tools") : "All tools"}</span>
          {items.some((i) => !primary.includes(i) && i.unread) ? <i className="admin-tab-dot" aria-hidden /> : null}
        </button>
      </nav>
      {sheet === "tools" ? (
        <div className="admin-modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div className="admin-tool-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-tools-title" ref={toolsRef}>
            <span className="admin-sheet-grip" aria-hidden />
            <div className="admin-dialog-heading">
              <h2 id="admin-tools-title">All admin tools</h2>
              <button type="button" aria-label="Close admin tools" onClick={close}>
                <X size={20} />
              </button>
            </div>
            <div className={editing ? "admin-hotbar-edit is-editing" : "admin-hotbar-edit"}>
              {editing ? (
                <p>
                  <strong>Your tab bar</strong>
                  Tap up to {HOTBAR_SLOTS} tools. {hotbar.length}/{HOTBAR_SLOTS} picked.
                </p>
              ) : (
                <p>
                  <strong>Tab bar</strong>
                  {primary.map((i) => i.short ?? i.label).join(", ") || "Empty"}
                </p>
              )}
              {editing ? (
                <button type="button" className="admin-hotbar-reset" onClick={() => setHotbar(DEFAULT_HOTBAR)}>Reset</button>
              ) : null}
              <button type="button" className="admin-hotbar-toggle" aria-pressed={editing} onClick={() => setEditing(!editing)}>
                {editing ? <><Check size={15} /> Done</> : <><Pencil size={14} /> Edit</>}
              </button>
            </div>
            {editing ? null : searchBox(true)}
            {groups.map((group) => (
              <section key={group} className="admin-tool-group">
                <h3>{group}</h3>
                <div className="admin-tool-grid">
                  {filtered
                    .filter((i) => (i.group || "Workspaces") === group)
                    .map((item) => {
                      const Icon = item.icon;
                      const slot = hotbar.indexOf(item.id);
                      if (editing) {
                        const full = slot < 0 && hotbar.length >= HOTBAR_SLOTS;
                        return (
                          <button
                            type="button"
                            key={item.id}
                            className="admin-tool-pin"
                            data-id={item.id}
                            aria-pressed={slot >= 0}
                            disabled={!!item.href || full}
                            onClick={() => togglePin(item)}
                          >
                            <span className="admin-tool-icon"><Icon size={20} /></span>
                            <strong>{item.label}</strong>
                            <small>{item.href ? "Opens a page, can't pin" : slot >= 0 ? `In tab bar, slot ${slot + 1}` : full ? "Remove one first" : "Tap to add"}</small>
                            {slot >= 0 ? <b className="admin-pin-badge">{slot + 1}</b> : null}
                          </button>
                        );
                      }
                      return (
                        <button
                          type="button"
                          key={item.id}
                          aria-current={activeId === item.id ? "page" : undefined}
                          onClick={() => go(item)}
                        >
                          <span className="admin-tool-icon"><Icon size={20} /></span>
                          <strong>{item.label}</strong>
                          <small>{item.description}</small>
                          <AdminCount count={item.count} tone={item.tone} unread={item.unread} />
                        </button>
                      );
                    })}
                </div>
              </section>
            ))}
            {empty}
            <div className="admin-dialog-footer">
              <Link to="/">Back to the site</Link>
              {onSignOut ? (
                <button type="button" onClick={() => { close(); onSignOut(); }}>
                  Sign out
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      {sheet === "inbox" ? (
        <div className="admin-modal-backdrop admin-inbox-backdrop" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <AdminInboxPanel ref={inboxRef} items={items} onOpen={openEntry} onClose={close} onMarkAllRead={onMarkAllRead} />
        </div>
      ) : null}
    </div>
  );
}

function TabButton({ item, active, onClick }: { item: NavItem; active: boolean; onClick: () => void }) {
  const Icon = item.icon;
  return (
    <button type="button" aria-current={active ? "page" : undefined} onClick={onClick}>
      <Icon size={20} />
      <span>{item.short ?? item.label}</span>
      {item.count ? <b data-tone={item.tone} data-unread={item.unread ? "" : undefined}>{item.count > 99 ? "99+" : item.count}</b> : null}
    </button>
  );
}
