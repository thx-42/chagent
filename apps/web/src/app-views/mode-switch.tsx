import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";

/**
 * « Conversation | Code », always there and harmless: whoever does not code
 * never touches it (D-185). Code takes the whole page beside the rail.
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
  return (
    <nav aria-label={t("mode.label")} className={cn("seg", className)}>
      <Link
        to="/w/$workspaceId"
        params={{ workspaceId }}
        aria-current={mode === "chat" ? "page" : undefined}
        className={cn(mode === "chat" && "on")}
      >
        {t("mode.chat")}
      </Link>
      <Link
        to="/w/$workspaceId/projects"
        params={{ workspaceId }}
        aria-current={mode === "code" ? "page" : undefined}
        className={cn(mode === "code" && "on")}
      >
        {t("mode.code")}
      </Link>
    </nav>
  );
}
