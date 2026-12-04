import type { SidebarMember } from "@chagent/shared";
import { useState } from "react";
import { MemberRow } from "./member-row.tsx";
import { ProfileCard } from "./profile-card.tsx";

type Group = { title: string; members: readonly SidebarMember[] };

function MemberGroup({
  group,
  workspaceId,
  onSelect,
}: {
  group: Group;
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
  const groups: readonly Group[] = [
    { title: "Humains", members: members.filter((m) => m.kind === "human") },
    { title: "Agents", members: members.filter((m) => m.kind === "agent") },
  ];
  return (
    <div className="p-4">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
        Membres
      </h2>
      {members.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Aucun membre pour l’instant.</p>
      ) : (
        groups.map((group) => (
          <MemberGroup
            key={group.title}
            group={group}
            workspaceId={workspaceId}
            onSelect={setSelected}
          />
        ))
      )}
      {selected === undefined ? null : (
        <ProfileCard
          member={selected}
          {...(workspaceId === undefined ? {} : { workspaceId })}
          onClose={() => setSelected(undefined)}
        />
      )}
    </div>
  );
}
