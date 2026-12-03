import React from "react";
import { useAdminInbox } from "../../hooks/useAdminInbox";
import { AdminCount } from "./AdminShell";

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
  React.useEffect(() => {
    const active = ref.current?.querySelector<HTMLElement>("[aria-current]");
    const row = ref.current;
    if (!active || !row || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: active.offsetLeft - 16, behavior: "smooth" });
  }, [value]);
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
