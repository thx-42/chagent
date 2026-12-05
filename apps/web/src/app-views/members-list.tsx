import type { MemberStatus, SidebarMember } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useStatuses } from "../presence/queries.ts";
import { MemberRow } from "./member-row.tsx";
import { ProfileCard } from "./profile-card.tsx";

type Group = { title: string; members: readonly SidebarMember[] };

function MemberGroup({
  group,
  statuses,
  workspaceId,
  onSelect,
}: {
  group: Group;
  statuses: Record<string, MemberStatus> | undefined;
  workspaceId: string | undefined;
  onSelect: (member: SidebarMember) => void;
}) {
  if (group.members.length === 0) return null;
  return (
    <section className="mt-4">
      <h3 className="px-2 text-xs font-semibold uppercase tracking-wide text-muted">
        {group.title}
      </h3>
      <ul className="mt-1">
        {group.members.map((member) => (
          <MemberRow
            key={member.id}
            member={member}
            status={statuses?.[member.id]}
            workspaceId={workspaceId}
            onSelect={onSelect}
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
  const groups: readonly Group[] = [
    {
      title: t("membersList.humans"),
      members: members.filter((m) => m.kind === "human"),
    },
    {
      title: t("membersList.agents"),
      members: members.filter((m) => m.kind === "agent"),
    },
  ];
  return (
    <div className="p-4">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
        {t("membersList.title")}
      </h2>
      {members.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{t("membersList.empty")}</p>
      ) : (
        groups.map((group) => (
          <MemberGroup
            key={group.title}
            group={group}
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
