import {
  boardSchema,
  boardsSchema,
  cardDetailSchema,
  projectSessionSchema,
} from "@chagent/shared";
import { isNotNull } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { member } from "../db/schema.ts";
import { type AgentSetup, startWithAgent } from "./project-agent-testing.ts";

let started: AgentSetup | undefined;

afterEach(async () => {
  await started?.cleanup();
  started = undefined;
});

test("a session opened from a card shows on it, and merging it moves the card to the board's last column", async () => {
  const { setup, base } = await startWithAgent("edit", [{ text: "Ok." }]);
  started = setup;
  await setup.sh("git add -A && git commit -qm départ --allow-empty");
  const { browser, db } = setup.server;
  const ws = `/api/workspaces/${setup.workspaceId}`;
  const { boards } = boardsSchema.parse(
    await (await browser.get(`${ws}/boards`)).json(),
  );
  const board = boardSchema.parse(
    await (await browser.get(`${ws}/boards/${boards[0]?.id}`)).json(),
  );
  const first = board.columns[0];
  const last = board.columns.at(-1);
  expect(first?.id).not.toBe(last?.id);
  const card = cardDetailSchema.parse(
    await (
      await browser.post(`${ws}/board/cards`, {
        columnId: first?.id,
        title: "Créneau barré",
      })
    ).json(),
  );

  const agentMemberId = db
    .select({ id: member.id })
    .from(member)
    .where(isNotNull(member.agentId))
    .get()?.id;
  const session = projectSessionSchema.parse(
    await (
      await browser.post(`${base}/sessions`, {
        agentMemberId,
        title: "Corriger le créneau",
        cardId: card.id,
      })
    ).json(),
  );
  expect(session.cardId).toBe(card.id);

  const open = cardDetailSchema.parse(
    await (await browser.get(`${ws}/board/cards/${card.id}`)).json(),
  );
  expect(open.sessions).toMatchObject([
    { id: session.id, state: "active", title: "Corriger le créneau" },
  ]);
  expect(open.activity.some((entry) => entry.kind === "comment")).toBe(true);
  expect(open.columnId).toBe(first?.id);

  const merged = await browser.post(`${base}/sessions/${session.id}/merge`, {
    dropBranch: true,
  });
  expect(merged.status).toBe(204);
  const done = cardDetailSchema.parse(
    await (await browser.get(`${ws}/board/cards/${card.id}`)).json(),
  );
  expect(done.columnId).toBe(last?.id);
  expect(done.sessions[0]?.state).toBe("merged");
  expect(done.activity.map((entry) => entry.kind)).toContain("moved");

  const unknown = await browser.post(`${base}/sessions`, {
    agentMemberId,
    title: "Autre",
    cardId: "nope",
  });
  expect(unknown.status).toBe(404);
});
