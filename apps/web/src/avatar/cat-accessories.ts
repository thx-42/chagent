import type { AgentAppearance } from "@chagent/shared";
import { type Box, box, mirrored, type Shape } from "./cat-shapes.ts";

const gold = "oklch(.83 .16 85)";
const dark = "#1c1917";

type Colors = { main: string; shade: string };
type Drawer = (colors: Colors) => Shape[];

/** The frame around an eye whose left edge is `x`. */
function ring(x: number): Box[] {
  return [
    [x - 0.5, 5.5, 3, 0.5],
    [x - 0.5, 8, 3, 0.5],
    [x - 1, 6, 0.5, 2],
    [x + 2.5, 6, 0.5, 2],
  ];
}

const headwear: Record<AgentAppearance["head"], Drawer> = {
  none: () => [],
  hat: ({ main, shade }) => [
    box(main, [
      [5, 0.5, 6, 0.5],
      [4.5, 1, 7, 2.5],
    ]),
    box(shade, [[3, 3, 10, 1]]),
  ],
  top_hat: ({ main }) => [
    box(dark, [
      [5.5, -2, 5, 5],
      [4, 3, 8, 1],
    ]),
    box(main, [[5.5, 1.5, 5, 1]]),
  ],
  crown: ({ main }) => [
    box(gold, [
      [5.5, 0.5, 1, 1.5],
      [7.5, 0, 1, 2],
      [9.5, 0.5, 1, 1.5],
      [5.5, 2, 5, 1.5],
    ]),
    box(main, [[7.5, 2.5, 1, 0.5]]),
  ],
  headband: ({ main, shade }) => [
    box(main, [
      [2, 4, 12, 1],
      [14, 3, 1.5, 1.5],
      [14, 5, 1.5, 1.5],
    ]),
    box(shade, [[13.5, 4, 1, 1]]),
  ],
  flower: ({ main }) => [
    box(main, [
      [11, 0, 2, 1],
      [11, 3, 2, 1],
      [10, 1, 1, 2],
      [13, 1, 1, 2],
    ]),
    box(gold, [[11, 1, 2, 2]]),
  ],
};

const eyewear: Record<AgentAppearance["face"], Drawer> = {
  none: () => [],
  glasses: ({ main }) => [
    box(main, [
      ...ring(4),
      ...ring(10),
      [6.5, 6.5, 3, 0.5],
      [2, 6.5, 1, 0.5],
      [13, 6.5, 1, 0.5],
    ]),
  ],
  sunglasses: () => [
    box(dark, [
      [2, 5.5, 12, 1],
      [3, 6.5, 4, 2],
      [9, 6.5, 4, 2],
    ]),
    box(
      "#fff",
      [
        [3.5, 7, 1, 0.5],
        [9.5, 7, 1, 0.5],
      ],
      0.7,
    ),
  ],
  monocle: () => [box(gold, [...ring(10), [12.5, 8.5, 0.5, 3.5]])],
};

const neckwear: Record<AgentAppearance["neck"], Drawer> = {
  none: () => [],
  bowtie: ({ main, shade }) => [
    box(main, mirrored([[4.5, 11.5, 2.5, 3]])),
    box(shade, [[7, 12, 2, 2]]),
  ],
  collar: ({ main }) => [
    box(main, [[4, 11.5, 8, 1]]),
    box(gold, [[7, 12, 2, 2]]),
  ],
};

export function drawAccessories(look: AgentAppearance): Shape[] {
  const colors = {
    main: `oklch(.62 .18 ${look.accent})`,
    shade: `oklch(.42 .13 ${look.accent})`,
  };
  return [
    ...neckwear[look.neck](colors),
    ...eyewear[look.face](colors),
    ...headwear[look.head](colors),
  ];
}
