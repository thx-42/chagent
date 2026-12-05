import { notePathSchema } from "@chagent/shared";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog, fieldClass } from "../app-views/form-dialog.tsx";
import { errorText } from "../settings/errors.ts";
import { notePath } from "./note-path.ts";

/** « New note »: its name and its folder, which together make its path. */
export function NewNoteDialog({
  folders,
  busy,
  error,
  onCreate,
  onClose,
}: {
  folders: readonly string[];
  busy: boolean;
  error: unknown;
  onCreate: (path: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("rooms");
  const [name, setName] = useState("");
  const [folder, setFolder] = useState("");
  const list = useId();
  const path = notePath(folder, name);
  const valid = name.trim() !== "" && notePathSchema.safeParse(path).success;
  return (
    <FormDialog
      title={t("notes.new")}
      submitLabel={t("notes.create")}
      canSubmit={valid}
      state={{
        isPending: busy,
        error: error ? new Error(errorText(error)) : null,
      }}
      onSubmit={() => onCreate(path)}
      onClose={onClose}
    >
      <label className="flex flex-col gap-1 text-sm">
        {t("notes.newName")}
        <input
          className={fieldClass}
          value={name}
          autoComplete="off"
          placeholder={t("notes.newNamePlaceholder")}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("notes.newFolder")}
        <input
          className={fieldClass}
          value={folder}
          list={list}
          autoComplete="off"
          placeholder={t("notes.newFolderPlaceholder")}
          onChange={(event) => setFolder(event.target.value)}
        />
        <datalist id={list}>
          {folders.map((entry) => (
            <option key={entry} value={entry} />
          ))}
        </datalist>
      </label>
      <p className="text-xs text-muted">
        {name.trim() !== "" && !valid
          ? t("notes.invalidPath")
          : t("notes.pathPreview", { path })}
      </p>
    </FormDialog>
  );
}
