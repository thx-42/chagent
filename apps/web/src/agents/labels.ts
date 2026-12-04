import type { AgentAppearance } from "@chagent/shared";

export const SEND_DM_LABEL = "Envoyer un message";

const PATTERN_LABELS: Record<AgentAppearance["pattern"], string> = {
  solid: "Uni",
  stripes: "Rayures",
  spots: "Taches",
};

export function appearanceLabel(appearance: AgentAppearance): string {
  return `${appearance.hue}° · ${PATTERN_LABELS[appearance.pattern]}`;
}
