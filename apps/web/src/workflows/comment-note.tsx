import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { useAnnotationActions } from "./annotation-actions.tsx";

/** A post-it on the canvas: read-only until double-clicked, then a text field. */
export function CommentNote({
  id,
  text,
  author,
}: {
  id: string;
  text: string;
  author?: string | undefined;
}) {
  const { t } = useTranslation("workflows");
  const actions = useAnnotationActions();
  const editing = actions?.editingCommentId === id;
  const [value, setValue] = useState(text);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) return;
    setValue(text);
    input.current?.focus();
  }, [editing, text]);

  function start(event: { stopPropagation: () => void }): void {
    if (actions === undefined) return;
    event.stopPropagation();
    actions.startCommentEdit(id);
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.currentTarget.blur();
    }
  }

  return (
    <aside
      className={cn("workflow-comment", editing && "workflow-comment-editing")}
      onDoubleClick={start}
    >
      <small>
        {author ? t("comment.meta", { author }) : t("comment.anonymous")}
      </small>
      {editing ? (
        <textarea
          ref={input}
          className="nodrag workflow-comment-input"
          aria-label={t("comment.placeholder")}
          placeholder={t("comment.placeholder")}
          maxLength={2000}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => actions?.commitComment(id, value)}
          onKeyDown={keyDown}
        />
      ) : (
        <p>{text}</p>
      )}
    </aside>
  );
}
