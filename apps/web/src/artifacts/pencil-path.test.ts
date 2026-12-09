import { expect, test } from "vitest";
import { boundsOf, drawingOf, pencilStyle, smoothPath } from "./pencil-path.ts";
import { pngBytes, pngName } from "./png-export.ts";

test("a line curves through the midpoints between its points", () => {
  expect(
    smoothPath([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 10.04 },
    ]),
  ).toBe("M 0 0 Q 10 0 10 5 Q 10 10 15 10 L 20 10");
  expect(
    smoothPath([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ]),
  ).toBe("M 1 2 L 3 4");
});

test("a drawing sits in its box, padded by half its width", () => {
  expect(
    boundsOf(
      [
        { x: 10, y: 40 },
        { x: 30, y: 20 },
      ],
      2,
    ),
  ).toEqual({
    x: 8,
    y: 18,
    w: 24,
    h: 24,
  });
  const drawing = drawingOf(
    [
      { x: 10, y: 40 },
      { x: 30, y: 20 },
    ],
    { stroke: "var(--accent)", width: 4 },
  );
  expect(drawing).toEqual({
    x: 8,
    y: 18,
    w: 24,
    h: 24,
    d: "M 2 22 L 22 2",
    stroke: "var(--accent)",
    width: 4,
  });
  expect(
    drawingOf(
      [
        { x: 5, y: 5 },
        { x: 5, y: 5 },
      ],
      drawing ?? { stroke: "", width: 1 },
    ),
  ).toBeUndefined();
});

test("the pencil takes the design's accent and stroke tokens", () => {
  expect(
    pencilStyle([
      { name: "--ink", label: "Encre", type: "color", value: "#111" },
      { name: "--accent", label: "Matcha", type: "color", value: "#5a7d4a" },
      { name: "--line", label: "Trait", type: "length", value: "2px" },
    ]),
  ).toEqual({ stroke: "var(--accent)", width: 2 });
  expect(pencilStyle([])).toEqual({ stroke: "currentColor", width: 3 });
});

test("a board's PNG is named after its file, and decoded from its data URL", () => {
  expect(pngName("pages/home.html", 1)).toBe("home.png");
  expect(pngName("home.html", 2)).toBe("home@2x.png");
  expect(pngBytes(`data:image/png;base64,${btoa("\x89PNG")}`)).toEqual(
    new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
  );
  expect(pngBytes("data:text/html,hi")).toBeUndefined();
});
