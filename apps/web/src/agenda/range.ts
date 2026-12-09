import type { AgendaItem } from "@chagent/shared";

export type View = "month" | "week" | "day";

export const views: readonly View[] = ["month", "week", "day"];

/** Minutes an event without an end, or a very short one, is drawn with. */
const minimumMinutes = 30;
const dayMinutes = 1440;

export function addDays(date: Date, count: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
}

/** Monday 00:00 (local time) of the week holding `at`. */
export function mondayOf(at: Date): Date {
  const start = addDays(at, 0);
  return addDays(start, -((start.getDay() + 6) % 7));
}

/** The days a view shows, and the span to ask the server for. */
export function rangeOf(view: View, cursor: Date) {
  const first = addDays(cursor, 0);
  let start = first;
  let count = 1;
  if (view === "week") {
    start = mondayOf(first);
    count = 7;
  } else if (view === "month") {
    const monthStart = new Date(first.getFullYear(), first.getMonth(), 1);
    const monthEnd = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    start = mondayOf(monthStart);
    count = Math.round(
      (addDays(mondayOf(monthEnd), 7).getTime() - start.getTime()) / 86_400_000,
    );
  }
  const days = Array.from({ length: count }, (_, index) =>
    addDays(start, index),
  );
  return { days, start, end: addDays(start, count) };
}

/** The cursor one page further (or back, with a negative step). */
export function shiftCursor(view: View, cursor: Date, step: number): Date {
  if (view === "month") {
    return new Date(cursor.getFullYear(), cursor.getMonth() + step, 1);
  }
  return addDays(cursor, view === "week" ? step * 7 : step);
}

/** A day's single items, placed on the hours, and its series (D-134), shown above them. */
export function splitSeries(items: readonly AgendaItem[]) {
  return {
    timed: items.filter((item) => item.count === 1),
    series: items.filter((item) => item.count > 1),
  };
}

/** Each day's items, in time order. */
export function itemsByDay(
  days: readonly Date[],
  items: readonly AgendaItem[],
) {
  const sorted = [...items].sort((a, b) => a.start.localeCompare(b.start));
  return days.map((day) => {
    const next = addDays(day, 1);
    return {
      day,
      items: sorted.filter((item) => {
        const at = new Date(item.start);
        return at >= day && at < next;
      }),
    };
  });
}

export type Placed = {
  item: AgendaItem;
  /** Minutes since midnight. */
  top: number;
  height: number;
  /** Column among the items that overlap this one, and how many columns. */
  lane: number;
  lanes: number;
};

/** Where each item of a day sits on the hour grid; overlapping ones share the width. */
export function layoutDay(day: Date, items: readonly AgendaItem[]): Placed[] {
  const placed: Placed[] = [];
  let cluster: Placed[] = [];
  let clusterEnd = 0;
  const flush = () => {
    const lanes = Math.max(0, ...cluster.map((entry) => entry.lane)) + 1;
    for (const entry of cluster) entry.lanes = lanes;
    placed.push(...cluster);
    cluster = [];
  };
  for (const item of items) {
    const top = Math.min(
      dayMinutes - minimumMinutes,
      Math.max(0, (new Date(item.start).getTime() - day.getTime()) / 60_000),
    );
    const length = item.end
      ? (new Date(item.end).getTime() - new Date(item.start).getTime()) / 60_000
      : 0;
    const height = Math.min(dayMinutes - top, Math.max(minimumMinutes, length));
    if (cluster.length > 0 && top >= clusterEnd) flush();
    let lane = 0;
    while (cluster.some((e) => e.lane === lane && e.top + e.height > top))
      lane += 1;
    cluster.push({ item, top, height, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, top + height);
  }
  flush();
  return placed;
}
