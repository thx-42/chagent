import { type ReactNode, useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";

export const fieldClass =
  "min-h-[var(--touch)] w-full rounded-md border border-line bg-sunken px-3 text-md text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** A modal form, open as long as it is mounted. */
export function FormDialog({
  title,
  submitLabel,
  danger = false,
  canSubmit = true,
  wide = false,
  extra,
  state,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  submitLabel: string;
  danger?: boolean;
  canSubmit?: boolean;
  /** For forms with more than a name or two. */
  wide?: boolean;
  /** Another action of the form, at the left of its buttons. */
  extra?: ReactNode;
  state: { isPending: boolean; error: Error | null };
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation("rooms");
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (dialog.current?.open === false) dialog.current.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby={titleId}
      className={cn(
        "m-auto rounded-md border border-line bg-surface p-4 text-ink backdrop:bg-ink/30",
        wide ? "w-[min(92vw,640px)]" : "w-[min(90vw,360px)]",
      )}
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit && !state.isPending) onSubmit();
        }}
      >
        <h2 id={titleId} className="text-md font-semibold">
          {title}
        </h2>
        {children}
        <div className="flex justify-end gap-2">
          <span className="mr-auto">{extra}</span>
          <Button variant="secondary" onClick={onClose}>
            {t("form.cancel")}
          </Button>
          <Button
            type="submit"
            variant={danger ? "danger" : "primary"}
            disabled={state.isPending || !canSubmit}
          >
            {state.isPending ? t("form.pending") : submitLabel}
          </Button>
        </div>
        {state.error === null ? null : (
          <p role="alert" className="text-xs text-danger">
            {state.error.message}
          </p>
        )}
      </form>
    </dialog>
  );
}

/** A name being typed: a thread, a room or a category. */
export function NameField({
  label,
  value,
  onChange,
  maxLength = 64,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
}) {
  return (
    <input
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      maxLength={maxLength}
      autoComplete="off"
      className={fieldClass}
    />
  );
}
