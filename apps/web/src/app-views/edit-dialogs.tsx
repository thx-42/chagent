import type { Sidebar } from "@chagent/shared";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { FormDialog, NameField } from "./form-dialog.tsx";
import { remove, rename, type Target, useSidebarMutation } from "./room-api.ts";

type Props = { workspaceId: string; target: Target; onClose: () => void };

export function RenameDialog({ workspaceId, target, onClose }: Props) {
  const [name, setName] = useState(target.name);
  const mutation = useSidebarMutation(workspaceId, onClose);
  const title =
    target.type === "room" ? "Renommer le salon" : "Renommer la catégorie";
  return (
    <FormDialog
      title={title}
      submitLabel="Renommer"
      canSubmit={name.trim() !== ""}
      state={mutation}
      onClose={onClose}
      onSubmit={() => mutation.mutate(() => rename(target, name))}
    >
      <NameField label="Nouveau nom" value={name} onChange={setName} />
    </FormDialog>
  );
}

const warnings = {
  room: "Ses fils et tous leurs messages sont supprimés définitivement. Les réponses en cours sont arrêtées.",
  category: "Ses salons sont conservés et reviennent hors catégorie.",
};

export function DeleteDialog(props: Props & { sidebar: Sidebar }) {
  const { workspaceId, target, sidebar, onClose } = props;
  const { threadId } = useParams({ strict: false });
  const navigate = useNavigate();
  // Reading a thread of the room being deleted: leave it afterwards.
  const reading = sidebar.rooms.some(
    (room) =>
      room.id === target.id &&
      room.threads.some((thread) => thread.id === threadId),
  );
  const mutation = useSidebarMutation(workspaceId, () => {
    onClose();
    if (!reading) return;
    return navigate({ to: "/w/$workspaceId", params: { workspaceId } });
  });
  const what = target.type === "room" ? "le salon" : "la catégorie";
  return (
    <FormDialog
      title={`Supprimer ${what} « ${target.name} » ?`}
      submitLabel="Supprimer"
      danger
      state={mutation}
      onClose={onClose}
      onSubmit={() => mutation.mutate(() => remove(target))}
    >
      <p className="text-sm text-muted">{warnings[target.type]}</p>
    </FormDialog>
  );
}
