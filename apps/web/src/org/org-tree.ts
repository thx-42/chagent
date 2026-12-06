import type {
  AgentChangeView,
  AgentHierarchy,
  Org,
  OrgGroup,
  SidebarMember,
} from "@chagent/shared";

export type MemberCardData = {
  kind: "member";
  member: SidebarMember;
  hierarchy: AgentHierarchy | undefined;
};

export type OrgCard =
  | MemberCardData
  | {
      kind: "group";
      group: OrgGroup;
      chief: MemberCardData | undefined;
      crew: MemberCardData[];
    }
  | { kind: "proposed"; change: AgentChangeView; chief: string };

export type OrgNode = { key: string; card: OrgCard; reports: OrgNode[] };

export type OrgForest = {
  /** Humans, groups and agents nobody is above, each with what hangs below. */
  roots: OrgNode[];
  /** Agents with no place: nobody above, no group, nobody below. */
  loose: MemberCardData[];
};

type Inputs = {
  members: readonly SidebarMember[];
  org: Org;
  hierarchies: ReadonlyMap<string, AgentHierarchy>;
  pending: readonly AgentChangeView[];
};

/** A unit of the chart: a group's frame, or a member outside any group. */
function unitsOf({ members, org, hierarchies }: Inputs) {
  const place = new Map(org.places.map((entry) => [entry.memberId, entry]));
  const ids = new Set(members.map((entry) => entry.id));
  const unitOf = (memberId: string) => {
    const groupId = place.get(memberId)?.groupId;
    return groupId ? `g:${groupId}` : `m:${memberId}`;
  };
  const bossOfUnit = (unit: string) => {
    const group = org.groups.find((entry) => `g:${entry.id}` === unit);
    const who = group ? group.chiefMemberId : unit.slice(2);
    const boss = who ? place.get(who)?.reportsTo : undefined;
    return boss && ids.has(boss) ? unitOf(boss) : undefined;
  };
  const units = [
    ...members.filter((m) => !place.get(m.id)?.groupId).map((m) => `m:${m.id}`),
    ...org.groups.map((group) => `g:${group.id}`),
  ];
  const card = (member: SidebarMember): MemberCardData => ({
    kind: "member",
    member,
    hierarchy: member.agentId ? hierarchies.get(member.agentId) : undefined,
  });
  return {
    place,
    unitOf,
    units,
    card,
    parent: new Map(units.map((unit) => [unit, bossOfUnit(unit)])),
  };
}

type Units = ReturnType<typeof unitsOf>;

function cardOf(inputs: Inputs, chart: Units, unit: string): OrgCard {
  const { members, org } = inputs;
  const group = org.groups.find((entry) => `g:${entry.id}` === unit);
  if (!group) {
    const member = members.find((entry) => `m:${entry.id}` === unit);
    if (!member) throw new Error(`Unknown org unit ${unit}`);
    return chart.card(member);
  }
  const inside = members.filter(
    (m) => chart.place.get(m.id)?.groupId === group.id,
  );
  const chief = inside.find((m) => m.id === group.chiefMemberId);
  return {
    kind: "group",
    group,
    chief: chief && chart.card(chief),
    crew: inside.filter((m) => m !== chief).map(chart.card),
  };
}

/** A chief's proposed report, hung under the chief's unit. */
function proposals(inputs: Inputs, chart: Units, unit: string): OrgNode[] {
  return inputs.pending
    .filter((change) => chart.unitOf(change.chiefMemberId) === unit)
    .map((change) => ({
      key: `p:${change.id}`,
      card: {
        kind: "proposed",
        change,
        chief:
          inputs.members.find((m) => m.id === change.chiefMemberId)
            ?.displayName ?? "",
      },
      reports: [],
    }));
}

/** Who answers to whom, as trees of members and group frames (D-129). */
export function orgForest(inputs: Inputs): OrgForest {
  const chart = unitsOf(inputs);
  const { units, parent } = chart;
  const placed = new Set<string>();
  const grow = (unit: string): OrgNode => {
    placed.add(unit);
    const reports = units
      .filter((other) => parent.get(other) === unit && !placed.has(other))
      .map(grow);
    const card = cardOf(inputs, chart, unit);
    return {
      key: unit,
      card,
      reports: [...reports, ...proposals(inputs, chart, unit)],
    };
  };
  const human = (unit: string) =>
    inputs.members.find((m) => `m:${m.id}` === unit)?.kind === "human";
  const isLoose = (unit: string) =>
    unit.startsWith("m:") &&
    !human(unit) &&
    !parent.get(unit) &&
    !units.some((other) => parent.get(other) === unit) &&
    proposals(inputs, chart, unit).length === 0;
  const tops = [
    ...units.filter(human),
    ...units.filter((u) => !human(u) && !parent.get(u) && !isLoose(u)),
    // Units caught in a loop have no top: each loop starts at its first one.
    ...units.filter((u) => !isLoose(u)),
  ];
  const roots: OrgNode[] = [];
  for (const unit of tops) if (!placed.has(unit)) roots.push(grow(unit));
  const loose = units
    .filter(isLoose)
    .map((unit) => cardOf(inputs, chart, unit));
  return {
    roots,
    loose: loose.filter(
      (card): card is MemberCardData => card.kind === "member",
    ),
  };
}
