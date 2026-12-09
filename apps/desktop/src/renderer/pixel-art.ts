/** chagent's cat, 16 x 12 units: b body, p pink, l belly, d dark, w white. */
type Shade = "b" | "p" | "l" | "d" | "w";

const rects: [Shade, number, number, number, number][] = [
  ["b", 2, 0, 1, 1],
  ["b", 2, 1, 2, 1],
  ["b", 2, 2, 3, 1],
  ["p", 3, 2, 1, 1],
  ["b", 13, 0, 1, 1],
  ["b", 12, 1, 2, 1],
  ["b", 11, 2, 3, 1],
  ["b", 2, 3, 12, 5],
  ["b", 1, 8, 14, 1],
  ["b", 2, 9, 12, 1],
  ["b", 4, 10, 8, 1],
  ["p", 3, 3, 2, 1],
  ["p", 12, 2, 1, 1],
  ["p", 11, 3, 2, 1],
  ["l", 5, 8, 6, 4],
  ["d", 4, 6, 2, 2],
  ["w", 4, 6, 1, 1],
  ["d", 10, 6, 2, 2],
  ["w", 10, 6, 1, 1],
  ["p", 7, 8, 2, 1],
];

function cells(): { x: number; y: number; c: Shade }[] {
  const grid = new Map<string, Shade>();
  for (const [c, x, y, w, h] of rects) {
    for (let i = x; i < x + w; i++) {
      for (let j = y; j < y + h; j++) grid.set(`${i},${j}`, c);
    }
  }
  return [...grid].map(([key, c]) => {
    const [x = 0, y = 0] = key.split(",").map(Number);
    return { x, y, c };
  });
}

export const catCells = cells();

export const catColors: Record<Shade, string> = {
  b: "oklch(0.72 0.14 275)",
  p: "oklch(0.74 0.12 15)",
  l: "oklch(0.86 0.084 275)",
  d: "oklch(0.24 0.04 275)",
  w: "#ffffff",
};

/** 4 x 4 ordered-dither thresholds, between 0 and 1. */
export const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(
  (v) => (v + 0.5) / 16,
);

export function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r = h / 2,
): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

/** Draws the still cat into a canvas, `unit` pixels per cell. */
export function drawCat(canvas: HTMLCanvasElement, unit: number): void {
  const ratio = devicePixelRatio || 1;
  canvas.width = 16 * unit * ratio;
  canvas.height = 12 * unit * ratio;
  canvas.style.width = `${16 * unit}px`;
  canvas.style.height = `${12 * unit}px`;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.scale(ratio, ratio);
  for (const cell of catCells) {
    g.fillStyle = catColors[cell.c];
    g.fillRect(cell.x * unit, cell.y * unit, unit + 0.3, unit + 0.3);
  }
}
