import type { QuotaWindow } from "@chagent/shared";
import { cn } from "../lib/cn.ts";

const resetFormat = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** The French name of a subscription's usage window. */
export function quotaLabel(window: QuotaWindow): string {
  if (window.windowMinutes !== null && window.windowMinutes <= 300) {
    return "5 heures";
  }
  return "Semaine";
}

/** When a usage window resets, in short French. */
export function resetText(iso: string): string {
  return `remis à zéro le ${resetFormat.format(new Date(iso))}`;
}

/** One usage window: the share used, a bar, and its reset time. */
export function QuotaBar({
  label,
  window,
}: {
  label?: string;
  window: QuotaWindow;
}) {
  const high = window.usedPercent >= 80;
  const tint = high ? "bg-warn" : "bg-accent";
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between gap-2 text-sm">
        <span className="font-semibold">{label ?? quotaLabel(window)}</span>
        <span>{window.usedPercent} % utilisés</span>
      </div>
      <div className="relative h-3 overflow-hidden rounded-sm border border-line bg-sunken">
        <div
          className={cn("absolute inset-y-0 left-0", tint)}
          style={{ width: `${window.usedPercent}%` }}
        >
          <span
            aria-hidden="true"
            className={cn("absolute inset-y-0 -right-3 w-3", tint)}
            style={{ mask: "var(--dither-25) 0 0 / 8px 8px" }}
          />
        </div>
      </div>
      {window.resetsAt === null ? null : (
        <p className={cn("text-xs", high ? "text-warn" : "text-muted")}>
          {resetText(window.resetsAt)}
        </p>
      )}
    </div>
  );
}
