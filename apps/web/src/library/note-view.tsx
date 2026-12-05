import { type Note, notePathSchema } from "@chagent/shared";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { cn } from "../lib/cn.ts";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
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

function Editor({
  draft,
  busy,
  error,
  onChange,
  onSave,
  onCancel,
}: {
  draft: string;
  busy: boolean;
  error: unknown;
  onChange: (body: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <textarea
        aria-label={t("notes.bodyLabel")}
        className={cn(fieldClass, "min-h-64 resize-y py-2 font-mono text-sm")}
        value={draft}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(error)}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" className={small} disabled={busy}>
          {t("notes.save")}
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
  const rename = useRenameNote(workspaceId);
  const remove = useRemoveNote(workspaceId);
  const [mode, setMode] = useState<Mode>("view");
  const [draft, setDraft] = useState(note.body);
  const startEdit = () => {
    setDraft(note.body);
    setMode("edit");
  };
  const submitRename = async (to: string): Promise<boolean> => {
    try {
      await rename.mutateAsync({ from: note.path, to });
      onOpen(to);
      return true;
    } catch {
      return false;
    }
  };
  return (
    <article className="flex flex-col gap-3 p-4">
      <header>
        <h2 className="text-xl font-bold">{note.title}</h2>
        <Byline note={note} />
      </header>
      {mode === "view" ? (
        <ViewActions
          onEdit={startEdit}
          onRename={() => setMode("rename")}
          onDelete={() => setMode("delete")}
        />
      ) : null}
      {mode === "rename" ? (
        <RenameForm
          initial={note.path}
          busy={rename.isPending}
          error={rename.error}
          onSubmit={submitRename}
          onCancel={() => setMode("view")}
        />
      ) : null}
      {mode === "delete" ? (
        <DeleteConfirm
          busy={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(note.path, { onSuccess: onRemoved })}
          onCancel={() => setMode("view")}
        />
      ) : null}
      {mode === "edit" ? (
        <Editor
          draft={draft}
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
