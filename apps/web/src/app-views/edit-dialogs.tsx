import type { Sidebar, SidebarRoom } from "@chagent/shared";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type Access,
  AccessFields,
  agentsWithin,
  memberIdsOf,
} from "./access-fields.tsx";
import { FormDialog, fieldClass, NameField } from "./form-dialog.tsx";
import {
  editRoom,
  remove,
  rename,
  type Target,
  useSidebarMutation,
} from "./room-api.ts";
import { SelectField } from "./room-fields.tsx";

type Props = { workspaceId: string; target: Target; onClose: () => void };

export function RenameDialog({ workspaceId, target, onClose }: Props) {
  const { t } = useTranslation("rooms");
  const [name, setName] = useState(target.name);
  const mutation = useSidebarMutation(workspaceId, onClose);
  const title = t(`rename.title.${target.type}`);
  return (
    <FormDialog
      title={title}
      submitLabel={t("rename.submit")}
      canSubmit={name.trim() !== ""}
      state={mutation}
      onClose={onClose}
      onSubmit={() => mutation.mutate(() => rename(target, name))}
    >
      <NameField label={t("rename.name")} value={name} onChange={setName} />
    </FormDialog>
  );
}

/** A room's name, and the description shown under it. */
export function EditRoomDialog({
  workspaceId,
  room,
  members,
  onClose,
}: {
  workspaceId: string;
  members: Sidebar["members"];
  room: SidebarRoom;
  onClose: () => void;
}) {
  const { t } = useTranslation("rooms");
  const [name, setName] = useState(room.name ?? "");
  const [description, setDescription] = useState(room.description);
  const [access, setAccess] = useState<Access>({
    restricted: Boolean(room.memberIds),
    ids: room.memberIds ?? members.map((member) => member.id),
  });
  const agents = agentsWithin(members, access);
  const [chosen, setAgent] = useState(room.principalAgentMemberId ?? "");
  const agent = agents.some((m) => m.id === chosen)
    ? chosen
    : (agents[0]?.id ?? "");
  const mutation = useSidebarMutation(workspaceId, onClose);
  const edit = () =>
    editRoom(room.id, {
      name,
      description,
      principalAgentMemberId: agent,
      memberIds: memberIdsOf(members, access),
    });
  return (
    <FormDialog
      title={t("editRoom.title")}
      submitLabel={t("editRoom.submit")}
      canSubmit={name.trim() !== "" && agent !== ""}
      state={mutation}
      onClose={onClose}
      onSubmit={() => mutation.mutate(edit)}
    >
      <NameField label={t("editRoom.name")} value={name} onChange={setName} />
      <textarea
        aria-label={t("editRoom.description")}
        placeholder={t("editRoom.descriptionPlaceholder")}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        maxLength={300}
        rows={3}
        className={`${fieldClass} py-2`}
      />
      <SelectField
        label={t("editRoom.agent")}
        value={agent}
        onChange={setAgent}
        options={agents.map((m) => ({ value: m.id, label: m.displayName }))}
      />
      <AccessFields members={members} access={access} onChange={setAccess} />
    </FormDialog>
  );
}

export function DeleteDialog(props: Props & { sidebar: Sidebar }) {
  const { t } = useTranslation("rooms");
  const { workspaceId, target, sidebar, onClose } = props;
  const { threadId } = useParams({ strict: false });
  const navigate = useNavigate();
  // Reading what is being deleted: leave it afterwards.
  const reading = sidebar.rooms.find((room) =>
    target.type === "thread"
      ? threadId === target.id &&
        room.threads.some((thread) => thread.id === target.id)
      : room.id === target.id &&
        (room.mainThreadId === threadId ||
          room.threads.some((thread) => thread.id === threadId)),
  );
  const mutation = useSidebarMutation(workspaceId, () => {
    onClose();
    if (reading === undefined) return;
    if (target.type !== "thread") {
      return navigate({ to: "/w/$workspaceId", params: { workspaceId } });
    }
    return navigate({
      to: "/w/$workspaceId/t/$threadId",
      params: { workspaceId, threadId: reading.mainThreadId },
    });
  });
  return (
    <FormDialog
      title={t(`delete.title.${target.type}`, { name: target.name })}
      submitLabel={t("delete.submit")}
      danger
      state={mutation}
      onClose={onClose}
      onSubmit={() => mutation.mutate(() => remove(target))}
    >
      <p className="text-sm text-muted">{t(`delete.warning.${target.type}`)}</p>
    </FormDialog>
  );
}
