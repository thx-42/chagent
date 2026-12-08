import { expect, test } from "vitest";
import type { Picked } from "./design-bridge.ts";
import {
  commonValue,
  nextSelection,
  onScreen,
  placeBubble,
} from "./design-selection.ts";

const pick = (id: number, board = "home.html", color = "#000000"): Picked => ({
  board,
  id,
  tag: "p",
  group: null,
  text: null,
  look: { color },
});

test("Shift adds an element, takes it back, and stays on one board", () => {
  const one = nextSelection([], pick(1), false);
  const two = nextSelection(one, pick(2), true);
  expect(two.map((each) => each.id)).toEqual([1, 2]);
  expect(nextSelection(two, pick(1), true).map((each) => each.id)).toEqual([2]);
  expect(nextSelection(two, pick(3), false).map((each) => each.id)).toEqual([
    3,
  ]);
  const other = nextSelection(two, pick(5, "phone.html"), true);
  expect(other.map((each) => [each.board, each.id])).toEqual([
    ["phone.html", 5],
  ]);
  // A click beside every element: Shift keeps the selection, else none.
  expect(nextSelection(two, undefined, true)).toBe(two);
  expect(nextSelection(two, undefined, false)).toEqual([]);
});

test("a property shared by all reads as its value, else as mixed", () => {
  expect(commonValue([pick(1), pick(2)], "color")).toBe("#000000");
  expect(
    commonValue([pick(1), pick(2, "home.html", "#FFFFFF")], "color"),
  ).toBeUndefined();
});

test("a board's box goes on screen at the canvas' zoom", () => {
  const box = { x: 100, y: 40, w: 200, h: 20 };
  expect(onScreen(box, { left: 10, top: 20, width: 640 }, 1280)).toEqual({
    x: 60,
    y: 40,
    w: 100,
    h: 10,
  });
});

test("the bubble opens under the element, over it near the bottom, in view", () => {
  const view = { w: 800, h: 600 };
  const size = { w: 340, h: 140 };
  const under = placeBubble({ x: 100, y: 100, w: 120, h: 30 }, view, size);
  expect(under).toEqual({ left: 100, top: 140, tip: 24, below: true });
  const over = placeBubble({ x: 100, y: 500, w: 120, h: 30 }, view, size);
  expect(over.below).toBe(false);
  expect(over.top).toBe(350);
  // Too far right: kept in the view, the tip still on the element.
  const right = placeBubble({ x: 700, y: 100, w: 60, h: 30 }, view, size);
  expect(right.left).toBe(448);
  expect(right.tip).toBe(276);
});
