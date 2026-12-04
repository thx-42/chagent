import type { AgentAppearance, UpdateAgent } from "@chagent/shared";

export type AgentForm = {
  name: string;
  description: string;
  provider: string;
  model: string;
  body: string;
  hue: number;
  pattern: AgentAppearance["pattern"];
};

/** Turns the edit form into the exact body PUT /api/agents/:id expects. */
export function buildUpdateInput(form: AgentForm): UpdateAgent {
  return {
    name: form.name.trim(),
    description: form.description.trim(),
    appearance: { hue: form.hue, pattern: form.pattern },
    provider: form.provider,
    model: form.model,
    body: form.body,
  };
}
