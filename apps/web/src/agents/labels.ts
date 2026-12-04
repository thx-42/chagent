import type { AgentAppearance } from "@chagent/shared";
import { traitName } from "../avatar/cat-labels.ts";

export const SEND_DM_LABEL = "Envoyer un message";

export function appearanceLabel(appearance: AgentAppearance): string {
  return `${appearance.hue}° · ${traitName(appearance, "pattern")}`;
}
