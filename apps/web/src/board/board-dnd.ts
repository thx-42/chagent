import type { Board, BoardCard } from "@chagent/shared";
import {
  type CollisionDetection,
  closestCenter,
  pointerWithin,
} from "@dnd-kit/core";

function cardsOf(board: Board, columnId: string, exceptId?: string) {
  return board.cards.filter(
    (card) => card.columnId === columnId && card.id !== exceptId,
  );
}

/** Where a dragged card lands, counted among the other cards of its column. */
export function dropOf(
  board: Board,
  cardId: string,
  overId: string,
): { columnId: string; index: number } | undefined {
  const card = board.cards.find((entry) => entry.id === cardId);
  if (!card) return undefined;
  const overCard = board.cards.find((entry) => entry.id === overId);
  if (overCard) {
    if (overCard.id === cardId) return undefined;
    const index = board.cards
      .filter((entry) => entry.columnId === overCard.columnId)
      .findIndex((entry) => entry.id === overCard.id);
    return { columnId: overCard.columnId, index };
  }
  const column = board.columns.find((entry) => entry.id === overId);
  if (!column) return undefined;
  const others = cardsOf(board, column.id, cardId);
  return { columnId: column.id, index: others.length };
}

/** A column's new place, counted among the other columns. */
export function columnDropOf(
  board: Board,
  columnId: string,
  overColumnId: string,
): number | undefined {
  if (columnId === overColumnId) return undefined;
  if (!board.columns.some((column) => column.id === columnId)) return undefined;
  const index = board.columns.findIndex((column) => column.id === overColumnId);
  return index < 0 ? undefined : index;
}

/** The board as it will look once the card has dropped. */
export function applyCardDrop(
  board: Board,
  cardId: string,
  drop: { columnId: string; index: number },
): Board {
  const card = board.cards.find((entry) => entry.id === cardId);
  if (!card) return board;
  const moved = { ...card, columnId: drop.columnId };
  const cards: BoardCard[] = [];
  for (const column of board.columns) {
    const entries = cardsOf(board, column.id, cardId);
    if (column.id === drop.columnId) entries.splice(drop.index, 0, moved);
    cards.push(...entries);
  }
  return { ...board, cards };
}

/** The board as it will look once the column has dropped. */
export function applyColumnDrop(
  board: Board,
  columnId: string,
  index: number,
): Board {
  const column = board.columns.find((entry) => entry.id === columnId);
  if (!column) return board;
  const columns = board.columns.filter((entry) => entry.id !== columnId);
  columns.splice(index, 0, column);
  return {
    ...board,
    columns,
    cards: columns.flatMap((entry) => cardsOf(board, entry.id)),
  };
}

/** Cards win over columns under the pointer; columns alone when reordering. */
export function boardCollisionDetection(board: Board): CollisionDetection {
  return (args) => {
    const activeId = String(args.active.id);
    const draggingCard = board.cards.some((card) => card.id === activeId);
    const containers = args.droppableContainers.filter((container) => {
      const id = String(container.id);
      if (!draggingCard) {
        return (
          id !== activeId && board.columns.some((column) => column.id === id)
        );
      }
      return (
        board.cards.some((card) => card.id === id) ||
        board.columns.some((column) => column.id === id)
      );
    });
    const hits = pointerWithin({ ...args, droppableContainers: containers });
    if (draggingCard) {
      const cardHit = hits.find((hit) =>
        board.cards.some((card) => card.id === String(hit.id)),
      );
      if (cardHit) return [cardHit];
    }
    if (hits.length > 0) return hits;
    return closestCenter({ ...args, droppableContainers: containers });
  };
}
