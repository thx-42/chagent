import type { AgentAppearance } from "@chagent/shared";
import { type Box, box, mirrored, type Shape } from "./cat-shapes.ts";

const gold = "oklch(.83 .16 85)";
const dark = "#1c1917";

type Colors = { main: string; shade: string };
type Drawer = (colors: Colors) => Shape[];

function ring(x: number): Box[] {
  return [
    [x, 6, 4, 0.5],
    [x, 10.5, 4, 0.5],
    [x - 0.5, 6.5, 0.5, 4],
    [x + 4, 6.5, 0.5, 4],
  ];
}

const headwear: Record<AgentAppearance["head"], Drawer> = {
  none: () => [],
  hat: ({ main, shade }) => [
    box(main, [
      [5, 0.5, 6, 0.5],
      [4, 1, 8, 3],
    ]),
    box(shade, [[2, 3.5, 12, 1.5]]),
  ],
  top_hat: ({ main }) => [
    box(dark, [
      [5, -1, 6, 5],
      [3, 3.5, 10, 1],
    ]),
    box(main, [[5, 2, 6, 1]]),
  ],
  crown: ({ main }) => [
    box(gold, [
      [4.5, 0.5, 1.5, 2],
      [7.25, 0, 1.5, 2.5],
      [10, 0.5, 1.5, 2],
      [4.5, 2.5, 7, 2],
    ]),
    box(main, [[7.25, 3, 1.5, 1]]),
  ],
  headband: ({ main, shade }) => [
    box(main, [
      [2, 4.5, 12, 1.5],
      [14, 3.5, 1.5, 1.5],
      [14, 6, 1.5, 1.5],
    ]),
    box(shade, [[13.5, 4.5, 1, 1.5]]),
  ],
  flower: ({ main }) => [
    box(main, [
      [11, 0.5, 2, 1.5],
      [11, 4, 2, 1.5],
      [9.5, 2, 1.5, 2],
      [13, 2, 1.5, 2],
    ]),
    box(gold, [[11, 2, 2, 2]]),
  ],
};

const eyewear: Record<AgentAppearance["face"], Drawer> = {
  none: () => [],
  glasses: ({ main }) => [
    box(main, [
      ...ring(3),
      ...ring(9),
      [7.5, 8, 1, 0.5],
      [1, 8, 1.5, 0.5],
      [13.5, 8, 1.5, 0.5],
    ]),
  ],
  sunglasses: () => [
    box(dark, [
      [1, 6.5, 14, 1],
      [3, 7.5, 4, 2.5],
      [9, 7.5, 4, 2.5],
    ]),
    box(
      "#fff",
      [
        [3.5, 8, 1, 0.5],
        [9.5, 8, 1, 0.5],
      ],
      0.7,
    ),
  ],
  monocle: () => [box(gold, [...ring(9), [13, 11, 0.5, 3]])],
};

const neckwear: Record<AgentAppearance["neck"], Drawer> = {
  none: () => [],
  bowtie: ({ main, shade }) => [
    box(main, mirrored([[4.5, 13, 2.5, 3]])),
    box(shade, [[7, 13.5, 2, 2]]),
  ],
  collar: ({ main }) => [
    box(main, [[3, 13.5, 10, 1]]),
    box(gold, [[7, 14, 2, 2]]),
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
