import type { Canvas } from "@chagent/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMembers } from "../chat/mentions.tsx";
import type { Picked } from "./design-bridge.ts";
import { useAddComment } from "./design-queries.ts";
import type { Previewable } from "./queries.ts";

/**
 * "Ask the agent": a bubble over the tools with one field. What is written
 * is a comment on the picked element (or on the board), the channel that
 * wakes the agent in the design's conversation (D-126).
 */
export function AskLayer({
  artifactId,
  authorMemberId,
  picked,
  board,
  boardTitle,
  open,
  onClose,
}: {
  artifactId: string;
  authorMemberId: string | null;
  picked: Picked | undefined;
  board: string;
  boardTitle: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation("artifacts");
  const add = useAddComment(artifactId);
  const members = useMembers();
  const agentName =
    members.find((member) => member.id === authorMemberId)?.displayName ??
    t("design.agent");
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (!sent) return;
    const timer = setTimeout(() => setSent(false), 2500);
    return () => clearTimeout(timer);
  }, [sent]);
  const label = t("design.askField", { agent: agentName });
  return (
    <>
      {sent ? (
        <small
          role="status"
          className="t3 absolute bottom-20 left-1/2 z-10 -translate-x-1/2 text-xs"
        >
          {t("design.askSent")}
        </small>
      ) : null}
      {open ? (
        <form
          className="pop absolute bottom-20 left-1/2 z-10 flex w-[min(86vw,380px)] -translate-x-1/2 items-center gap-2 rounded-md p-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim() === "") return;
            add.mutate(
              {
                board: picked?.board ?? board,
                boardTitle,
                ...(picked && { element: { id: picked.id, scope: "one" } }),
                text: text.trim(),
              },
              {
                onSuccess: () => {
                  setText("");
                  setSent(true);
                  onClose();
                },
              },
            );
          }}
        >
          <input
            // biome-ignore lint/a11y/noAutofocus: the bubble opens on the human's click, to be written in.
            autoFocus
            value={text}
            maxLength={2000}
            aria-label={label}
            placeholder={label}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") onClose();
            }}
            className="input h-8 min-w-0 flex-1"
          />
          <button
            type="submit"
            className="btn btn-accent btn-sm"
            disabled={add.isPending || text.trim() === ""}
          >
            {t("design.send")}
          </button>
          {add.error ? (
            <small
              role="alert"
              className="absolute -top-5 left-1 text-xs text-danger"
            >
              {add.error.message}
            </small>
          ) : null}
        </form>
      ) : null}
    </>
  );
}

/**
 * The bubble's state and its element for the stage: it asks on the board
 * of what is picked, else the board shown alone, else the first.
 */
export function useAsk({
  view,
  canvas,
  picked,
  focused,
  titleOf,
}: {
  view: Previewable;
  canvas: Canvas;
  picked: Picked | undefined;
  focused: string | undefined;
  titleOf: (file: string) => string;
}) {
  const [asking, setAsking] = useState(false);
  const board = picked?.board ?? focused ?? canvas.boards[0]?.file;
  return {
    asking,
    onAsk: () => setAsking(!asking),
    ask:
      board === undefined ? null : (
        <AskLayer
          artifactId={view.artifact.id}
          authorMemberId={view.artifact.authorMemberId ?? null}
          picked={picked}
          board={board}
          boardTitle={titleOf(board)}
          open={asking}
          onClose={() => setAsking(false)}
        />
      ),
  };
}
