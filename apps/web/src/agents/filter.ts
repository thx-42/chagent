import type { AgentSummary } from "@chagent/shared";

/** Keeps agents whose name or handle contains the trimmed, lowercased query. */
export function filterAgents(
  agents: readonly AgentSummary[],
  query: string,
): AgentSummary[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return [...agents];
  return agents.filter(
    (agent) =>
      agent.name.toLowerCase().includes(needle) ||
      agent.handle.toLowerCase().includes(needle),
  );
}
