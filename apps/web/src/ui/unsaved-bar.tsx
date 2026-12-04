import { useBlocker } from "@tanstack/react-router";
import { useState } from "react";
import { cn } from "../lib/cn.ts";
import { Button } from "./button.tsx";

/**
 * As on Discord: a bar slides up when something is not saved yet, with
 * « Réinitialiser » and « Enregistrer ». Leaving is refused while it shows:
 * the bar flashes instead. `stays` says which moves keep the draft.
 */
export function UnsavedBar({
  dirty,
  saving,
  error,
  onReset,
  onSave,
  stays = () => false,
}: {
  dirty: boolean;
  saving: boolean;
  error?: string | undefined;
  onReset: () => void;
  onSave: () => void;
  stays?: (next: { pathname: string; search: unknown }) => boolean;
}) {
  const [nudges, setNudges] = useState(0);
  useBlocker({
    shouldBlockFn: ({ next }) => {
      if (!dirty || stays(next)) return false;
      setNudges((count) => count + 1);
      return true;
    },
    enableBeforeUnload: () => dirty,
  });
  if (!dirty) return null;
  const nudged = nudges > 0;
  return (
    <div className="pointer-events-none sticky bottom-4 z-20 mt-auto flex justify-center px-2 pt-6">
      <div
        key={nudges}
        role="status"
        className={cn(
          "pointer-events-auto flex w-full max-w-3xl flex-wrap items-center gap-3 rounded-sm border px-4 py-3 shadow-soft",
          nudged
            ? "animate-[nudge_300ms] border-danger bg-danger text-accent-ink"
            : "border-line bg-ink text-bg",
        )}
      >
        <p className="flex-1 text-sm font-semibold">
          {error ??
            (nudged
              ? "Attention, il reste des modifications non enregistrées !"
              : "Tu as des modifications non enregistrées.")}
        </p>
        <Button
          variant="ghost"
          className="text-inherit underline"
          onClick={onReset}
          disabled={saving}
        >
          Réinitialiser
        </Button>
        <Button onClick={onSave} disabled={saving}>
          {saving ? "Enregistrement…" : "Enregistrer les modifications"}
        </Button>
      </div>
    </div>
  );
}
