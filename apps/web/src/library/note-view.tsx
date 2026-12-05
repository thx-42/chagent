import { type Note, notePathSchema } from "@chagent/shared";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { NoteEditor } from "./note-editor.tsx";
import { NoteMarkdown } from "./note-markdown.tsx";
import { useRemoveNote, useRenameNote, useSaveNote } from "./queries.ts";

const small = "min-h-0 px-2 py-1 text-xs";
type Mode = "view" | "edit" | "rename" | "delete";

function dateOf(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language, { dateStyle: "long" }).format(
    new Date(iso),
  );
}

function Byline({ note }: { note: Note }) {
  const { t, i18n } = useTranslation("rooms");
  const date = dateOf(note.updatedAt, i18n.language);
  return (
    <p className="text-xs text-muted">
      {note.modifiedBy === null
        ? t("notes.modified", { date })
        : t("notes.modifiedBy", { name: note.modifiedBy, date })}
    </p>
  );
}

function RenameForm({
  initial,
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  initial: string;
  busy: boolean;
  error: unknown;
  onSubmit: (path: string) => Promise<boolean>;
  onCancel: () => void;
}) {
  const { t } = useTranslation("rooms");
  const [value, setValue] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = notePathSchema.safeParse(value);
    if (!parsed.success) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    await onSubmit(parsed.data);
  };
  return (
    <form className="flex flex-col gap-2" onSubmit={submit}>
      <label className="flex flex-col gap-1 text-xs">
        {t("notes.renamePath")}
        <input
          className={`${fieldClass} text-sm`}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      {invalid ? (
        <p role="alert" className="text-xs text-danger">
          {t("notes.invalidPath")}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(error)}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button
          type="submit"
          className={small}
          disabled={busy || value === initial}
        >
          {t("notes.rename")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          className={small}
          onClick={onCancel}
        >
          {t("notes.cancel")}
        </Button>
      </div>
    </form>
  );
}

function DeleteConfirm({
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  busy: boolean;
  error: unknown;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <section className="flex flex-col gap-2 rounded-sm border border-danger p-3 text-sm">
      <p>{t("notes.deleteWarning")}</p>
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(error)}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button
          variant="danger"
          className={small}
          disabled={busy}
          onClick={onConfirm}
        >
          {t("notes.delete")}
        </Button>
        <Button variant="secondary" className={small} onClick={onCancel}>
          {t("notes.cancel")}
        </Button>
      </div>
    </section>
  );
}

function ViewActions({
  onEdit,
  onRename,
  onDelete,
}: {
  onEdit: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" className={small} onClick={onEdit}>
        {t("notes.edit")}
      </Button>
      <Button variant="secondary" className={small} onClick={onRename}>
        {t("notes.rename")}
      </Button>
      <Button variant="secondary" className={small} onClick={onDelete}>
        {t("notes.delete")}
      </Button>
    </div>
  );
}

/** What a human does with a note: edit, rename or delete it. */
function NoteActions({
  workspaceId,
  path,
  mode,
  onMode,
  onEdit,
  onOpen,
  onRemoved,
}: {
  workspaceId: string;
  path: string;
  mode: Mode;
  onMode: (mode: Mode) => void;
  onEdit: () => void;
  onOpen: (path: string) => void;
  onRemoved: () => void;
}) {
  const rename = useRenameNote(workspaceId);
  const remove = useRemoveNote(workspaceId);
  const submitRename = async (to: string): Promise<boolean> => {
    try {
      await rename.mutateAsync({ from: path, to });
      onOpen(to);
      return true;
    } catch {
      return false;
    }
  };
  if (mode === "view") {
    return (
      <ViewActions
        onEdit={onEdit}
        onRename={() => onMode("rename")}
        onDelete={() => onMode("delete")}
      />
    );
  }
  if (mode === "rename") {
    return (
      <RenameForm
        initial={path}
        busy={rename.isPending}
        error={rename.error}
        onSubmit={submitRename}
        onCancel={() => onMode("view")}
      />
    );
  }
  if (mode === "delete") {
    return (
      <DeleteConfirm
        busy={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate(path, { onSuccess: onRemoved })}
        onCancel={() => onMode("view")}
      />
    );
  }
  return null;
}

/** The centre column: the note, its editor, and the human's actions. */
export function NoteView({
  workspaceId,
  note,
  onOpen,
  onCreate,
  onRemoved,
}: {
  workspaceId: string;
  note: Note;
  onOpen: (path: string) => void;
  onCreate: (target: string) => void;
  onRemoved: () => void;
}) {
  const save = useSaveNote(workspaceId);
  // A note just created is empty: it opens ready to be written.
  const [mode, setMode] = useState<Mode>(note.body === "" ? "edit" : "view");
  const [draft, setDraft] = useState(note.body);
  const startEdit = () => {
    setDraft(note.body);
    setMode("edit");
  };
  return (
    <article className="flex min-h-full flex-col gap-3 p-4">
      <header>
        <h2 className="text-xl font-bold">{note.title}</h2>
        <Byline note={note} />
      </header>
      <NoteActions
        workspaceId={workspaceId}
        path={note.path}
        mode={mode}
        onMode={setMode}
        onEdit={startEdit}
        onOpen={onOpen}
        onRemoved={onRemoved}
      />
      {mode === "edit" ? (
        <NoteEditor
          draft={draft}
          preview={(body) => (
            <NoteMarkdown
              body={body}
              links={note.links}
              onOpen={onOpen}
              onCreate={onCreate}
            />
          )}
          busy={save.isPending}
          error={save.error}
          onChange={setDraft}
          onSave={() =>
            save.mutate(
              { path: note.path, body: draft },
              { onSuccess: () => setMode("view") },
            )
          }
          onCancel={() => setMode("view")}
        />
      ) : (
        <NoteMarkdown
          body={note.body}
          links={note.links}
          onOpen={onOpen}
          onCreate={onCreate}
        />
      )}
    </article>
  );
}
