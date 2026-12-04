import type { SidebarMember } from "@chagent/shared";
import { useState } from "react";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { Badge } from "../ui/badge.tsx";
import { ProfileCard } from "./profile-card.tsx";

type Group = { title: string; members: readonly SidebarMember[] };

function MemberRow({
  member,
  onSelect,
}: {
  member: SidebarMember;
  onSelect: (member: SidebarMember) => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(member)}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <CatAvatar
          seed={member.handle}
          kind={member.kind}
          {...(member.appearance === undefined
            ? {}
            : { appearance: member.appearance })}
          size={28}
        />
        <span className="min-w-0 flex-1 truncate text-sm">
          {member.displayName}
        </span>
        {member.kind === "agent" ? <Badge variant="agent">AGENT</Badge> : null}
      </button>
    </li>
  );
}

function MemberGroup({
  group,
  onSelect,
}: {
  group: Group;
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
          <MemberRow key={member.id} member={member} onSelect={onSelect} />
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
          <MemberGroup key={group.title} group={group} onSelect={setSelected} />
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
