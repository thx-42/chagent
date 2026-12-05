import { useState } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { DayColumn } from "./day-column.tsx";
import { EventDialog, type EventTarget } from "./event-dialog.tsx";
import { useAgenda, useEvents } from "./queries.ts";
import { weekDays, weekStart } from "./week.ts";

type Nav = { offset: number; onOffset: (offset: number) => void };

function WeekNav({ offset, onOffset }: Nav) {
  const { t } = useTranslation("rooms");
  const buttons = [
    { label: t("agenda.previous"), to: offset - 1 },
    { label: t("agenda.today"), to: 0 },
    { label: t("agenda.next"), to: offset + 1 },
  ];
  return buttons.map(({ label, to }) => (
    <Button
      key={label}
      variant="secondary"
      className="px-2"
      onClick={() => onOffset(to)}
    >
      {label}
    </Button>
  ));
}

/** The week: your calendar, routines, visits, reminders and what ran. */
export function AgendaPage({ workspaceId }: { workspaceId: string }) {
  const { t, i18n } = useTranslation(["rooms", "common"]);
  const [offset, setOffset] = useState(0);
  const [target, setTarget] = useState<EventTarget>();
  const events = useEvents(workspaceId).data?.events ?? [];
  const start = weekStart(new Date(), offset);
  const end = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate() + 7,
  );
  const agenda = useAgenda(workspaceId, start, end);
  const days = weekDays(start, agenda.data?.items ?? []);
  const today = new Date().toDateString();
  const midnight = new Date(today);
  const label = (date: Date, options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString(i18n.language, options);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-6">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-lg font-bold">
          {t("agenda.week", {
            from: label(start, { day: "numeric", month: "long" }),
            to: label(new Date(end.getTime() - 1), {
              day: "numeric",
              month: "long",
              year: "numeric",
            }),
          })}
        </h1>
        <WeekNav offset={offset} onOffset={setOffset} />
        <Button onClick={() => setTarget({ day: new Date() })}>
          {t("agenda.event.add")}
        </Button>
      </header>
      {agenda.error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(agenda.error)}
        </p>
      ) : null}
      <div className="grid min-h-0 flex-1 grid-cols-7 gap-2">
        {days.map(({ day, items }) => (
          <DayColumn
            key={day.toISOString()}
            day={day}
            items={items}
            isToday={day.toDateString() === today}
            onAdd={day >= midnight ? () => setTarget({ day }) : undefined}
            onOpen={(id) => {
              const event = events.find((entry) => entry.id === id);
              if (event) setTarget({ event });
            }}
          />
        ))}
      </div>
      <p className="text-xs text-muted">{t("agenda.legend")}</p>
      {target === undefined ? null : (
        <EventDialog
          workspaceId={workspaceId}
          target={target}
          onClose={() => setTarget(undefined)}
        />
      )}
    </div>
  );
}
