import type { AgentSummary, Dm } from "@chagent/shared";

export type DmEntry = { agent: AgentSummary; dm: Dm | undefined };

/**
 * Every agent one can write to: those with a conversation first, the ones
 * with something unread on top, then those never written to, by name.
 */
export function dmEntries(
  agents: readonly AgentSummary[],
  dms: readonly Dm[],
): DmEntry[] {
  const rank = ({ dm }: DmEntry) => (dm === undefined ? 2 : dm.unread ? 0 : 1);
  return agents
    .map((agent) => ({
      agent,
      dm: dms.find((entry) => entry.agentId === agent.id),
    }))
    .sort(
      (a, b) => rank(a) - rank(b) || a.agent.name.localeCompare(b.agent.name),
    );
}
