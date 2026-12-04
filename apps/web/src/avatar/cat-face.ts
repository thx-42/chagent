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

const smile: Box[] = [[7.5, 9, 1, 0.5], ...mirrored([[6.5, 9.5, 1, 0.5]])];

const mouths: Record<AgentAppearance["mood"], Box[]> = {
  neutral: smile,
  wink: smile,
  happy: [
    [6.5, 9, 3, 1],
    [7, 10, 2, 0.5],
  ],
  surprised: [[7, 9.5, 2, 1.5]],
  asleep: [[7, 9.5, 2, 0.5]],
  grumpy: [[7, 9, 2, 0.5], ...mirrored([[6, 9.5, 1, 0.5]])],
};

/** Top and height of an open eye. */
const openings: Partial<Record<AgentAppearance["mood"], [number, number]>> = {
  surprised: [5.5, 3],
  grumpy: [7, 1],
};

function openEye(x: number, look: AgentAppearance, colors: CatColors): Shape[] {
  const [y, height] = openings[look.mood] ?? [6, 2];
  const iris = irises[look.eyes];
  // On a dark coat a dark eye disappears: coloured eye, round pupil and glint.
  if (look.tone === "black") {
    const glint = Math.min(0.5, height / 4);
    return [
      box(iris ?? amber, [[x, y, 2, height]]),
      box(colors.ink, [[x + 0.5, y, 1, height * 0.75]]),
      box("#fff", [[x + 0.5, y, 0.5, glint]]),
    ];
  }
  return [
    box(colors.ink, [[x, y, 2, height]]),
    ...(iris ? [box(iris, [[x, y + height / 2, 2, height / 2]])] : []),
    box("#fff", [[x, y, 1, Math.min(1, height / 2 + 0.5)]]),
  ];
}

function lidColor(look: AgentAppearance, colors: CatColors): string {
  return look.tone === "black" ? (irises[look.eyes] ?? amber) : colors.ink;
}

function smilingEye(x: number, fill: string): Shape {
  return box(fill, [
    [x - 0.5, 7, 1, 1],
    [x + 0.5, 6, 1, 1],
    [x + 1.5, 7, 1, 1],
  ]);
}

function eyesOf(look: AgentAppearance, colors: CatColors): Shape[] {
  const lid = lidColor(look, colors);
  if (look.mood === "happy") return [smilingEye(4, lid), smilingEye(10, lid)];
  if (look.mood === "asleep") {
    return [box(lid, mirrored([[3.5, 7, 3, 0.5]]))];
  }
  const right =
    look.mood === "wink" ? [smilingEye(10, lid)] : openEye(10, look, colors);
  const brows: Box[] = mirrored([
    [3.5, 5, 1.5, 0.5],
    [5, 5.5, 1.5, 0.5],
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
      box(colors.pink, [[7, 8, 2, 1]]),
      box(colors.ink, mouths[look.mood]),
    ],
  };
}
