import type { ArtifactSummary, Locale } from "@chagent/shared";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { readFiles } from "./artifact-store.ts";
import { countGroup, describeElement, groupOf } from "./design-dom.ts";

export type CommentTarget = {
  board: string;
  boardTitle: string;
  text: string;
  x?: number | undefined;
  y?: number | undefined;
  element?: { id: number; scope: "all" | "one" } | undefined;
};

/**
 * What the agent reads of a comment (D-126): the whole board, a point, one
 * element as its source shows it, or every element of its style group.
 */
export function commentText(
  db: Database,
  found: ArtifactSummary,
  locale: Locale,
  input: CommentTarget,
): { bodyMd: string; group: string | undefined } {
  const common = {
    board: input.boardTitle,
    title: found.title,
    slug: found.slug,
    version: found.version,
    text: input.text,
  };
  if (input.element === undefined) {
    const key =
      input.x === undefined
        ? "artifacts:chat.commentPlan"
        : "artifacts:chat.comment";
    const bodyMd = translate(locale, key, {
      ...common,
      x: input.x ?? 0,
      y: input.y ?? 0,
    });
    return { bodyMd, group: undefined };
  }
  const files = readFiles(db, found.id, found.version);
  const html = files.find((file) => file.path === input.board)?.content ?? "";
  const element = describeElement(html, input.element.id);
  if (element === undefined) {
    throw new AppError("ARTIFACT_NO_ELEMENT", "artifacts:errors.noElement", {
      params: { id: input.element.id },
    });
  }
  const group = groupOf(html, input.element.id);
  if (group === undefined || input.element.scope === "one") {
    const bodyMd = translate(locale, "artifacts:chat.commentElement", {
      ...common,
      element,
    });
    return { bodyMd, group };
  }
  const pages = files.filter((file) => file.path.endsWith(".html"));
  const count = countGroup(
    pages.map((file) => file.content),
    group,
  );
  const bodyMd = translate(locale, "artifacts:chat.commentGroup", {
    ...common,
    element,
    group,
    count,
  });
  return { bodyMd, group };
}
