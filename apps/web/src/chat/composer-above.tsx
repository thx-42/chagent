import type { ChoicesCard } from "@chagent/shared";
import type { ReactNode } from "react";
import { Attachments } from "./attachments.tsx";
import { ChoicePicker } from "./choice-picker.tsx";
import { ComposerChips } from "./composer-chips.tsx";
import { SkipHint } from "./skip-hint.tsx";
import type { useDraft } from "./use-draft.ts";

/** Above the field: what explains the draft and what arrives with it. */
export function ComposerAbove({
  draft,
  approval,
  choices,
  skip,
  panel,
}: {
  draft: ReturnType<typeof useDraft>;
  approval: ReactNode;
  choices: ChoicesCard | undefined;
  skip: (() => Promise<void>) | undefined;
  panel: ReactNode;
}) {
  return (
    <>
      {draft.error === undefined ? null : (
        <p role="alert" className="text-xs text-danger">
          {draft.error}
        </p>
      )}
      {approval}
      {skip === undefined || approval ? null : <SkipHint onSkip={skip} />}
      {choices === undefined || approval ? null : (
        <ChoicePicker
          card={choices}
          picked={draft.picked}
          onPick={draft.setTicked}
        />
      )}
      <ComposerChips chips={draft.chips} onRemove={draft.removeChip} />
      <Attachments files={draft.files.attached} onRemove={draft.files.remove} />
      {panel}
    </>
  );
}
