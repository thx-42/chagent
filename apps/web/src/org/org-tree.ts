import type {
  AgentChangeView,
  AgentHierarchy,
  SidebarMember,
} from "@chagent/shared";

export type OrgCard =
  | {
      kind: "member";
      member: SidebarMember;
      hierarchy: AgentHierarchy | undefined;
    }
  | { kind: "proposed"; change: AgentChangeView; chief: string };

export type OrgNode = { card: OrgCard; reports: OrgNode[] };

export type OrgForest = {
  /** One tree per human, with the agents under them. */
  humans: OrgNode[];
  /** Agents nobody is above, with those under them. */
  alone: OrgNode[];
};

function bossHandle(
  member: SidebarMember,
  hierarchies: ReadonlyMap<string, AgentHierarchy>,
): string | undefined {
  if (!member.agentId) return undefined;
  const boss = hierarchies.get(member.agentId)?.reportsTo;
  return boss && boss !== member.handle ? boss : undefined;
}

/** Who answers to whom, as trees; proposals hang under their chief. */
export function orgForest(
  members: readonly SidebarMember[],
  hierarchies: ReadonlyMap<string, AgentHierarchy>,
  pending: readonly AgentChangeView[],
): OrgForest {
  const placed = new Set<string>();
  const grow = (member: SidebarMember): OrgNode => {
    placed.add(member.id);
    const reports = members
      .filter((entry) => bossHandle(entry, hierarchies) === member.handle)
      .flatMap((entry) => (placed.has(entry.id) ? [] : [grow(entry)]));
    const proposals = pending
      .filter((change) => change.chiefMemberId === member.id)
      .map(
        (change): OrgNode => ({
          card: { kind: "proposed", change, chief: member.displayName },
          reports: [],
        }),
      );
    const hierarchy = member.agentId
      ? hierarchies.get(member.agentId)
      : undefined;
    return {
      card: { kind: "member", member, hierarchy },
      reports: [...reports, ...proposals],
    };
  };
  const humans = members.filter((member) => member.kind === "human").map(grow);
  const handles = new Set(members.map((member) => member.handle));
  const topless = members.filter((member) => {
    const boss = bossHandle(member, hierarchies);
    return member.kind === "agent" && (!boss || !handles.has(boss));
  });
  const alone = topless.map(grow);
  // Agents caught in a loop have no top: each loop starts at its first one.
  for (const member of members) {
    if (!placed.has(member.id)) alone.push(grow(member));
  }
  return { humans, alone };
}
