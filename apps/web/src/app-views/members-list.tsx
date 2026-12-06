import type {
  GroupColor,
  MemberStatus,
  Org,
  SidebarMember,
} from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useOrg } from "../org/org-queries.ts";
import { useStatuses } from "../presence/queries.ts";
import { MemberRow } from "./member-row.tsx";
import { ProfileCard } from "./profile-card.tsx";
import "../org/org-tree.css";

export type Section = {
  key: string;
  title: string;
  members: readonly SidebarMember[];
  color?: GroupColor;
  chiefId?: string | null;
};

/**
 * Humans, the agents with no group, then one section per group, its chief
 * first, as Discord lists its roles (D-129).
 */
export function memberSections(
  members: readonly SidebarMember[],
  org: Org | undefined,
  titles: { humans: string; agents: string },
): Section[] {
  const groupOf = new Map(
    (org?.places ?? []).map((place) => [place.memberId, place.groupId]),
  );
  const agents = members.filter((m) => m.kind === "agent");
  const groups = (org?.groups ?? []).map((group) => ({
    key: group.id,
    title: group.name,
    color: group.color,
    chiefId: group.chiefMemberId,
    members: agents
      .filter((m) => groupOf.get(m.id) === group.id)
      .sort(
        (a, b) =>
          Number(b.id === group.chiefMemberId) -
          Number(a.id === group.chiefMemberId),
      ),
  }));
  return [
    {
      key: "humans",
      title: titles.humans,
      members: members.filter((m) => m.kind === "human"),
    },
    {
      key: "agents",
      title: titles.agents,
      members: agents.filter((m) => !groupOf.get(m.id)),
    },
    ...groups,
  ];
}

function MemberSection({
  section,
  statuses,
  workspaceId,
  onSelect,
}: {
  section: Section;
  statuses: Record<string, MemberStatus> | undefined;
  workspaceId: string | undefined;
  onSelect: (member: SidebarMember) => void;
}) {
  if (section.members.length === 0) return null;
  return (
    <section className="mt-4">
      <h3 className="flex items-center gap-1.5 px-2 text-xs font-semibold uppercase tracking-wide text-muted">
        {section.color ? (
          <span
            aria-hidden
            className={`org-${section.color} org-dot h-2.5 w-2.5 rounded-full`}
          />
        ) : null}
        {section.title} — {section.members.length}
      </h3>
      <ul className="mt-1">
        {section.members.map((member) => (
          <MemberRow
            key={member.id}
            member={member}
            status={statuses?.[member.id]}
            workspaceId={workspaceId}
            onSelect={onSelect}
            chief={section.chiefId === member.id}
          />
        ))}
      </ul>
    </section>
  );
}

export function MembersList({
  members,
  workspaceId,
}: {
  members: readonly SidebarMember[];
  workspaceId?: string;
}) {
  const [selected, setSelected] = useState<SidebarMember>();
  const { t } = useTranslation("rooms");
  const statuses = useStatuses(workspaceId);
  const org = useOrg(workspaceId).data;
  const sections = memberSections(members, org, {
    humans: t("membersList.humans"),
    // « Agents » until there are groups, then those outside them.
    agents: org?.groups.length
      ? t("membersList.ungrouped")
      : t("membersList.agents"),
  });
  return (
    <div className="p-4">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
        {t("membersList.title")}
      </h2>
      {members.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{t("membersList.empty")}</p>
      ) : (
        sections.map((section) => (
          <MemberSection
            key={section.key}
            section={section}
            statuses={statuses}
            workspaceId={workspaceId}
            onSelect={setSelected}
          />
        ))
      )}
      {selected === undefined ? null : (
        <ProfileCard
          member={selected}
          status={statuses?.[selected.id]}
          {...(workspaceId === undefined ? {} : { workspaceId })}
          onClose={() => setSelected(undefined)}
        />
      )}
    </div>
  );
}
