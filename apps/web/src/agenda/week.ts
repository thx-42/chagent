import type { AgendaItem } from "@chagent/shared";

const dayMs = 86_400_000;

/** Monday 00:00 (local time) of the week holding `at`, moved by `offset` weeks. */
export function weekStart(at: Date, offset = 0): Date {
  const start = new Date(at.getFullYear(), at.getMonth(), at.getDate());
  const sinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - sinceMonday + offset * 7);
  return start;
}

/** The seven days of the week, and each one's items in time order. */
export function weekDays(start: Date, items: readonly AgendaItem[]) {
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate() + index,
    );
    const next = new Date(day.getTime() + dayMs + 3_600_000);
    const end = new Date(next.getFullYear(), next.getMonth(), next.getDate());
    return {
      day,
      items: items
        .filter((item) => {
          const at = new Date(item.start);
          return at >= day && at < end;
        })
        .sort((a, b) => a.start.localeCompare(b.start)),
    };
  });
}
