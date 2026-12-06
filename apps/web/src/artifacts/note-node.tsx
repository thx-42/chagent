import type { Node, NodeProps } from "@xyflow/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

export type NoteData = {
  text: string;
  editable: boolean;
  onText: (id: string, text: string) => void;
  onRemove: (id: string) => void;
};
export type NoteNode = Node<NoteData, "note">;

/** A note a human pins on the canvas, beside the boards (D-126). */
export function NoteView({ id, data }: NodeProps<NoteNode>) {
  const { t } = useTranslation("artifacts");
  const [text, setText] = useState(data.text);
  return (
    <div className="group relative w-52 bg-[#fde9a8] p-2 text-sm text-[#1c1a16] shadow-soft">
      <textarea
        value={text}
        rows={4}
        maxLength={1000}
        readOnly={!data.editable}
        aria-label={t("editor.note")}
        placeholder={t("editor.notePlaceholder")}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          if (text !== data.text) data.onText(id, text);
        }}
        className="nodrag w-full resize-none bg-transparent outline-none placeholder:text-[#615b50]"
      />
      {data.editable ? (
        <button
          type="button"
          aria-label={t("editor.removeNote")}
          onClick={() => data.onRemove(id)}
          className="absolute top-0 right-0 hidden min-h-6 px-1.5 text-xs group-hover:block"
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
