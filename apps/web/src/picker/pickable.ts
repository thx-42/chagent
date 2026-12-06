import type { AgentSummary, SidebarMember } from "@chagent/shared";

/** Someone a picker offers: an agent with its cat, a human with their photo. */
export type Pickable = Pick<
  SidebarMember,
  "id" | "handle" | "displayName" | "kind" | "appearance" | "avatarUrl"
> & {
  /** What the choice does, when the name alone would not say it. */
  hint?: string;
  disabled?: boolean;
};

export function pickableAgent(
  agent: Pick<AgentSummary, "handle" | "name" | "appearance">,
  id: string,
): Pickable {
  return {
    id,
    kind: "agent",
    handle: agent.handle,
    displayName: agent.name,
    appearance: agent.appearance,
  };
}
