import type { ToolCallStatus } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";

const signs: Record<
  Exclude<ToolCallStatus, "running">,
  { sign: string; tone: string }
> = {
  pending: { sign: "?", tone: "text-warn" },
  done: { sign: "✓", tone: "text-ok" },
  error: { sign: "✗", tone: "text-danger" },
  denied: { sign: "⊘", tone: "text-ink-3" },
};

/** A spinner while the call runs, then how it ended. */
export function ToolStatus({ status }: { status: ToolCallStatus }) {
  const { t } = useTranslation("chat");
  const label = t(`tool.status.${status}.label`);
  return (
    <span
      role="img"
      aria-label={label}
      className="inline-flex size-4 flex-none items-center justify-center"
    >
      {status === "running" ? (
        <span className="size-3.5 animate-spin rounded-full border-2 border-line border-t-accent" />
      ) : (
        <span className={cn("text-sm font-bold", signs[status].tone)}>
          {signs[status].sign}
        </span>
      )}
    </span>
  );
}
