import type { Canvas } from "@chagent/shared";
import { useReactFlow } from "@xyflow/react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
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
}: {
  canvas: Canvas;
  comments: DesignComment[];
  titleOf: (file: string) => string;
}) {
  const { t } = useTranslation("artifacts");
  const flow = useReactFlow();
  return (
    <div className="flex flex-col gap-3 p-3 text-sm">
      <b className="eyebrow">{t("design.boards")}</b>
      <ul className="grid gap-0.5">
        {canvas.boards.map((board) => (
          <li key={board.file}>
            <button
              type="button"
              onClick={() =>
                void flow.fitView({ nodes: [{ id: board.file }], padding: 0.2 })
              }
              className="flex w-full justify-between gap-2 row min-h-9 rounded-sm px-2 text-left"
            >
              <span className="truncate">{board.title}</span>
              <small className="t3 mono text-xs">
                {board.w} × {board.h}
              </small>
            </button>
          </li>
        ))}
      </ul>
      <b className="eyebrow">{t("design.comments")}</b>
      {comments.length === 0 ? (
        <small className="t3 text-xs">{t("design.noComments")}</small>
      ) : (
        comments.map((comment, index) => (
          <div
            key={comment.id}
            className={`grid gap-1 rounded-sm border border-line bg-surface p-2 ${comment.settled ? "opacity-60" : ""}`}
          >
            <b className="text-xs">
              {comment.settled ? "✓" : index + 1} · {titleOf(comment.board)}
              {" · "}
              {aboutOf(comment, t)}
            </b>
            <span>{comment.text}</span>
            <small className="t3 text-xs">
              {comment.settled
                ? t("design.settled")
                : t("design.open", { version: comment.version })}
            </small>
          </div>
        ))
      )}
    </div>
  );
}
