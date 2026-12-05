import type { AgendaItem } from "@chagent/shared";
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

function ItemCard({
  item,
  onOpen,
}: {
  item: AgendaItem;
  onOpen: (eventId: string) => void;
}) {
  const { t, i18n } = useTranslation("rooms");
  const time = new Date(item.start).toLocaleTimeString(i18n.language, {
    hour: "2-digit",
    minute: "2-digit",
  });
  const card = (
    <>
      <span className="text-muted">{time}</span>{" "}
      <strong>{item.title || t(`agenda.kinds.${item.kind}`)}</strong>
      <small className="block text-muted">
        {t(`agenda.kinds.${item.kind}`)}
        {item.status
          ? ` · ${t(`agenda.status.${item.status}`, { defaultValue: item.status })}`
          : ""}
      </small>
    </>
  );
  const frame = cn(
    "block w-full rounded-sm border border-l-4 border-line bg-surface px-2 py-1 text-left text-xs",
    tone[item.kind],
  );
  const { ref } = item;
  return (
    <li>
      {item.kind === "planned" && ref !== null ? (
        <button
          type="button"
          className={cn(frame, "hover:bg-sunken")}
          onClick={() => onOpen(ref)}
        >
          {card}
        </button>
      ) : (
        <div className={frame}>{card}</div>
      )}
    </li>
  );
}

/** One day of the week; its free space adds an event there. */
export function DayColumn({
  day,
  items,
  isToday,
  onAdd,
  onOpen,
}: {
  day: Date;
  items: AgendaItem[];
  isToday: boolean;
  /** Absent for a day already over. */
  onAdd: (() => void) | undefined;
  onOpen: (eventId: string) => void;
}) {
  const { t, i18n } = useTranslation("rooms");
  const name = day.toLocaleDateString(i18n.language, {
    weekday: "short",
    day: "2-digit",
  });
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-1 overflow-y-auto rounded-md border border-line p-2",
        isToday && "border-accent bg-accent-soft",
      )}
    >
      <header className="flex items-center justify-between gap-1">
        <h2 className="text-sm font-semibold">{name}</h2>
        {onAdd === undefined ? null : (
          // A full day pushes its free space out of sight: this one stays.
          <button
            type="button"
            aria-label={t("agenda.event.addOn", { day: name })}
            className="grid size-6 place-items-center rounded-sm text-muted hover:bg-sunken hover:text-ink"
            onClick={onAdd}
          >
            +
          </button>
        )}
      </header>
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <ItemCard
            key={`${item.kind}-${item.ref}-${item.start}`}
            item={item}
            onOpen={onOpen}
          />
        ))}
      </ul>
      {onAdd === undefined ? null : (
        <button
          type="button"
          // A larger target for the mouse; the header's button is the named one.
          aria-hidden="true"
          tabIndex={-1}
          className="grid min-h-10 flex-1 place-items-center rounded-sm border border-dashed border-transparent text-lg text-muted opacity-0 hover:border-line hover:opacity-100 focus-visible:opacity-100 max-md:opacity-100"
          onClick={onAdd}
        >
          +
        </button>
      )}
    </section>
  );
}
