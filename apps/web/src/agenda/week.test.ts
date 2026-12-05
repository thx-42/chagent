import type { AgendaItem } from "@chagent/shared";
import { expect, test } from "vitest";
import { weekDays, weekStart } from "./week.ts";

const at = (iso: string, title: string): AgendaItem => ({
  kind: "routine",
  title,
  start: new Date(iso).toISOString(),
  end: null,
  ref: null,
  status: null,
});

test("a week starts on Monday and sorts each day's items", () => {
  const friday = new Date(2026, 11, 11, 15, 0);
  const monday = weekStart(friday);
  expect([monday.getDay(), monday.getDate(), monday.getHours()]).toEqual([
    1, 7, 0,
  ]);
  expect(weekStart(friday, 1).getDate()).toBe(14);
  const days = weekDays(monday, [
    at(new Date(2026, 11, 11, 9).toISOString(), "b"),
    at(new Date(2026, 11, 11, 8).toISOString(), "a"),
    at(new Date(2026, 11, 13, 23, 59).toISOString(), "sunday"),
    at(new Date(2026, 11, 14, 0, 1).toISOString(), "next week"),
  ]);
  expect(days).toHaveLength(7);
  expect(days[4]?.items.map((item) => item.title)).toEqual(["a", "b"]);
  expect(days[6]?.items.map((item) => item.title)).toEqual(["sunday"]);
  expect(
    days.flatMap((day) => day.items).map((item) => item.title),
  ).not.toContain("next week");
});
