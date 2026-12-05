import { notePathSchema } from "@chagent/shared";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";

const small = "min-h-0 px-2 py-1 text-xs";

/** The little form behind « Nouvelle note ». */
export function NewNoteForm({
  busy,
  error,
  initialPath = "",
  onCreate,
  onCancel,
}: {
  busy: boolean;
  error: unknown;
  initialPath?: string;
  onCreate: (path: string) => Promise<boolean>;
  onCancel: () => void;
}) {
  const { t } = useTranslation("rooms");
  const [path, setPath] = useState(initialPath);
  const [invalid, setInvalid] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = notePathSchema.safeParse(path);
    if (!parsed.success) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    await onCreate(parsed.data);
  };
  return (
    <form className="flex flex-col gap-2" onSubmit={submit}>
      <label className="flex flex-col gap-1 text-xs">
        {t("notes.newPath")}
        <input
          className={`${fieldClass} text-sm`}
          value={path}
          placeholder={t("notes.newPathPlaceholder")}
          onChange={(event) => setPath(event.target.value)}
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
        <Button type="submit" className={small} disabled={busy}>
          {t("notes.create")}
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

/** Shown when a wikilink points at a note that does not exist yet. */
export function MissingNotePrompt({
  target,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  target: string;
  busy: boolean;
  error: unknown;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <div
      role="status"
      className="flex flex-none flex-col gap-2 border-b border-line bg-accent-soft px-4 py-3 text-sm"
    >
      <p>{t("notes.missingNote", { target })}</p>
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(error)}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button className={small} disabled={busy} onClick={onConfirm}>
          {t("notes.createIt")}
        </Button>
        <Button variant="secondary" className={small} onClick={onCancel}>
          {t("notes.cancel")}
        </Button>
      </div>
    </div>
  );
}
