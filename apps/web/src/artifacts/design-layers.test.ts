import { expect, test } from "vitest";
import { childCount, layerIcon, layerRows } from "./design-layers.ts";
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
