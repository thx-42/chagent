import type { AgentAppearance } from "@chagent/shared";

export type CatKind = "agent" | "human";
export type CatPattern = AgentAppearance["pattern"];

export type CatTraits = {
  seed: string;
  kind: CatKind;
  hue: number | undefined;
  pattern: CatPattern;
  earPath: string;
  eyesPath: string;
  markingsPath: string;
  periods: {
    blink: number;
    ear: number;
    look: number;
    delay: number;
  };
};

const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;

const EAR_PATHS = [
  "M9 2h2v5H7V4h1V3h1Z",
  "M10 1h1v6H6V5h1V4h1V3h1V2h1Z",
] as const;

const EYE_PATHS = ["M3 6h2v2H3Zm4 0h2v2H7Z", "M3 6h1v2H3Zm5 0h1v2H8Z"] as const;

const PATTERN_PATHS: Record<CatPattern, string> = {
  solid: "",
  stripes: "M4 4h1v2H4Zm3 0h1v2H7ZM1 7h2v1H1Zm8 0h2v1H9ZM1 9h3v1H1Zm7 0h3v1H8Z",
  spots: "M5 4h2v1H5ZM2 8h1v1H2Zm7 0h1v1H9Z",
};

const PATTERN_ORDER: readonly CatPattern[] = ["solid", "stripes", "spots"];

const HUMAN_MARKINGS = "M4 3h1v2H4Zm2 0h1v2H6ZM2 8h2v1H2Zm6 0h2v1H8Z";

function handleHash(seed: string): number {
  return [...seed].reduce(
    (value, char) =>
      Math.imul(value ^ (char.codePointAt(0) ?? 0), FNV_PRIME) >>> 0,
    FNV_OFFSET,
  );
}

function headHash(seed: string): number {
  return [...seed].reduce(
    (value, char) => (Math.imul(value, 31) + (char.codePointAt(0) ?? 0)) >>> 0,
    0,
  );
}

function catHue(hash: number): number {
  return (Math.imul(hash, 175) >>> 0) % 360;
}

function agentPattern(timing: number): CatPattern {
  return PATTERN_ORDER[(timing >>> 16) % PATTERN_ORDER.length] ?? "solid";
}

export function catTraits(input: {
  seed: string;
  kind: CatKind;
  appearance?: AgentAppearance;
}): CatTraits {
  const { seed, kind, appearance } = input;
  const hash = headHash(seed);
  const timing = handleHash(seed);
  const spotted = (hash & 4) !== 0;
  const derivedPattern =
    kind === "agent" ? agentPattern(timing) : spotted ? "spots" : "solid";
  const pattern = appearance?.pattern ?? derivedPattern;
  // Humans keep their own markings unless the coat is spotted or chosen.
  const markingsPath =
    kind === "human" && !appearance && !spotted
      ? HUMAN_MARKINGS
      : PATTERN_PATHS[pattern];

  return {
    seed,
    kind,
    hue: kind === "agent" ? (appearance?.hue ?? catHue(timing)) : undefined,
    pattern,
    earPath: hash & 1 ? EAR_PATHS[0] : EAR_PATHS[1],
    eyesPath: hash & 2 ? EYE_PATHS[0] : EYE_PATHS[1],
    markingsPath,
    periods: {
      blink: 3000 + (timing % 4001),
      ear: 8000 + ((timing >>> 8) % 5000),
      look: 650 + (timing % 350),
      delay: -(timing % 7000),
    },
  };
}
