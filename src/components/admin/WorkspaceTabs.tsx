import React from "react";
import { useAdminInbox } from "../../hooks/useAdminInbox";
import { AdminCount } from "./AdminShell";

/** Keeps the selected tab of a swipe row on screen, respecting the row's padding. */
export function useActiveTabInView(ref: React.RefObject<HTMLElement | null>, value: unknown) {
  React.useEffect(() => {
    const row = ref.current;
    const active = row?.querySelector<HTMLElement>("[aria-current]");
    if (!active || !row || row.scrollWidth <= row.clientWidth) return;
    // Positions relative to the row itself (offsetLeft is relative to the
    // offsetParent, which over-scrolled the row and hid its left padding).
    const pad = parseFloat(getComputedStyle(row).paddingLeft) || 0;
    const r = row.getBoundingClientRect();
    const a = active.getBoundingClientRect();
    if (a.left >= r.left + pad && a.right <= r.right - pad) return;
    const left = a.left - r.left + row.scrollLeft - pad;
    row.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Tabs inside a workspace. With `section`, each tab shows the notifications
 * that live in it, so a badge on the sidebar always has a matching badge here.
 */
export function WorkspaceTabs<V extends string>({
  items,
  value,
  onChange,
  section,
  label = "Workspace views",
}: {
  items: readonly { id: V; label: string; description?: string }[];
  value: V;
  onChange: (value: V) => void;
  section?: string;
  label?: string;
}) {
  const { badge } = useAdminInbox();
  const ref = React.useRef<HTMLElement>(null);
  useActiveTabInView(ref, value);
  return (
    <nav aria-label={label} className="admin-workspace-tabs" ref={ref}>
      {items.map((item) => {
        const b = section ? badge(section, item.id) : undefined;
        return (
          <button
            type="button"
            key={item.id}
            aria-current={value === item.id ? "page" : undefined}
            onClick={() => onChange(item.id)}
            data-unread={b?.unread ? "" : undefined}
          >
            <span className="admin-tab-copy">
              <strong>{item.label}</strong>
              {item.description ? <span>{item.description}</span> : null}
            </span>
            {b ? <AdminCount count={b.count} tone={b.tone} unread={b.unread} /> : null}
          </button>
        );
      })}
    </nav>
  );
}
