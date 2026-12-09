import {
  type AgentAppearance,
  agentAppearanceSchema,
  catPalette,
} from "@felis/shared";
import { drawAccessories } from "./cat-accessories.ts";
import { drawFace } from "./cat-face.ts";
import { type Box, box, mirrored, type Shape } from "./cat-shapes.ts";

export type CatKind = "agent" | "human";

// A slim head with tall pointed ears, cheek tufts and a tapering chin.
const leftEar: Box[] = [
  [2, 0, 1, 1],
  [2, 1, 2, 1],
  [2, 2, 3, 1],
  // The base overlaps the head: the twitch must not open a gap there.
  [2, 3, 3, 1],
];
// The left inner ear moves with its ear; the others stay on the head.
const leftInner: Box[] = [
  [3, 2, 1, 1],
  [3, 3, 2, 1],
];
const head: Box[] = [
  [13, 0, 1, 1],
  [12, 1, 2, 1],
  [11, 2, 3, 1],
  [2, 3, 12, 5],
  [1, 8, 14, 1],
  [2, 9, 12, 1],
  [4, 10, 8, 1],
];
// The bases sit on the head, so they are painted after it.
const innerEars: Box[] = [
  [12, 2, 1, 1],
  [11, 3, 2, 1],
];
// The black cat of the logo: three tabby marks, no cheek stripes.
const logoMarks: Box[] = [
  [5, 4, 1, 1],
  [7.5, 3, 1, 2],
  [10, 4, 1, 1],
];
const muzzle: Box[] = [[5, 8, 6, 4]];
const markings: Record<AgentAppearance["pattern"], Box[]> = {
  solid: [],
  stripes: [
    [5, 4, 1, 1],
    [7.5, 4, 1, 2],
    [10, 4, 1, 1],
    ...mirrored([[2, 9, 1, 1]]),
  ],
  spots: [
    [9, 4, 3, 1],
    [10, 5, 1, 1],
    [2, 8, 2, 2],
    [12, 9, 1, 1],
  ],
  patch: [
    [13, 0, 1, 1],
    [12, 1, 2, 1],
    [11, 2, 3, 1],
    [9, 3, 5, 5],
    [11, 8, 4, 1],
    [11, 9, 3, 1],
  ],
};

/** Lightness and chroma of each coat tone; the hue comes from the cat. */
const tones: Record<AgentAppearance["tone"], [number, number]> = {
  bright: [0.72, 0.14],
  pastel: [0.86, 0.07],
  grey: [0.68, 0.015],
  black: [0.17, 0.005],
  cream: [0.92, 0.045],
};

const creamHue = 85;

function coatColors(look: AgentAppearance) {
  const hue = look.tone === "cream" ? creamHue : look.hue;
  const [light, chroma] = tones[look.tone];
  const black = look.tone === "black";
  return {
    coat: black ? "#12110f" : `oklch(${light} ${chroma} ${hue})`,
    // On the black coat the muzzle only extends the face, same colour.
    muzzle: black
      ? "#12110f"
      : `oklch(${Math.min(light + 0.14, 0.97)} ${chroma * 0.6} ${hue})`,
    mark: black
      ? "#2e2b26"
      : `oklch(${light - 0.18} ${Math.max(chroma, 0.04)} ${hue})`,
    // The mouth of a black cat must stay visible on its coat.
    mouth: black ? "#8a8378" : `oklch(.24 .04 ${hue})`,
    ink: black ? "#0e0c0b" : `oklch(.24 .04 ${hue})`,
    pink: black ? "#c4501a" : "oklch(.74 .12 15)",
    // A black cat has dark orange inner ears, like the logo.
    inner: black ? "#c4501a" : "oklch(.74 .12 15)",
  };
}

export type CatColors = ReturnType<typeof coatColors>;

export type CatDrawing = {
  ear: Shape[];
  head: Shape[];
  eyes: Shape[];
  /** Pupils and glints: they move inside the eyes. */
  pupils: Shape[];
  face: Shape[];
  accessories: Shape[];
};

export function drawCat(look: AgentAppearance): CatDrawing {
  const colors = coatColors(look);
  const face = drawFace(look, colors);
  const black = look.tone === "black";
  const pattern = black ? logoMarks : markings[look.pattern];
  return {
    ear: [box(colors.coat, leftEar), box(colors.inner, leftInner)],
    head: [
      box(colors.coat, head),
      ...(pattern.length > 0 ? [box(colors.mark, pattern)] : []),
      box(colors.inner, innerEars),
      box(colors.muzzle, muzzle),
    ],
    eyes: face.eyes,
    pupils: face.pupils,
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
    ...(kind === "human" ? { tone: "black", mood: "happy" } : {}),
    hue:
      kind === "human"
        ? humanHue
        : (catPalette[(Math.imul(hash, 175) >>> 0) % catPalette.length]?.hue ??
          humanHue),
    pattern:
      kind === "human"
        ? "stripes"
        : (patterns[(hash >>> 16) % patterns.length] ?? "solid"),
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
