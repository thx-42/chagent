import type { ProjectSession } from "@chagent/shared";
import { requireMember } from "../api/session.ts";
import { addComment, updateCard } from "../board/board-cards.ts";
import { columnsOf, requireColumn } from "../board/board-columns.ts";
import { findCard } from "../board/board-read.ts";
import type { Database } from "../db/database.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";

/** The card a session is opened for must be one of the workspace's (D-179). */
export function requireSessionCard(
  db: Database,
  workspaceId: string,
  cardId: string,
): void {
  findCard(db, workspaceId, cardId);
}

/** The card says a session started for it, in the words of whoever started it. */
export function noteSessionOpened(
  db: Database,
  input: {
    workspaceId: string;
    memberId: string;
    cardId: string;
    title: string;
  },
): void {
  addComment(
    db,
    input.workspaceId,
    input.memberId,
    input.cardId,
    translate(
      workspaceLocale(db, input.workspaceId),
      "projects:cards.sessionOpened",
      {
        title: input.title,
      },
    ),
  );
}

/**
 * A merged session finishes its card: it moves to the last column of its
 * board, where a board puts what is done, and says so (D-179). A card already
 * there, archived, or gone is left alone.
 */
export function finishSessionCard(
  db: Database,
  input: { workspaceId: string; userId: string; session: ProjectSession },
): void {
  const { workspaceId, session } = input;
  if (session.cardId === null) return;
  const card = findCard(db, workspaceId, session.cardId);
  if (card.archivedAt !== null) return;
  const last = columnsOf(
    db,
    requireColumn(db, workspaceId, card.columnId).boardId,
  ).at(-1);
  if (last === undefined || last.id === card.columnId) return;
  const by = requireMember(db, input.userId, workspaceId).id;
  updateCard(db, workspaceId, by, card.id, {
    move: { columnId: last.id, index: 0 },
  });
  addComment(
    db,
    workspaceId,
    by,
    card.id,
    translate(
      workspaceLocale(db, workspaceId),
      "projects:cards.sessionMerged",
      {
        title: session.title,
      },
    ),
  );
}
