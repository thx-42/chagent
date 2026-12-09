import type { Canvas } from "@chagent/shared";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMembers } from "../chat/mentions.tsx";
import { cn } from "../lib/cn.ts";
import { useAnchor } from "./ask-anchor.ts";
import { titleOfBoard } from "./canvas-nodes.ts";
import { Icon } from "./design-icons.tsx";
import { type DesignState, useAddComment } from "./design-queries.ts";
import { type Box, type Placement, placeBubble } from "./design-selection.ts";
import type { Previewable } from "./queries.ts";
import type { DesignEditor } from "./use-design-editor.ts";

const ideas = ["airy", "variants", "dark"] as const;
const bubble = { w: 340, h: 150 };

/** The bubble's field: who is asked, about what, and a few ideas. */
function AskForm({
  agent,
  subject,
  add,
  onSubmit,
  onClose,
}: {
  agent: string;
  subject: string | undefined;
  add: ReturnType<typeof useAddComment>;
  onSubmit: (text: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("artifacts");
  const [text, setText] = useState("");
  const label = t("design.askField", { agent });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() !== "") onSubmit(text.trim());
  };
  return (
    <form className="grid gap-2.5" onSubmit={submit}>
      <div className="flex min-w-0 items-center gap-2 text-[13px]">
        <b className="font-semibold">{agent}</b>
        {subject ? (
          <>
            <span className="t3">·</span>
            <span className="chip accent truncate">{subject}</span>
          </>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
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
          aria-label={t("design.send")}
          className="btn btn-accent size-8 flex-none p-0"
          disabled={add.isPending || text.trim() === ""}
        >
          <Icon name="send" size={16} />
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {ideas.map((idea) => (
          <button
            key={idea}
            type="button"
            className="chip"
            onClick={() => setText(t(`design.askIdeas.${idea}`))}
          >
            {t(`design.askIdeas.${idea}`)}
          </button>
        ))}
      </div>
      {add.error ? (
        <small role="alert" className="text-xs text-danger">
          {add.error.message}
        </small>
      ) : null}
    </form>
  );
}

/** Several picked elements: one frame around them all, with their count. */
function SelectionFrame({ at, count }: { at: Box; count: number }) {
  const { t } = useTranslation("artifacts");
  return (
    <div
      className="absolute border-[1.5px] border-accent"
      style={{ left: at.x, top: at.y, width: at.w, height: at.h }}
    >
      <span className="absolute bottom-full left-0 mb-1 whitespace-nowrap rounded-xs bg-accent-strong px-1.5 py-0.5 text-[11px] font-medium text-accent-ink">
        {t("design.picked", { count })}
      </span>
    </div>
  );
}

/** The bubble, under or over the picked elements with its tip, or centred. */
function Bubble({
  place,
  children,
}: {
  place: Placement | undefined;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "pop pointer-events-auto absolute rounded-md p-3",
        !place && "bottom-20 left-1/2 -translate-x-1/2",
      )}
      style={{
        width: `min(86vw, ${bubble.w}px)`,
        ...(place && { left: place.left, top: place.top }),
      }}
    >
      {place ? (
        <i
          className={cn(
            "absolute size-2.5 rotate-45 border-line-2 bg-surface",
            place.below
              ? "-top-[6px] border-t border-l"
              : "-bottom-[6px] border-r border-b",
          )}
          style={{ left: place.tip - 5 }}
        />
      ) : null}
      {children}
    </div>
  );
}

/** "Sent" shows for a moment after a question leaves. */
function useSent() {
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (!sent) return;
    const timer = setTimeout(() => setSent(false), 2500);
    return () => clearTimeout(timer);
  }, [sent]);
  return [sent, setSent] as const;
}

export type AskProps = {
  artifactId: string;
  authorMemberId: string | null;
  editor: DesignEditor;
  board: string;
  boardTitle: string;
  boardWidth: number | undefined;
  subject: string | undefined;
  open: boolean;
  onClose: () => void;
};

/**
 * "Ask the agent": a bubble with one field, under the picked elements and
 * following them on the canvas, or over the tools when nothing is picked.
 * What is written is a comment on the (first) picked element, or on the
 * board, the channel that wakes the agent in the design's conversation
 * (D-126).
 */
export function AskLayer(props: AskProps) {
  const { t } = useTranslation("artifacts");
  const { editor, board, open, onClose } = props;
  const add = useAddComment(props.artifactId);
  const members = useMembers();
  const agent =
    members.find((member) => member.id === props.authorMemberId)?.displayName ??
    t("design.agent");
  const [sent, setSent] = useSent();
  const picked = editor.picked;
  const box = editor.box?.board === board ? editor.box : undefined;
  const anchor = useAnchor(box, editor.frameOf(board), props.boardWidth);
  const place =
    anchor.at && anchor.view && picked
      ? placeBubble(anchor.at, anchor.view, bubble)
      : undefined;
  const ask = (text: string) =>
    add.mutate(
      {
        board: picked?.board ?? board,
        boardTitle: props.boardTitle,
        ...(picked && { element: { id: picked.id, scope: "one" } }),
        text,
      },
      {
        onSuccess: () => {
          setSent(true);
          onClose();
        },
      },
    );
  return (
    <div
      ref={anchor.stage}
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
    >
      {anchor.at && editor.picks.length > 1 ? (
        <SelectionFrame at={anchor.at} count={editor.picks.length} />
      ) : null}
      {sent ? (
        <small
          role="status"
          className="t3 absolute bottom-20 left-1/2 -translate-x-1/2 text-xs"
        >
          {t("design.askSent")}
        </small>
      ) : null}
      {open ? (
        <Bubble place={place}>
          <AskForm
            agent={agent}
            subject={props.subject}
            add={add}
            onSubmit={ask}
            onClose={onClose}
          />
        </Bubble>
      ) : null}
    </div>
  );
}

/**
 * The bubble's state and its element for the stage: it asks on the board
 * of what is picked, else the board shown alone, else the first.
 */
export function useAsk({
  view,
  canvas,
  editor,
  design,
  focused,
}: {
  view: Previewable;
  canvas: Canvas;
  editor: DesignEditor;
  design: DesignState | undefined;
  focused: string | undefined;
}) {
  const { t } = useTranslation("artifacts");
  const [asking, setAsking] = useState(false);
  const picked = editor.picked;
  const board = picked?.board ?? focused ?? canvas.boards[0]?.file;
  const name = picked
    ? (design?.layers[picked.board]?.find((layer) => layer.id === picked.id)
        ?.name ?? picked.tag)
    : undefined;
  return {
    asking,
    onAsk: () => setAsking(!asking),
    ask:
      board === undefined ? null : (
        <AskLayer
          artifactId={view.artifact.id}
          authorMemberId={view.artifact.authorMemberId ?? null}
          editor={editor}
          board={board}
          boardTitle={titleOfBoard(canvas)(board)}
          boardWidth={canvas.boards.find((each) => each.file === board)?.w}
          subject={
            editor.picks.length > 1
              ? t("design.picked", { count: editor.picks.length })
              : name
          }
          open={asking}
          onClose={() => setAsking(false)}
        />
      ),
  };
}
