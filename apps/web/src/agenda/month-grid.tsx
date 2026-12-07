import type { AgendaItem } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { ItemChip } from "./item-chip.tsx";

const visible = 3;

/** The month: whole weeks of day cells; a crowded day links to its own view. */
export function MonthGrid({
  columns,
  month,
  now,
  onAdd,
  onOpen,
  onPickDay,
}: {
  columns: { day: Date; items: AgendaItem[] }[];
  /** 0-11: the month shown, the other days are greyed. */
  month: number;
  now: Date;
  onAdd: (day: Date) => void;
  onOpen: (eventId: string) => void;
  onPickDay: (day: Date) => void;
}) {
  const { t, i18n } = useTranslation("rooms");
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto rounded-md border border-line bg-surface">
      <div className="grid grid-cols-7 border-b border-line">
        {columns.slice(0, 7).map(({ day }) => (
          <h2
            key={day.getDay()}
            className="py-2 text-center text-xs font-semibold uppercase text-muted"
          >
            {day.toLocaleDateString(i18n.language, { weekday: "short" })}
          </h2>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-7">
        {columns.map(({ day, items }) => {
          const today = day.toDateString() === now.toDateString();
          return (
            <section
              key={day.toISOString()}
              className={cn(
                "group relative flex min-h-24 min-w-0 flex-col gap-0.5 border-b border-l border-line p-1",
                day.getMonth() !== month && "bg-sunken/60 text-muted",
                today && "bg-accent-soft/40",
              )}
            >
              <header className="flex items-center justify-between">
                <button
                  type="button"
                  className={cn(
                    "grid size-6 place-items-center rounded-full text-xs font-semibold hover:bg-sunken",
                    today && "bg-accent text-accent-ink hover:bg-accent",
                  )}
                  onClick={() => onPickDay(day)}
                >
                  {day.getDate()}
                </button>
                {day >= midnight ? (
                  <button
                    type="button"
                    aria-label={t("agenda.event.addOn", {
                      day: day.toLocaleDateString(i18n.language, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      }),
                    })}
                    className="grid size-6 place-items-center rounded-sm text-muted opacity-0 hover:bg-sunken hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
                    onClick={() => onAdd(day)}
                  >
                    +
                  </button>
                ) : null}
              </header>
              {items.slice(0, visible).map((item) => (
                <ItemChip
                  key={`${item.kind}-${item.ref}-${item.start}`}
                  item={item}
                  onOpen={onOpen}
                  compact
                  className="truncate whitespace-nowrap text-ink"
                />
              ))}
              {items.length > visible ? (
                <button
                  type="button"
                  className="rounded-sm px-1 text-left text-xs text-muted hover:bg-sunken hover:text-ink"
                  onClick={() => onPickDay(day)}
                >
                  {t("agenda.more", { count: items.length - visible })}
                </button>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
