import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import type { Pin } from "./board-node.tsx";
import { useAddComment } from "./design-queries.ts";

/** What the human says about a point of a board, sent to the agent. */
export function CommentBubble({
  artifactId,
  pin,
  boardTitle,
  onDone,
}: {
  artifactId: string;
  pin: Pin;
  boardTitle: string;
  onDone: () => void;
}) {
  const { t } = useTranslation("artifacts");
  const add = useAddComment(artifactId);
  const [text, setText] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() === "") return;
        add.mutate(
          { ...pin, boardTitle, text: text.trim() },
          { onSuccess: onDone },
        );
      }}
      className="absolute top-3 left-3 z-10 grid w-[min(86vw,280px)] gap-2 rounded-sm border border-ink bg-surface p-3 text-sm shadow-soft"
    >
      <b>
        {pin.x === undefined
          ? t("editor.onBoard", { board: boardTitle })
          : t("design.on", { board: boardTitle })}
      </b>
      <textarea
        // biome-ignore lint/a11y/noAutofocus: the bubble opens on the human's click, to be written in.
        autoFocus
        rows={3}
        value={text}
        maxLength={2000}
        aria-label={t("design.comment")}
        onChange={(event) => setText(event.target.value)}
        className="rounded-sm border border-line bg-sunken p-2 text-sm"
      />
      <small className="text-xs text-muted">{t("design.sentTo")}</small>
      {add.error ? (
        <small className="text-xs text-danger">{add.error.message}</small>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t("design.cancel")}
        </Button>
        <Button type="submit" disabled={add.isPending || text.trim() === ""}>
          {t("design.send")}
        </Button>
      </div>
    </form>
  );
}
