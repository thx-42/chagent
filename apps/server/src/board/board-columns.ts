import type {
  BoardColumn,
  CreateColumn,
  DeleteColumn,
  Locale,
  UpdateColumn,
} from "@chagent/shared";
import { and, asc, desc, eq } from "drizzle-orm";
import { generateKeyBetween } from "fractional-indexing";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { board, boardCard, boardColumn } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";

type ColumnRow = typeof boardColumn.$inferSelect;

/** The board's columns as rows, in order. */
function columnRows(db: Database, boardId: string): ColumnRow[] {
  return db
    .select()
    .from(boardColumn)
    .where(eq(boardColumn.boardId, boardId))
    .orderBy(asc(boardColumn.position), asc(boardColumn.id))
    .all();
}

/** The workspace's board, or NOT_FOUND: another workspace owns it. */
function requireBoardRow(
  db: Database,
  workspaceId: string,
  boardId: string,
): void {
  const row = db
    .select({ id: board.id })
    .from(board)
    .where(and(eq(board.id, boardId), eq(board.workspaceId, workspaceId)))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "api:errors.notFound");
}

/** The four columns a new board starts with, written in its language. */
function defaultColumns(locale: Locale) {
  return [
    {
      name: translate(locale, "api:board.columns.todo.name"),
      description: translate(locale, "api:board.columns.todo.description"),
    },
    {
      name: translate(locale, "api:board.columns.doing.name"),
      description: translate(locale, "api:board.columns.doing.description"),
    },
    {
      name: translate(locale, "api:board.columns.testing.name"),
      description: translate(locale, "api:board.columns.testing.description"),
    },
    {
      name: translate(locale, "api:board.columns.done.name"),
      description: translate(locale, "api:board.columns.done.description"),
    },
  ];
}

export function ensureColumns(
  db: Database,
  workspaceId: string,
  boardId: string,
): void {
  if (columnRows(db, boardId).length > 0) return;
  const columns = defaultColumns(workspaceLocale(db, workspaceId));
  db.transaction(() => {
    let position: string | null = null;
    for (const column of columns) {
      position = generateKeyBetween(position, null);
      db.insert(boardColumn)
        .values({
          id: newId(),
          workspaceId,
          boardId,
          name: column.name,
          description: column.description,
          position,
          createdAt: new Date(),
        })
        .run();
    }
  });
}

export function columnsOf(db: Database, boardId: string): BoardColumn[] {
  return columnRows(db, boardId).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
  }));
}

/** A column of this workspace, or NOT_FOUND: another workspace owns it. */
export function requireColumn(
  db: Database,
  workspaceId: string,
  columnId: string,
): ColumnRow {
  const row = db
    .select()
    .from(boardColumn)
    .where(
      and(
        eq(boardColumn.id, columnId),
        eq(boardColumn.workspaceId, workspaceId),
      ),
    )
    .get();
  if (!row) throw new AppError("NOT_FOUND", "api:errors.notFound");
  return row;
}

export function createColumn(
  db: Database,
  workspaceId: string,
  boardId: string,
  input: CreateColumn,
): string {
  requireBoardRow(db, workspaceId, boardId);
  const last =
    db
      .select({ position: boardColumn.position })
      .from(boardColumn)
      .where(eq(boardColumn.boardId, boardId))
      .orderBy(desc(boardColumn.position))
      .limit(1)
      .get()?.position ?? null;
  const id = newId();
  db.insert(boardColumn)
    .values({
      id,
      workspaceId,
      boardId,
      name: input.name,
      description: input.description,
      position: generateKeyBetween(last, null),
      createdAt: new Date(),
    })
    .run();
  return id;
}

export function updateColumn(
  db: Database,
  workspaceId: string,
  columnId: string,
  input: UpdateColumn,
): void {
  const target = requireColumn(db, workspaceId, columnId);
  const position =
    input.index === undefined
      ? undefined
      : positionAt(db, target.boardId, columnId, input.index);
  if (
    input.name === undefined &&
    input.description === undefined &&
    position === undefined
  ) {
    return;
  }
  db.update(boardColumn)
    .set({
      ...(input.name !== undefined && { name: input.name }),
      ...(input.description !== undefined && {
        description: input.description,
      }),
      ...(position !== undefined && { position }),
    })
    .where(eq(boardColumn.id, target.id))
    .run();
}

/** The key that places a column at `index` among the others of its board. */
function positionAt(
  db: Database,
  boardId: string,
  columnId: string,
  index: number,
): string {
  const others = columnRows(db, boardId).filter((row) => row.id !== columnId);
  const at = Math.min(index, others.length);
  return generateKeyBetween(
    others[at - 1]?.position ?? null,
    others[at]?.position ?? null,
  );
}

export function deleteColumn(
  db: Database,
  workspaceId: string,
  columnId: string,
  input: DeleteColumn,
): void {
  const column = requireColumn(db, workspaceId, columnId);
  const columns = columnRows(db, column.boardId);
  if (columns.length <= 1) {
    throw new AppError("INVALID_REQUEST", "api:errors.boardLastColumn");
  }
  const cards = db
    .select()
    .from(boardCard)
    .where(eq(boardCard.columnId, columnId))
    .orderBy(asc(boardCard.position), asc(boardCard.id))
    .all();
  const target =
    cards.length === 0
      ? undefined
      : movableTarget(
          db,
          workspaceId,
          column.boardId,
          columnId,
          input.moveCardsTo,
        );
  db.transaction(() => {
    if (target) moveCards(db, cards, target.id);
    db.delete(boardColumn).where(eq(boardColumn.id, columnId)).run();
  });
}

const columnNotEmpty = () =>
  new AppError("COLUMN_NOT_EMPTY", "api:errors.boardColumnNotEmpty");

function movableTarget(
  db: Database,
  workspaceId: string,
  boardId: string,
  columnId: string,
  moveCardsTo: string | undefined,
): ColumnRow {
  if (moveCardsTo === undefined) throw columnNotEmpty();
  const row = db
    .select()
    .from(boardColumn)
    .where(
      and(
        eq(boardColumn.id, moveCardsTo),
        eq(boardColumn.workspaceId, workspaceId),
      ),
    )
    .get();
  if (!row || row.id === columnId || row.boardId !== boardId) {
    throw columnNotEmpty();
  }
  return row;
}

/** Appends the cards to the target column, in their current order. */
function moveCards(
  db: Database,
  cards: (typeof boardCard.$inferSelect)[],
  targetId: string,
): void {
  let cursor =
    db
      .select({ position: boardCard.position })
      .from(boardCard)
      .where(eq(boardCard.columnId, targetId))
      .orderBy(desc(boardCard.position))
      .limit(1)
      .get()?.position ?? null;
  const now = new Date();
  for (const card of cards) {
    const position = generateKeyBetween(cursor, null);
    db.update(boardCard)
      .set({ columnId: targetId, position, updatedAt: now })
      .where(eq(boardCard.id, card.id))
      .run();
    cursor = position;
  }
}
