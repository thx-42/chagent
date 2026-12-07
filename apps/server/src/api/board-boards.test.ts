// The board list's HTTP routes: several boards, their removal and the card index (D-133).
import {
  boardSchema,
  boardsSchema,
  cardDetailSchema,
  cardIndexSchema,
} from "@chagent/shared";
import { afterEach, expect, test } from "vitest";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

async function setUp() {
  server = await createSignedInApp();
  const { ws } = await workspaceWithMoka(server);
  const base = `/api/workspaces/${ws}`;
  const send = (path: string, method: string, body?: unknown) =>
    server.browser.get(`${base}${path}`, {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
    });
  const boards = async () =>
    boardsSchema.parse(await (await send("/boards", "GET")).json());
  const firstBoard = async () => {
    const [board] = (await boards()).boards;
    if (!board) throw new Error("missing default board");
    return board;
  };
  const openBoard = async (id: string) =>
    boardSchema.parse(await (await send(`/boards/${id}`, "GET")).json());
  const newBoard = async (name: string) => {
    const list = boardsSchema.parse(
      await (await send("/boards", "POST", { name })).json(),
    );
    const created = list.boards.at(-1);
    if (!created) throw new Error("missing created board");
    return created;
  };
  return { send, boards, firstBoard, openBoard, newBoard };
}

test("a second board comes last with its own four columns", async () => {
  const { boards, newBoard, openBoard } = await setUp();
  const project = await newBoard("Projet B");
  expect((await boards()).boards.map((board) => board.name)).toEqual([
    "Général",
    "Projet B",
  ]);
  const board = await openBoard(project.id);
  expect(board.name).toBe("Projet B");
  expect(board.columns.map((column) => column.name)).toEqual([
    "À faire",
    "En cours",
    "À tester",
    "Fait",
  ]);
});

test("the last board stays; deleting another removes its cards", async () => {
  const { send, firstBoard, newBoard, openBoard } = await setUp();
  const general = await firstBoard();
  expect((await send(`/boards/${general.id}`, "DELETE")).status).toBe(400);
  const project = await newBoard("Projet B");
  const board = await openBoard(project.id);
  const card = cardDetailSchema.parse(
    await (
      await send("/board/cards", "POST", {
        columnId: board.columns[0]?.id ?? "",
        title: "Perdue",
      })
    ).json(),
  );
  const deleted = await send(`/boards/${project.id}`, "DELETE");
  expect(deleted.status).toBe(200);
  expect(
    boardsSchema.parse(await deleted.json()).boards.map((one) => one.name),
  ).toEqual(["Général"]);
  expect((await send(`/board/cards/${card.id}`, "GET")).status).toBe(404);
});

test("a card cannot move to a column of another board", async () => {
  const { send, firstBoard, newBoard, openBoard } = await setUp();
  const general = await openBoard((await firstBoard()).id);
  const project = await openBoard((await newBoard("Projet B")).id);
  const card = cardDetailSchema.parse(
    await (
      await send("/board/cards", "POST", {
        columnId: general.columns[0]?.id ?? "",
        title: "Reste",
      })
    ).json(),
  );
  const refused = await send(`/board/cards/${card.id}`, "PATCH", {
    move: { columnId: project.columns[0]?.id ?? "", index: 0 },
  });
  expect(refused.status).toBe(400);
  expect((await refused.json()) as { code: string }).toMatchObject({
    code: "INVALID_REQUEST",
  });
});

test("the card index lists active cards with their board and column", async () => {
  const { send, firstBoard, newBoard, openBoard } = await setUp();
  const general = await openBoard((await firstBoard()).id);
  const project = await openBoard((await newBoard("Projet B")).id);
  const first = cardDetailSchema.parse(
    await (
      await send("/board/cards", "POST", {
        columnId: general.columns[0]?.id ?? "",
        title: "A",
      })
    ).json(),
  );
  const second = cardDetailSchema.parse(
    await (
      await send("/board/cards", "POST", {
        columnId: project.columns[1]?.id ?? "",
        title: "B",
      })
    ).json(),
  );
  const index = cardIndexSchema.parse(
    await (await send("/cards", "GET")).json(),
  );
  expect(index.cards).toEqual([
    {
      id: first.id,
      title: "A",
      boardId: general.id,
      boardName: "Général",
      columnName: "À faire",
    },
    {
      id: second.id,
      title: "B",
      boardId: project.id,
      boardName: "Projet B",
      columnName: "En cours",
    },
  ]);
});
