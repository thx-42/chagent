import { z } from "zod";

export const catTones = ["bright", "pastel", "grey", "black", "cream"] as const;
export const catPatterns = ["solid", "stripes", "spots", "patch"] as const;
export const catEyes = [
  "dark",
  "amber",
  "green",
  "blue",
  "copper",
  "violet",
] as const;
export const catMoods = [
  "neutral",
  "happy",
  "asleep",
  "surprised",
  "wink",
  "grumpy",
] as const;
export const catHeadwear = [
  "none",
  "hat",
  "top_hat",
  "crown",
  "headband",
  "flower",
] as const;
export const catEyewear = ["none", "glasses", "sunglasses", "monocle"] as const;
export const catNeckwear = ["none", "bowtie", "collar"] as const;

const hue = z.number().int().min(0).max(359);

/** The colours offered for coats and accessories: oklch hues, named. */
export const catPalette = [
  { name: "Rouge", hue: 25 },
  { name: "Roux", hue: 50 },
  { name: "Ambre", hue: 75 },
  { name: "Jaune", hue: 100 },
  { name: "Vert", hue: 140 },
  { name: "Menthe", hue: 165 },
  { name: "Turquoise", hue: 195 },
  { name: "Bleu", hue: 245 },
  { name: "Indigo", hue: 275 },
  { name: "Violet", hue: 305 },
  { name: "Rose", hue: 345 },
] as const;

const fields = {
  hue,
  tone: z.enum(catTones),
  pattern: z.enum(catPatterns),
  eyes: z.enum(catEyes),
  mood: z.enum(catMoods),
  head: z.enum(catHeadwear),
  face: z.enum(catEyewear),
  neck: z.enum(catNeckwear),
  /** Hue of the accessories. */
  accent: hue,
};

/** Defaults keep the files written with only a hue and a pattern valid. */
export const agentAppearanceSchema = z.strictObject({
  ...fields,
  tone: fields.tone.default("bright"),
  eyes: fields.eyes.default("dark"),
  mood: fields.mood.default("neutral"),
  head: fields.head.default("none"),
  face: fields.face.default("none"),
  neck: fields.neck.default("none"),
  accent: fields.accent.default(250),
});

/** Only the traits that change: no default must overwrite the others. */
export const appearanceChangeSchema = z.strictObject(fields).partial();

export type AgentAppearance = z.infer<typeof agentAppearanceSchema>;
export type AppearanceChange = z.infer<typeof appearanceChangeSchema>;
