import { expect, test } from "vitest";
import { expiryDay, expiryIso } from "./expiry.ts";

test("the chosen day survives saving and reopening, in any time zone", () => {
  const days = ["2026-01-01", "2026-03-29", "2026-10-25", "2026-12-31"];
  for (const day of days) {
    const iso = expiryIso(day);
    expect(iso).not.toBeNull();
    expect(expiryDay(iso)).toBe(day);
  }
});

test("an expiry is the end of the local day, read back locally", () => {
  const iso = expiryIso("2026-03-10");
  expect(iso).toBe(new Date(2026, 2, 10, 23, 59).toISOString());
  // An instant late in the UTC day can already be the next day locally.
  const late = new Date(2026, 2, 10, 23, 59).toISOString();
  const local = new Date(late);
  const expected = [
    local.getFullYear(),
    String(local.getMonth() + 1).padStart(2, "0"),
    String(local.getDate()).padStart(2, "0"),
  ].join("-");
  expect(expiryDay(late)).toBe(expected);
});

test("an empty or malformed day is not saved as an expiry", () => {
  expect(expiryIso("")).toBeNull();
  expect(expiryIso("2026-3-1")).toBeNull();
  expect(expiryDay(null)).toBe("");
});
