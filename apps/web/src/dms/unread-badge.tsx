import { useTranslation } from "react-i18next";
export function UnreadBadge({ count }: { count: number }) {
  const { t } = useTranslation("dms");
  if (count <= 0) return null;
  return (
    <span
      role="status"
      aria-label={t("unread", { count })}
      className="inline-flex min-w-5 items-center justify-center rounded-full border border-ink bg-accent px-1.5 py-0.5 font-mono text-xs font-bold text-accent-ink"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
