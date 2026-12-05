// The "send a message" node: as the agent, in a private conversation or a room.
import { and, eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { createSignedInApp } from "../../api/testing.ts";
import { newId } from "../../db/id.ts";
import { channel, message, thread } from "../../db/schema.ts";
import { sequenceModel } from "../../runs/testing.ts";
import { workspaceWithMoka } from "../testing.ts";
import { fillTemplate } from "../workflow-graph.ts";
import { runMessageNode } from "./message-node.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

type Destination =
  | { kind: "dm"; human: string }
  | { kind: "room"; roomId: string };

async function setUp() {
  const script = sequenceModel([{ text: "Salut." }]);
  server = await createSignedInApp({ modelFactory: () => script.model });
  const { ws } = await workspaceWithMoka(server);
  const notified: string[] = [];
  const send = (destination: Destination, text: string) =>
    runMessageNode(
      { db: server.db, notify: (id) => notified.push(id) },
      {
        node: {
          id: "tell",
          type: "message",
          config: { agent: "moka", destination, text },
        },
        workspaceId: ws,
        workflowRunId: "r",
        values: new Map(),
        fill: (text) =>
          fillTemplate(text, new Map([["review", { reply: "Disque à 91 %" }]])),
        parents: [],
        signal: new AbortController().signal,
      },
    );
  return { ws, send, notified };
}

const bodyOf = (id: string | undefined) =>
  server.db
    .select({ body: message.bodyMd })
    .from(message)
    .where(eq(message.id, id ?? ""))
    .get()?.body;

function room(ws: string, restricted: boolean): string {
  const id = newId();
  server.db
    .insert(channel)
    .values({ id, workspaceId: ws, kind: "room", name: "ops", restricted })
    .run();
  server.db
    .insert(thread)
    .values({
      id: newId(),
      channelId: id,
      title: "ops",
      isMain: true,
      createdByMemberId: "x",
      createdAt: new Date(),
    })
    .run();
  return id;
}

test("posts the filled text as the agent, privately or in a room", async () => {
  const { ws, send, notified } = await setUp();
  const dm = await send({ kind: "dm", human: "teo" }, "{{ review.reply }}");
  expect(bodyOf(dm.output.message_id)).toBe("Disque à 91 %");
  const open = room(ws, false);
  const inRoom = await send(
    { kind: "room", roomId: open },
    "Alerte : {{ review.reply }}",
  );
  expect(bodyOf(inRoom.output.message_id)).toBe("Alerte : Disque à 91 %");
  const main = server.db
    .select({ id: thread.id })
    .from(thread)
    .where(and(eq(thread.channelId, open), eq(thread.isMain, true)))
    .get();
  expect(inRoom.output.thread_id).toBe(main?.id);
  expect(notified).toEqual([ws, ws]);
});

test("stays silent on an empty text and refuses a room the agent is not in", async () => {
  const { ws, send } = await setUp();
  const empty = await send({ kind: "dm", human: "teo" }, "  ");
  expect(empty.status).toBe("stop");
  const closed = room(ws, true);
  await expect(
    send({ kind: "room", roomId: closed }, "x"),
  ).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  await expect(
    send({ kind: "dm", human: "personne" }, "x"),
  ).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
});
