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

/** Who answers to whom, as rows: humans, then each level of reports. */
export function orgRows(
  members: readonly SidebarMember[],
  hierarchies: ReadonlyMap<string, AgentHierarchy>,
  pending: readonly AgentChangeView[],
): OrgCard[][] {
  const byHandle = new Map(members.map((member) => [member.handle, member]));
  const bossOf = (member: SidebarMember): string | undefined => {
    const boss = member.agentId
      ? hierarchies.get(member.agentId)?.reportsTo
      : undefined;
    return boss && byHandle.has(boss) && boss !== member.handle
      ? boss
      : undefined;
  };
  const depth = new Map<string, number>();
  const depthOf = (member: SidebarMember, seen: Set<string>): number => {
    const known = depth.get(member.handle);
    if (known !== undefined) return known;
    const boss = bossOf(member);
    const above = boss && !seen.has(boss) ? byHandle.get(boss) : undefined;
    // A human without a chief tops the chart; an agent without one sits just below.
    const value = above
      ? depthOf(above, new Set([...seen, member.handle])) + 1
      : member.kind === "human"
        ? 0
        : 1;
    depth.set(member.handle, value);
    return value;
  };
  const rows: OrgCard[][] = [];
  const place = (level: number, card: OrgCard) => {
    while (rows.length <= level) rows.push([]);
    rows[level]?.push(card);
  };
  for (const member of members) {
    place(depthOf(member, new Set()), {
      kind: "member",
      member,
      hierarchy: member.agentId ? hierarchies.get(member.agentId) : undefined,
    });
  }
  for (const change of pending) {
    const chief = members.find((member) => member.id === change.chiefMemberId);
    const level = chief ? (depth.get(chief.handle) ?? 1) + 1 : 1;
    place(level, { kind: "proposed", change, chief: chief?.displayName ?? "" });
  }
  return rows.filter((row) => row.length > 0);
}
