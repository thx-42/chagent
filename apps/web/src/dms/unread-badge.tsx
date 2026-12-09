import { useTranslation } from "react-i18next";
export function UnreadBadge({ count }: { count: number }) {
  const { t } = useTranslation("dms");
  if (count <= 0) return null;
  return (
    <span
      role="status"
      aria-label={t("unread", { count })}
      className="num inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-accent-strong px-1 text-[10px] text-white"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
