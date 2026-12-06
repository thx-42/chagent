import type { SidebarMember } from "@chagent/shared";
import { useTranslation } from "react-i18next";

/** Three dots that beat while an agent writes or thinks in a conversation. */
export function WorkingIcon({
  ids,
  members,
}: {
  ids: readonly string[];
  members: readonly SidebarMember[];
}) {
  const { t } = useTranslation("rooms");
  if (ids.length === 0) return null;
  const names = ids
    .map((id) => members.find((entry) => entry.id === id)?.displayName)
    .filter((name) => name !== undefined)
    .join(", ");
  const label = `${names} ${t("working")}`.trim();
  return (
    <span
      role="status"
      title={label}
      aria-label={label}
      className="inline-flex flex-none items-center gap-0.5 px-1 text-accent"
    >
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          className="size-1 animate-pulse rounded-full bg-current"
          style={{ animationDelay: `${dot * 150}ms` }}
        />
      ))}
    </span>
  );
}
