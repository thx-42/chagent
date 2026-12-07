import type { CardAssignee, OrgGroup, SidebarMember } from "@chagent/shared";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useTranslation } from "react-i18next";
import "../org/org-tree.css";
import { Face } from "../picker/face.tsx";
import { Button } from "../ui/button.tsx";

const tag =
  "inline-flex items-center gap-1.5 rounded-sm border border-line px-2 py-0.5 text-xs";

const keyOf = (assignee: CardAssignee) =>
  assignee.kind === "member"
    ? `member:${assignee.memberId}`
    : `group:${assignee.groupId}`;

function RemoveButton({
  name,
  onRemove,
}: {
  name: string;
  onRemove: () => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <button
      type="button"
      aria-label={t("board.card.assignees.remove", { name })}
      onClick={onRemove}
      className="grid size-6 flex-none place-items-center rounded-sm text-muted hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      ×
    </button>
  );
}

function AssigneeRow({
  assignee,
  members,
  groups,
  onRemove,
}: {
  assignee: CardAssignee;
  members: readonly SidebarMember[];
  groups: readonly OrgGroup[];
  onRemove: () => void;
}) {
  const { t } = useTranslation("rooms");
  if (assignee.kind === "member") {
    const member = members.find((entry) => entry.id === assignee.memberId);
    if (!member) return null;
    return (
      <li className="flex items-center gap-2 rounded-full bg-bg py-1 pl-2 pr-1">
        <Face one={member} size={20} />
        <RemoveButton name={member.displayName} onRemove={onRemove} />
      </li>
    );
  }
  const group = groups.find((entry) => entry.id === assignee.groupId);
  if (!group) return null;
  return (
    <li className="flex items-center gap-1">
      <span className={`org-${group.color} ${tag}`}>
        <span aria-hidden className="org-dot h-2.5 w-2.5 rounded-full" />
        {group.name}
      </span>
      <span className="text-xs text-muted">
        {t("board.card.assignees.team")}
      </span>
      <RemoveButton name={group.name} onRemove={onRemove} />
    </li>
  );
}

function TeamEntry({
  group,
  checked,
  onToggle,
}: {
  group: OrgGroup;
  checked: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <DropdownMenu.CheckboxItem
      checked={checked}
      onSelect={(event) => {
        event.preventDefault();
        onToggle();
      }}
      className="flex cursor-pointer select-none items-start gap-2 rounded-sm px-3 py-2 text-sm outline-none data-[highlighted]:bg-sunken"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={`org-${group.color} ${tag} self-start`}>
          <span aria-hidden className="org-dot h-2.5 w-2.5 rounded-full" />
          {group.name}
        </span>
        <span className="text-xs text-muted">
          {t("board.card.assignees.teamHint")}
        </span>
      </span>
      <DropdownMenu.ItemIndicator className="text-accent">
        ✓
      </DropdownMenu.ItemIndicator>
    </DropdownMenu.CheckboxItem>
  );
}

function MemberEntry({
  member,
  checked,
  onToggle,
}: {
  member: SidebarMember;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <DropdownMenu.CheckboxItem
      checked={checked}
      onSelect={(event) => {
        event.preventDefault();
        onToggle();
      }}
      className="flex cursor-pointer select-none items-start gap-2 rounded-sm px-3 py-2 text-sm outline-none data-[highlighted]:bg-sunken"
    >
      <Face one={member} size={24} />
      <DropdownMenu.ItemIndicator className="text-accent">
        ✓
      </DropdownMenu.ItemIndicator>
    </DropdownMenu.CheckboxItem>
  );
}

function AssignMenu({
  assignees,
  members,
  groups,
  onChange,
  disabled,
}: {
  assignees: readonly CardAssignee[];
  members: readonly SidebarMember[];
  groups: readonly OrgGroup[];
  onChange: (assignees: CardAssignee[]) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation("rooms");
  const assigned = new Set(assignees.map(keyOf));
  const toggle = (assignee: CardAssignee) => {
    const key = keyOf(assignee);
    onChange(
      assigned.has(key)
        ? assignees.filter((entry) => keyOf(entry) !== key)
        : [...assignees, assignee],
    );
  };
  const ordered = [...members].sort((left, right) =>
    left.kind === right.kind ? 0 : left.kind === "agent" ? -1 : 1,
  );
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild disabled={disabled}>
        <Button variant="secondary" className="min-h-8 px-3">
          {t("board.card.assignees.assign")}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="z-40 max-h-80 w-72 overflow-auto rounded-md border border-line bg-surface p-1 text-ink shadow-md"
        >
          <DropdownMenu.Label className="px-3 py-1.5 text-xs text-muted">
            {t("board.card.assignees.teams")}
          </DropdownMenu.Label>
          {groups.map((group) => {
            const assignee: CardAssignee = {
              kind: "group",
              groupId: group.id,
            };
            return (
              <TeamEntry
                key={group.id}
                group={group}
                checked={assigned.has(keyOf(assignee))}
                onToggle={() => toggle(assignee)}
              />
            );
          })}
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Label className="px-3 py-1.5 text-xs text-muted">
            {t("board.card.assignees.members")}
          </DropdownMenu.Label>
          {ordered.map((member) => {
            const assignee: CardAssignee = {
              kind: "member",
              memberId: member.id,
            };
            return (
              <MemberEntry
                key={member.id}
                member={member}
                checked={assigned.has(keyOf(assignee))}
                onToggle={() => toggle(assignee)}
              />
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Who works on a card: members or whole teams, with an assign menu. */
export function CardAssignees({
  assignees,
  members,
  groups,
  onChange,
  disabled = false,
}: {
  assignees: readonly CardAssignee[];
  members: readonly SidebarMember[];
  groups: readonly OrgGroup[];
  onChange: (assignees: CardAssignee[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation("rooms");
  return (
    <section className="mt-4 border-t border-line pt-3">
      <h3 className="text-sm font-bold">{t("board.card.assignees.title")}</h3>
      {assignees.length === 0 ? (
        <p className="mt-1 text-sm text-muted">
          {t("board.card.assignees.empty")}
        </p>
      ) : (
        <ul className="mt-2 grid list-none gap-1.5">
          {assignees.map((assignee) => (
            <AssigneeRow
              key={keyOf(assignee)}
              assignee={assignee}
              members={members}
              groups={groups}
              onRemove={() =>
                onChange(
                  assignees.filter((entry) => keyOf(entry) !== keyOf(assignee)),
                )
              }
            />
          ))}
        </ul>
      )}
      <div className="mt-2">
        <AssignMenu
          assignees={assignees}
          members={members}
          groups={groups}
          onChange={onChange}
          disabled={disabled}
        />
      </div>
    </section>
  );
}
