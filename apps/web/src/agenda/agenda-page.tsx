import { type AgendaItem, agendaSchema } from "@chagent/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../lib/api.ts";
import { cn } from "../lib/cn.ts";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { weekDays, weekStart } from "./week.ts";

const tone: Record<AgendaItem["kind"], string> = {
  event: "border-l-human",
  routine: "border-l-accent",
  heartbeat: "border-l-muted",
  reminder: "border-l-warn",
  run: "border-l-ok",
};

function useAgenda(workspaceId: string, from: Date, to: Date) {
  return useQuery({
    queryKey: ["agenda", workspaceId, from.toISOString()],
    queryFn: () =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/agenda?from=${from.toISOString()}&to=${to.toISOString()}`,
        agendaSchema,
      ),
    refetchInterval: 60_000,
  });
}

function ItemCard({ item }: { item: AgendaItem }) {
  const { t, i18n } = useTranslation("rooms");
  const time = new Date(item.start).toLocaleTimeString(i18n.language, {
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <li
      className={cn(
        "rounded-sm border border-l-4 border-line bg-surface px-2 py-1 text-xs",
        tone[item.kind],
      )}
    >
      <span className="text-muted">{time}</span>{" "}
      <strong>{item.title || t(`agenda.kinds.${item.kind}`)}</strong>
      <small className="block text-muted">
        {t(`agenda.kinds.${item.kind}`)}
        {item.status
          ? ` · ${t(`agenda.status.${item.status}`, { defaultValue: item.status })}`
          : ""}
      </small>
    </li>
  );
}

/** The week: your calendar, routines, visits, reminders and what ran. */
export function AgendaPage({ workspaceId }: { workspaceId: string }) {
  const { t, i18n } = useTranslation(["rooms", "common"]);
  const [offset, setOffset] = useState(0);
  const start = weekStart(new Date(), offset);
  const end = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate() + 7,
  );
  const agenda = useAgenda(workspaceId, start, end);
  const days = weekDays(start, agenda.data?.items ?? []);
  const today = new Date().toDateString();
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
        <Button
          variant="secondary"
          className="px-2"
          onClick={() => setOffset(offset - 1)}
        >
          {t("agenda.previous")}
        </Button>
        <Button
          variant="secondary"
          className="px-2"
          onClick={() => setOffset(0)}
        >
          {t("agenda.today")}
        </Button>
        <Button
          variant="secondary"
          className="px-2"
          onClick={() => setOffset(offset + 1)}
        >
          {t("agenda.next")}
        </Button>
      </header>
      {agenda.error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(agenda.error)}
        </p>
      ) : null}
      <div className="grid min-h-0 flex-1 grid-cols-7 gap-2">
        {days.map(({ day, items }) => (
          <section
            key={day.toISOString()}
            className={cn(
              "flex min-w-0 flex-col gap-1 rounded-md border border-line p-2",
              day.toDateString() === today && "border-accent bg-accent-soft",
            )}
          >
            <h2 className="text-sm font-semibold">
              {label(day, { weekday: "short", day: "2-digit" })}
            </h2>
            <ul className="flex flex-col gap-1">
              {items.map((item) => (
                <ItemCard
                  key={`${item.kind}-${item.ref}-${item.start}`}
                  item={item}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-muted">{t("agenda.legend")}</p>
    </div>
  );
}
