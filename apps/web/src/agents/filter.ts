import type { AgentSummary } from "@chagent/shared";

/** Which agents the availability filter keeps. */
export type Availability = "all" | "available" | "busy";

/** Keeps agents matching the query and the chosen availability. */
export function filterAgents(
  agents: readonly AgentSummary[],
  query: string,
  availability?: Availability,
): AgentSummary[] {
  const needle = query.trim().toLowerCase();
  return agents.filter((agent) => {
    if (availability === "available" && agent.busy) return false;
    if (availability === "busy" && !agent.busy) return false;
    if (needle === "") return true;
    return (
      agent.name.toLowerCase().includes(needle) ||
      agent.handle.toLowerCase().includes(needle)
    );
  });
}
