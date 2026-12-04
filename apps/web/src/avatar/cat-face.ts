import type { AgentAppearance } from "@chagent/shared";
import type { CatColors } from "./cat.ts";
import { type Box, box, mirrored, type Shape } from "./cat-shapes.ts";

const irises: Record<AgentAppearance["eyes"], string | undefined> = {
  dark: undefined,
  amber: "oklch(.8 .16 80)",
  green: "oklch(.78 .19 140)",
  blue: "oklch(.74 .14 240)",
  copper: "oklch(.66 .17 40)",
  violet: "oklch(.7 .18 300)",
};
const amber = "oklch(.8 .16 80)";

const mouths: Record<AgentAppearance["mood"], Box[]> = {
  neutral: [[7.5, 11, 1, 1], ...mirrored([[6.5, 12, 1, 0.5]])],
  wink: [[7.5, 11, 1, 1], ...mirrored([[6.5, 12, 1, 0.5]])],
  happy: [
    [6.5, 11.5, 3, 1],
    [7, 12.5, 2, 0.5],
  ],
  surprised: [[7, 11.5, 2, 1.5]],
  asleep: [[7, 12, 2, 0.5]],
  grumpy: [[7, 11.5, 2, 0.5], ...mirrored([[6, 12, 1, 0.5]])],
};

function openEye(x: number, look: AgentAppearance, colors: CatColors): Shape[] {
  const [y, height] =
    look.mood === "surprised"
      ? [6.5, 3.5]
      : look.mood === "grumpy"
        ? [8, 2]
        : [7, 3];
  const iris = irises[look.eyes];
  // On a black coat the eye itself is coloured, so it stays visible.
  if (look.tone === "black") {
    return [
      box(iris ?? amber, [[x, y, 2, height]]),
      box(colors.ink, [[x + 1, y + 0.5, 1, height - 1]]),
    ];
  }
  return [
    box(colors.ink, [[x, y, 2, height]]),
    ...(iris ? [box(iris, [[x, y + height - 1, 2, 1]])] : []),
    box("#fff", [[x, y, 1, 1]]),
  ];
}

function lidColor(look: AgentAppearance, colors: CatColors): string {
  return look.tone === "black" ? (irises[look.eyes] ?? amber) : colors.ink;
}

function smilingEye(x: number, fill: string): Shape {
  return box(fill, [
    [x - 0.5, 8.5, 1, 1],
    [x + 0.5, 7.5, 1, 1],
    [x + 1.5, 8.5, 1, 1],
  ]);
}

function eyesOf(look: AgentAppearance, colors: CatColors): Shape[] {
  const lid = lidColor(look, colors);
  if (look.mood === "happy") return [smilingEye(4, lid), smilingEye(10, lid)];
  if (look.mood === "asleep") {
    return [box(lid, mirrored([[3.5, 8.5, 3, 1]]))];
  }
  const right =
    look.mood === "wink" ? [smilingEye(10, lid)] : openEye(10, look, colors);
  const brows: Box[] = mirrored([
    [3.5, 6, 1.5, 1],
    [5, 7, 1.5, 1],
  ]);
  return [
    ...openEye(4, look, colors),
    ...right,
    ...(look.mood === "grumpy" ? [box(lid, brows)] : []),
  ];
}

export function drawFace(look: AgentAppearance, colors: CatColors) {
  return {
    eyes: eyesOf(look, colors),
    rest: [
      box(colors.pink, [[7, 10, 2, 1]]),
      box(colors.ink, mouths[look.mood]),
    ],
  };
}
