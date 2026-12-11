import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";

const icons = {
  chat: "M4 5h16v11H9l-5 4z",
  code: "M9 7l-5 5 5 5M15 7l5 5-5 5",
};

/**
 * « Conversation | Code », always there and harmless: whoever does not code
 * never touches it (D-185). The same two keys at the same place in both modes.
 */
export function ModeSwitch({
  workspaceId,
  mode,
  className,
}: {
  workspaceId: string;
  mode: "chat" | "code";
  className?: string;
}) {
  const { t } = useTranslation("rooms");
  const entry = (name: "chat" | "code") => ({
    "aria-current": mode === name ? ("page" as const) : undefined,
    className: cn(
      "flex h-9 flex-auto items-center justify-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink-2 no-underline hover:text-ink",
      mode === name &&
        "bg-accent font-semibold text-accent-ink hover:text-accent-ink",
    ),
  });
  const icon = (name: "chat" | "code") => (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
  return (
    <nav
      aria-label={t("mode.label")}
      className={cn(
        "flex gap-1 rounded-lg border border-line bg-bg p-1",
        className,
      )}
    >
      <Link to="/w/$workspaceId" params={{ workspaceId }} {...entry("chat")}>
        {icon("chat")}
        {t("mode.chat")}
      </Link>
      <Link
        to="/w/$workspaceId/code"
        params={{ workspaceId }}
        {...entry("code")}
      >
        {icon("code")}
        {t("mode.code")}
      </Link>
    </nav>
  );
}
