import type { Canvas } from "@chagent/shared";
import { useReactFlow } from "@xyflow/react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import type { DesignComment } from "./design-queries.ts";

/** What a comment is about: a point, the board, an element or its style. */
function aboutOf(comment: DesignComment, t: TFunction<"artifacts">): string {
  if (comment.element === null) {
    return comment.x === null ? t("editor.wholeBoard") : t("editor.point");
  }
  return comment.scope === "all" && comment.groupName !== null
    ? t("editor.onStyle", { group: comment.groupName })
    : t("editor.onElement");
}

/** The boards, to go to one, and the pins, open then settled. */
export function DesignSide({
  canvas,
  comments,
  titleOf,
  onPlay,
}: {
  canvas: Canvas;
  comments: DesignComment[];
  titleOf: (file: string) => string;
  onPlay: (file: string) => void;
}) {
  const { t } = useTranslation("artifacts");
  const flow = useReactFlow();
  const first = canvas.boards[0];
  return (
    <aside className="hidden w-52 flex-none flex-col gap-3 overflow-y-auto border-l border-line bg-surface p-3 text-sm lg:flex">
      {first ? (
        <Button variant="secondary" onClick={() => onPlay(first.file)}>
          {t("design.prototype")}
        </Button>
      ) : null}
      <b>{t("design.boards")}</b>
      <ul className="grid gap-0.5">
        {canvas.boards.map((board) => (
          <li key={board.file}>
            <button
              type="button"
              onClick={() =>
                void flow.fitView({ nodes: [{ id: board.file }], padding: 0.2 })
              }
              className="flex w-full justify-between gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-sunken"
            >
              <span className="truncate">{board.title}</span>
              <small className="text-xs text-muted">
                {board.w} × {board.h}
              </small>
            </button>
          </li>
        ))}
      </ul>
      <b>{t("design.comments")}</b>
      {comments.length === 0 ? (
        <small className="text-xs text-muted">{t("design.noComments")}</small>
      ) : (
        comments.map((comment, index) => (
          <div
            key={comment.id}
            className={`grid gap-1 rounded-sm border border-line p-2 ${comment.settled ? "opacity-60" : ""}`}
          >
            <b className="text-xs">
              {comment.settled ? "✓" : index + 1} · {titleOf(comment.board)}
              {" · "}
              {aboutOf(comment, t)}
            </b>
            <span>{comment.text}</span>
            <small className="text-xs text-muted">
              {comment.settled
                ? t("design.settled")
                : t("design.open", { version: comment.version })}
            </small>
          </div>
        ))
      )}
    </aside>
  );
}
