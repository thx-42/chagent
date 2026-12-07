import type { AgendaItem } from "@chagent/shared";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";

const tone: Record<AgendaItem["kind"], string> = {
  event: "border-l-human",
  planned: "border-l-human",
  routine: "border-l-accent",
  heartbeat: "border-l-muted",
  reminder: "border-l-warn",
  run: "border-l-ok",
};

/** One item as a small card; a planned event opens on click. */
export function ItemChip({
  item,
  onOpen,
  compact = false,
  className,
  style,
}: {
  item: AgendaItem;
  onOpen: (eventId: string) => void;
  /** One line: the time and the title only. */
  compact?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const { t, i18n } = useTranslation("rooms");
  const clock = (iso: string) =>
    new Date(iso).toLocaleTimeString(i18n.language, {
      hour: "2-digit",
      minute: "2-digit",
    });
  // A series folds a day's repeats (D-134): its count, then from when to when.
  const series = item.count > 1;
  const time = series
    ? t("agenda.series.times", { count: item.count })
    : clock(item.start);
  const kind = series
    ? t("agenda.series.span", {
        kind: t(`agenda.kinds.${item.kind}`),
        count: item.count,
        from: clock(item.start),
        to: clock(item.end ?? item.start),
      })
    : t(`agenda.kinds.${item.kind}`);
  const status = item.status
    ? ` · ${t(`agenda.status.${item.status}`, { defaultValue: item.status })}`
    : "";
  const frame = cn(
    "block overflow-hidden rounded-sm border border-l-4 border-line bg-surface px-1.5 py-0.5 text-left text-xs leading-tight",
    tone[item.kind],
    compact && "truncate whitespace-nowrap",
    className,
  );
  const body = (
    <>
      <span className="text-muted">{time}</span>{" "}
      <strong className="font-semibold">{item.title || kind}</strong>
      {compact ? null : (
        <small className="block truncate text-muted">
          {kind}
          {status}
        </small>
      )}
    </>
  );
  const title = series
    ? `${item.title || kind} · ${kind}${status}`
    : `${time} · ${item.title || kind}${status}`;
  const { ref } = item;
  if (item.kind === "planned" && ref !== null) {
    return (
      <button
        type="button"
        title={title}
        style={style}
        className={cn(frame, "w-full hover:bg-sunken")}
        onClick={() => onOpen(ref)}
      >
        {body}
      </button>
    );
  }
  return (
    <div title={title} style={style} className={frame}>
      {body}
    </div>
  );
}
