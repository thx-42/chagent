import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { EventDialog, type EventTarget } from "./event-dialog.tsx";
import { MonthGrid } from "./month-grid.tsx";
import { useAgenda, useEvents } from "./queries.ts";
import { itemsByDay, rangeOf, shiftCursor, type View, views } from "./range.ts";
import { TimeGrid } from "./time-grid.tsx";

function Toolbar({
  title,
  view,
  onView,
  onStep,
  onToday,
  onAdd,
}: {
  title: string;
  view: View;
  onView: (view: View) => void;
  onStep: (step: number) => void;
  onToday: () => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <header className="flex flex-wrap items-center gap-2">
      <h1 className="mr-auto text-lg font-bold first-letter:uppercase">
        {title}
      </h1>
      <fieldset aria-label={t("agenda.views.label")} className="flex gap-1">
        {views.map((name) => (
          <Button
            key={name}
            variant={name === view ? "primary" : "secondary"}
            aria-pressed={name === view}
            className="px-3"
            onClick={() => onView(name)}
          >
            {t(`agenda.views.${name}`)}
          </Button>
        ))}
      </fieldset>
      <div className="flex gap-1">
        <Button
          variant="secondary"
          className="px-3"
          aria-label={t(`agenda.previous.${view}`)}
          onClick={() => onStep(-1)}
        >
          ‹
        </Button>
        <Button variant="secondary" className="px-3" onClick={onToday}>
          {t("agenda.today")}
        </Button>
        <Button
          variant="secondary"
          className="px-3"
          aria-label={t(`agenda.next.${view}`)}
          onClick={() => onStep(1)}
        >
          ›
        </Button>
      </div>
      <Button onClick={onAdd}>{t("agenda.event.add")}</Button>
    </header>
  );
}

function viewTitle(
  view: View,
  cursor: Date,
  span: { start: Date; end: Date },
  language: string,
  t: TFunction<"rooms">,
): string {
  const format = (options: Intl.DateTimeFormatOptions, date = cursor) =>
    date.toLocaleDateString(language, options);
  if (view === "month") return format({ month: "long", year: "numeric" });
  if (view === "day") {
    return format({
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }
  return t("agenda.week", {
    from: format({ day: "numeric", month: "long" }, span.start),
    to: format(
      { day: "numeric", month: "long", year: "numeric" },
      new Date(span.end.getTime() - 1),
    ),
  });
}

/** Your calendar, routines, visits, reminders and what ran, by month, week or day. */
export function AgendaPage({ workspaceId }: { workspaceId: string }) {
  const { t, i18n } = useTranslation("rooms");
  const [view, setView] = useState<View>("week");
  const [cursor, setCursor] = useState(() => new Date());
  const [target, setTarget] = useState<EventTarget>();
  const events = useEvents(workspaceId).data?.events ?? [];
  const { days, start, end } = rangeOf(view, cursor);
  const agenda = useAgenda(workspaceId, start, end);
  const columns = itemsByDay(days, agenda.data?.items ?? []);
  const now = new Date();
  const title = viewTitle(view, cursor, { start, end }, i18n.language, t);
  const open = (id: string) => {
    const event = events.find((entry) => entry.id === id);
    if (event) setTarget({ event });
  };
  const pickDay = (day: Date) => {
    setCursor(day);
    setView("day");
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-6">
      <Toolbar
        title={title}
        view={view}
        onView={setView}
        onStep={(step) => setCursor(shiftCursor(view, cursor, step))}
        onToday={() => setCursor(new Date())}
        onAdd={() => setTarget({ day: cursor >= now ? cursor : now })}
      />
      {agenda.error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(agenda.error)}
        </p>
      ) : null}
      {view === "month" ? (
        <MonthGrid
          columns={columns}
          month={cursor.getMonth()}
          now={now}
          onAdd={(day) => setTarget({ day })}
          onOpen={open}
          onPickDay={pickDay}
        />
      ) : (
        <TimeGrid
          columns={columns}
          now={now}
          onAdd={(day, hour) => setTarget({ day, hour })}
          onOpen={open}
          onPickDay={view === "week" ? pickDay : undefined}
        />
      )}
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
