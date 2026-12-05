import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { MarkdownEditor } from "./markdown-editor.tsx";

const small = "min-h-0 px-3 py-1 text-sm";

/** A note being written, then saved or left as it was. */
export function NoteEditor({
  draft,
  preview,
  busy,
  error,
  onChange,
  onSave,
  onCancel,
}: {
  draft: string;
  preview: (body: string) => ReactNode;
  busy: boolean;
  error: unknown;
  onChange: (body: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <form
      className="flex flex-1 flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <MarkdownEditor
        label={t("notes.bodyLabel")}
        value={draft}
        onChange={onChange}
        preview={preview}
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
