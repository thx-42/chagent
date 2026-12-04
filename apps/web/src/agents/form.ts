import type { AgentAppearance, UpdateAgent } from "@chagent/shared";

export type AgentForm = {
  name: string;
  description: string;
  provider: string;
  model: string;
  body: string;
  appearance: AgentAppearance;
};

/** Turns the edit form into the exact body PUT /api/agents/:id expects. */
export function buildUpdateInput(form: AgentForm): UpdateAgent {
  return {
    ...form,
    name: form.name.trim(),
    description: form.description.trim(),
  };
}
