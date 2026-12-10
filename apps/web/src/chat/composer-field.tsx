import type { KeyboardEvent, RefObject } from "react";
import type { useDraft } from "./use-draft.ts";

/** What is typed. */
export function ComposerField({
  field,
  draft,
  setCaret,
  onKeyDown,
  attach,
  label,
  placeholder,
}: {
  field: RefObject<HTMLTextAreaElement | null>;
  draft: ReturnType<typeof useDraft>;
  setCaret: (at: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  attach: (files: File[]) => void;
  label: string;
  placeholder: string;
}) {
  return (
    <textarea
      rows={1}
      value={draft.text}
      ref={field}
      onChange={(event) => {
        draft.setText(event.target.value);
        setCaret(event.target.selectionStart);
      }}
      onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
      onKeyDown={onKeyDown}
      onPaste={(event) => attach([...event.clipboardData.files])}
      aria-label={label}
      placeholder={placeholder}
      className="block max-h-60 min-h-[26px] w-full resize-none bg-transparent px-1.5 pb-2 text-[14.5px] leading-normal text-ink outline-none placeholder:text-ink-3"
    />
  );
}
