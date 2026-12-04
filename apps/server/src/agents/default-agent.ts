import {
  type AgentFile,
  agentAppearanceSchema,
  defaultLocale,
  type Locale,
} from "@chagent/shared";
import { translate } from "../i18n/i18n.ts";

export function createDefaultAgent(
  model: { provider: string; model: string },
  locale: Locale = defaultLocale,
): AgentFile {
  return {
    header: {
      handle: "minou",
      provider: model.provider,
      model: model.model,
      name: "Minou",
      description: translate(locale, "agents:minou.description"),
      appearance: agentAppearanceSchema.parse({ hue: 24, pattern: "stripes" }),
    },
    body: translate(locale, "agents:minou.body"),
  };
}
