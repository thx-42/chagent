import {
  type AgentAppearance,
  agentAppearanceSchema,
  catEyes,
  catEyewear,
  catHeadwear,
  catMoods,
  catNeckwear,
  catPatterns,
  catTones,
} from "@chagent/shared";

export function randomAppearance(
  random: () => number = Math.random,
): AgentAppearance {
  const pick = <T>(values: readonly T[]) =>
    values[Math.floor(random() * values.length)];
  const degrees = () => Math.floor(random() * 360);
  return agentAppearanceSchema.parse({
    hue: degrees(),
    tone: pick(catTones),
    pattern: pick(catPatterns),
    eyes: pick(catEyes),
    mood: pick(catMoods),
    head: pick(catHeadwear),
    face: pick(catEyewear),
    neck: pick(catNeckwear),
    accent: degrees(),
  });
}
