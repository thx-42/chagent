import {
  type AgentHeader,
  delegateToolName,
  type Locale,
} from "@chagent/shared";
import { z } from "zod";
import { translate } from "../../i18n/i18n.ts";

export const delegateInput = z.object({
  provider: z.string().min(1),
  task: z.string().min(1).max(20_000),
});

/** The delegation tool, for an agent a human gave providers to. */
export function delegateSpecs(header: AgentHeader, locale: Locale) {
  const names = header.delegates?.map((entry) => entry.provider) ?? [];
  if (names.length === 0) return {};
  const models = (header.delegates ?? [])
    .map((entry) => `${entry.provider} (${entry.model})`)
    .join(", ");
  return {
    [delegateToolName]: {
      description: translate(locale, "runs:tools.delegate", { models }),
      inputSchema: z.object({
        provider: z.enum(names),
        task: delegateInput.shape.task.describe(
          translate(locale, "runs:tools.delegateTask"),
        ),
      }),
    },
  };
}
