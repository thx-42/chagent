import { expect, test } from "vitest";
import { step } from "./room-entries.ts";

const ids = ["a", "b", "c"];

test("one step up goes before the previous sibling", () => {
  expect(step(ids, "c", -1)).toBe("b");
  expect(step(ids, "b", -1)).toBe("a");
});

test("one step down goes before the sibling after the next, or last", () => {
  expect(step(ids, "a", 1)).toBe("c");
  expect(step(ids, "b", 1)).toBeNull();
});

test("an end has no step further", () => {
  expect(step(ids, "a", -1)).toBeUndefined();
  expect(step(ids, "c", 1)).toBeUndefined();
});
