import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMe } from "../onboarding/queries.ts";
import {
  type PickedPhoto,
  WorkspacePhoto,
} from "../onboarding/workspace-photo.tsx";
import {
  removeWorkspacePhoto,
  uploadWorkspacePhoto,
} from "../settings/upload-avatar.ts";
import { Button } from "../ui/button.tsx";
import { WorkspaceFace } from "../ui/workspace-face.tsx";
import { FormDialog } from "./form-dialog.tsx";

type Stored = {
  id: string;
  name: string;
  icon: string;
  avatarUrl: string | null;
};

function PhotoDialog({
  workspace,
  onClose,
}: {
  workspace: Stored;
  onClose: () => void;
}) {
  const { t } = useTranslation("rooms");
  const queryClient = useQueryClient();
  const [photo, setPhoto] = useState<PickedPhoto>();
  const done = async () => {
    await queryClient.invalidateQueries({ queryKey: ["me"] });
    onClose();
  };
  const save = useMutation({
    mutationFn: async () => {
      if (photo === undefined) return;
      await uploadWorkspacePhoto(workspace.id, photo.file, photo.area);
    },
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: () => removeWorkspacePhoto(workspace.id),
    onSuccess: done,
  });
  return (
    <FormDialog
      title={t("photo.title")}
      submitLabel={t("photo.submit")}
      canSubmit={photo !== undefined}
      state={{
        isPending: save.isPending || remove.isPending,
        error: save.error ?? remove.error,
      }}
      onSubmit={() => save.mutate()}
      onClose={onClose}
      extra={
        workspace.avatarUrl === null ? undefined : (
          <Button variant="ghost" onClick={() => remove.mutate()}>
            {t("photo.remove")}
          </Button>
        )
      }
    >
      <WorkspacePhoto
        fallback={workspace.icon}
        current={workspace.avatarUrl}
        photo={photo}
        onPhoto={setPhoto}
      />
    </FormDialog>
  );
}

/** The workspace's face beside its name; a click changes its photo. */
export function WorkspacePhotoButton({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("rooms");
  const [open, setOpen] = useState(false);
  const workspace = useMe().data?.workspaces.find(
    (entry) => entry.id === workspaceId,
  );
  if (workspace === undefined) return null;
  return (
    <>
      <button
        type="button"
        aria-label={t("photo.title")}
        title={t("photo.title")}
        onClick={() => setOpen(true)}
        className="relative grid size-10 flex-none place-items-center overflow-hidden rounded-md bg-raised text-base font-semibold text-ink hover:bg-hover"
      >
        <WorkspaceFace workspace={workspace} />
      </button>
      {open ? (
        <PhotoDialog workspace={workspace} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
