import { expect, test } from "vitest";
import {
  childCount,
  dropZone,
  holdsLayers,
  layerDrop,
  layerIcon,
  layerRows,
} from "./design-layers.ts";
import type { Layer } from "./design-queries.ts";

const layer = (id: number, parent: number | null, tag = "div"): Layer => ({
  id,
  tag,
  name: `n${id}`,
  hidden: false,
  parent,
});
// body > 0 > (1 > 2), 3 ; body > 4
const layers = [
  layer(0, null),
  layer(1, 0),
  layer(2, 1, "p"),
  layer(3, 0),
  layer(4, null),
];

test("the rows are indented one step per parent above", () => {
  expect(layerRows(layers).map((row) => row.depth)).toEqual([0, 1, 2, 1, 0]);
});

test("an element's children are counted, the body's being the top ones", () => {
  expect(childCount(layers, 0)).toBe(2);
  expect(childCount(layers, 2)).toBe(0);
  expect(childCount(layers, -1)).toBe(2);
});

test("a layer's icon follows its tag", () => {
  expect(layerIcon("h2")).toBe("text");
  expect(layerIcon("section")).toBe("frame");
  expect(layerIcon("button")).toBe("rectangle");
});

test("a row's edges drop beside it, its middle inside a frame", () => {
  const row = { top: 100, height: 20 };
  expect(dropZone(102, row, true)).toBe("before");
  expect(dropZone(110, row, true)).toBe("inside");
  expect(dropZone(118, row, true)).toBe("after");
  expect(dropZone(108, row, false)).toBe("before");
  expect(dropZone(112, row, false)).toBe("after");
  expect(holdsLayers(layers, layer(2, 1, "p"))).toBe(false);
  expect(holdsLayers(layers, layer(1, 0))).toBe(true);
});

test("a drop gives the parent and the index among the other children", () => {
  // 3 above 1, in 0: first of 0's children.
  expect(layerDrop(layers, 3, 1, "before")).toEqual({ parent: 0, index: 0 });
  // 4 inside 1: after its child 2.
  expect(layerDrop(layers, 4, 1, "inside")).toEqual({ parent: 1, index: 1 });
  // 2 after 4, at the top: the body's last.
  expect(layerDrop(layers, 2, 4, "after")).toEqual({ parent: -1, index: 2 });
});

test("a drop into itself or its own is refused, in place changes nothing", () => {
  expect(layerDrop(layers, 0, 2, "inside")).toBe("refused");
  expect(layerDrop(layers, 1, 1, "after")).toBe("refused");
  expect(layerDrop(layers, 3, 1, "after")).toBe("unchanged");
});
