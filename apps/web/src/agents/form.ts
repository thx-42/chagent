import type { AgentAppearance, UpdateAgent } from "@chagent/shared";

export type AgentForm = {
  name: string;
  title: string;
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
    title: form.title.trim(),
    description: form.description.trim(),
  };
}
