import { useTranslation } from "react-i18next";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";

const small = "min-h-0 px-2 py-1 text-xs";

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
