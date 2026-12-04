import type { QuotaWindow } from "@chagent/shared";
import { cn } from "../lib/cn.ts";

const time = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
});
const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "long" });
const date = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
});

/** The French name of a subscription's usage window, as in the mockup. */
export function quotaLabel(window: QuotaWindow): string {
  if (window.windowMinutes !== null && window.windowMinutes <= 300) {
    return "Session 5 h";
  }
  return "Semaine";
}

/** « Réinitialisation aujourd'hui à 17:00 », « lundi à 09:00 »… */
export function resetText(iso: string, now = new Date()): string {
  const at = new Date(iso);
  const days = Math.round(
    (new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) /
      86_400_000,
  );
  const day =
    days === 0
      ? "aujourd’hui"
      : days === 1
        ? "demain"
        : days < 7
          ? weekday.format(at)
          : `le ${date.format(at)}`;
  return `Réinitialisation ${day} à ${time.format(at)}`;
}

/** One usage window: its name and share used, a bar, its reset time. */
export function QuotaBar({ window }: { window: QuotaWindow }) {
  const high = window.usedPercent >= 80;
  const tint = high ? "bg-warn" : "bg-accent";
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between gap-2 text-sm">
        <span>{quotaLabel(window)}</span>
        <span className="font-mono">{window.usedPercent} %</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-sm border border-line bg-sunken">
        <div
          className={cn("h-full", tint)}
          style={{ width: `${window.usedPercent}%` }}
        />
      </div>
      {window.resetsAt === null ? null : (
        <p className={cn("text-xs", high ? "text-warn" : "text-muted")}>
          {resetText(window.resetsAt)}
        </p>
      )}
    </div>
  );
}
