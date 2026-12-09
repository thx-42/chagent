// A # card in a message: only one of the workspace, read to the agent with its id (D-133).
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Database } from "../db/database.ts";
import { member, workspace } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { boardsOf, createBoard } from "./board-boards.ts";
import { addComment, createCard } from "./board-cards.ts";
import { readBoard } from "./board-read.ts";
import { cardsText, checkCards } from "./card-mention.ts";

let db: Database;
let cleanup: () => Promise<void>;

beforeEach(async () => {
  ({ db, cleanup } = await createTestDatabase());
  for (const id of ["ws", "other"]) {
    db.insert(workspace)
      .values({
        id,
        name: id,
        icon: "M",
        locale: "fr",
        timezone: "UTC",
        createdAt: new Date(),
      })
      .run();
  }
  db.insert(member)
    .values({ id: "m1", workspaceId: "ws", agentId: "agent-1", role: "member" })
    .run();
});
afterEach(() => cleanup());

function cardIn(workspaceId: string, boardName?: string): string {
  boardsOf(db, workspaceId);
  const boardId =
    boardName === undefined
      ? boardsOf(db, workspaceId)[0]?.id
      : createBoard(db, workspaceId, { name: boardName });
  const column = readBoard(db, workspaceId, boardId ?? "", false).columns[0];
  return createCard(db, workspaceId, "m1", {
    columnId: column?.id ?? "",
    title: "Préparer le TDAC",
    description: "- [ ] Réserver le vol",
  }).id;
}

test("a card of another workspace cannot be named", () => {
  const mine = cardIn("ws");
  expect(() => checkCards(db, { workspaceId: "ws" }, [mine])).not.toThrow();
  const theirs = cardIn("other");
  expect(() => checkCards(db, { workspaceId: "ws" }, [theirs])).toThrow(
    expect.objectContaining({ code: "MENTION_INVALID" }),
  );
});

test("the agent reads the card's place, id, description and comments", () => {
  const id = cardIn("ws", "Voyage");
  addComment(db, "ws", "m1", id, "Le vol part vendredi");
  const [text] = cardsText({ db, workspaceId: "ws" }, [id]);
  expect(text).toContain("« Préparer le TDAC »");
  expect(text).toContain(`id ${id}`);
  expect(text).toContain("tableau « Voyage », colonne « À faire »");
  expect(text).toContain("Réserver le vol");
  expect(text).toContain("Le vol part vendredi");
  expect(cardsText({ db, workspaceId: "ws" }, ["gone"])[0]).toMatch(
    /supprimée/,
  );
});
