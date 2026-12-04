import { type AgentAppearance, agentAppearanceSchema } from "@chagent/shared";
import { drawAccessories } from "./cat-accessories.ts";
import { drawFace } from "./cat-face.ts";
import { type Box, box, mirrored, type Shape } from "./cat-shapes.ts";

export type CatKind = "agent" | "human";

const leftEar: Box[] = [
  [2, 2, 2, 1],
  [2, 3, 3, 1],
];
const head: Box[] = [
  [12, 2, 2, 1],
  [11, 3, 3, 1],
  [2, 4, 12, 2],
  [1, 6, 14, 6],
  [2, 12, 12, 1],
  [3, 13, 10, 1],
  [5, 14, 6, 1],
];
const leftInnerEar: Box[] = [
  [3, 3, 1, 2],
  [4, 4, 1, 1],
];
const rightInnerEar: Box[] = [
  [12, 3, 1, 2],
  [11, 4, 1, 1],
];
const muzzle: Box[] = [
  [6, 10, 4, 1],
  [5, 11, 6, 2],
  [6, 13, 4, 1],
];
const markings: Record<AgentAppearance["pattern"], Box[]> = {
  solid: [],
  stripes: [
    [5.5, 4, 1, 1.5],
    [7.5, 4, 1, 2.5],
    [9.5, 4, 1, 1.5],
    ...mirrored([
      [1, 9, 2, 1],
      [1, 11, 2, 1],
    ]),
  ],
  spots: [
    [9, 4, 3, 1],
    [10, 5, 1, 1],
    [2, 10, 2, 2],
    [12, 12, 1, 1],
  ],
  patch: [
    [12, 2, 2, 1],
    [11, 3, 3, 1],
    [9, 4, 5, 2],
    [9, 6, 6, 4],
    [10, 10, 4, 1],
  ],
};

/** Lightness and chroma of each coat tone; the hue comes from the cat. */
const tones: Record<AgentAppearance["tone"], [number, number]> = {
  bright: [0.72, 0.14],
  pastel: [0.86, 0.07],
  grey: [0.68, 0.015],
  black: [0.34, 0.015],
  cream: [0.92, 0.045],
};

const creamHue = 85;

function coatColors(look: AgentAppearance) {
  const hue = look.tone === "cream" ? creamHue : look.hue;
  const [light, chroma] = tones[look.tone];
  const black = look.tone === "black";
  return {
    coat: `oklch(${light} ${chroma} ${hue})`,
    muzzle: `oklch(${Math.min(light + 0.14, 0.97)} ${chroma * 0.6} ${hue})`,
    mark: black
      ? `oklch(.5 .03 ${hue})`
      : `oklch(${light - 0.18} ${Math.max(chroma, 0.04)} ${hue})`,
    ink: black ? "#0e0c0b" : `oklch(.24 .04 ${hue})`,
    pink: "oklch(.74 .12 15)",
  };
}

export type CatColors = ReturnType<typeof coatColors>;

export type CatDrawing = {
  ear: Shape[];
  head: Shape[];
  eyes: Shape[];
  face: Shape[];
  accessories: Shape[];
};

export function drawCat(look: AgentAppearance): CatDrawing {
  const colors = coatColors(look);
  const face = drawFace(look, colors);
  const pattern = markings[look.pattern];
  return {
    ear: [box(colors.coat, leftEar), box(colors.pink, leftInnerEar)],
    head: [
      box(colors.coat, head),
      box(colors.pink, rightInnerEar),
      ...(pattern.length > 0 ? [box(colors.mark, pattern)] : []),
      box(colors.muzzle, muzzle),
    ],
    eyes: face.eyes,
    face: face.rest,
    accessories: drawAccessories(look),
  };
}

const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;
const humanHue = 195;

function hashOf(seed: string): number {
  return [...seed].reduce(
    (value, char) =>
      Math.imul(value ^ (char.codePointAt(0) ?? 0), FNV_PRIME) >>> 0,
    FNV_OFFSET,
  );
}

/** The cat of a member who never chose one: stable for a given handle. */
export function defaultAppearance(
  seed: string,
  kind: CatKind,
): AgentAppearance {
  const hash = hashOf(seed);
  const patterns = ["solid", "stripes", "spots"] as const;
  return agentAppearanceSchema.parse({
    hue: kind === "human" ? humanHue : (Math.imul(hash, 175) >>> 0) % 360,
    pattern: patterns[(hash >>> 16) % patterns.length] ?? "solid",
  });
}

/** Animation timings, offset per cat so that two never move together. */
export function catPeriods(seed: string) {
  const hash = hashOf(seed);
  return {
    blink: 3000 + (hash % 4001),
    ear: 8000 + ((hash >>> 8) % 5000),
    look: 650 + (hash % 350),
    delay: -(hash % 7000),
  };
}
