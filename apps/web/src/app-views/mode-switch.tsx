import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";

const icons = {
  chat: "M4 5h16v11H9l-5 4z",
  code: "M9 7l-5 5 5 5M15 7l5 5-5 5",
};

function Icon({ mode }: { mode: keyof typeof icons }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[mode]} />
    </svg>
  );
}

/**
 * « Conversation | Code », always there and harmless: whoever does not code
 * never touches it (D-185). Two keys at the foot of the rail; a bar on a
 * phone, which has no rail.
 */
export function ModeSwitch({
  workspaceId,
  mode,
  rail = false,
  className,
}: {
  workspaceId: string;
  mode: "chat" | "code";
  rail?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("rooms");
  const entry = (name: "chat" | "code") => ({
    "aria-current": mode === name ? ("page" as const) : undefined,
    "aria-label": t(`mode.${name}`),
    title: t(`mode.${name}`),
    className: cn(
      rail
        ? "grid size-[38px] place-items-center rounded-md text-ink-2 hover:text-ink"
        : "no-underline",
      mode === name &&
        (rail ? "bg-accent text-accent-ink hover:text-accent-ink" : "on"),
    ),
  });
  return (
    <nav
      aria-label={t("mode.label")}
      className={cn(
        rail
          ? "flex flex-col gap-0.5 rounded-lg border border-line bg-bg p-0.5"
          : "seg",
        className,
      )}
    >
      <Link to="/w/$workspaceId" params={{ workspaceId }} {...entry("chat")}>
        {rail ? <Icon mode="chat" /> : t("mode.chat")}
      </Link>
      <Link
        to="/w/$workspaceId/code"
        params={{ workspaceId }}
        {...entry("code")}
      >
        {rail ? <Icon mode="code" /> : t("mode.code")}
      </Link>
    </nav>
  );
}
