import {
  createAgentResponseSchema,
  roomUnreadSchema,
  sidebarSchema,
  workspaceSchema,
} from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import { postMessage } from "../chat/post-message.ts";
import { newId } from "../db/id.ts";
import { member, provider, run, thread } from "../db/schema.ts";
import { createSignedInApp } from "./testing.ts";

const minou = {
  handle: "minou",
  name: "Minou",
  description: "Assistant généraliste",
  appearance: { hue: 24, pattern: "stripes" },
  provider: "openrouter",
  model: "deepseek-v4.1-flash",
  body: "Tu es Minou.\n",
};

let server: Awaited<ReturnType<typeof createSignedInApp>>;
let workspaceId: string;
let agentId: string;
let roomId: string;
let userMemberId: string;
let agentMemberId: string;

beforeEach(async () => {
  server = await createSignedInApp();
  const response = await server.browser.post("/api/workspaces", {
    name: "Maison",
    icon: "M",
    locale: "fr",
    timezone: "Europe/Paris",
  });
  workspaceId = workspaceSchema.parse(await response.json()).id;
  server.db
    .insert(provider)
    .values({
      id: newId(),
      workspaceId,
      preset: "openrouter",
      name: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1",
      apiKeyRef: "{{vault:openrouter}}",
    })
    .run();
  const created = createAgentResponseSchema.parse(
    await (
      await server.browser.post(`/api/workspaces/${workspaceId}/agents`, minou)
    ).json(),
  );
  if (!created.channelId) throw new Error("agent sans salon");
  agentId = created.id;
  roomId = created.channelId;

  const members = server.db
    .select()
    .from(member)
    .where(eq(member.workspaceId, workspaceId))
    .all();
  const human = members.find((entry) => entry.userId);
  const bot = members.find((entry) => entry.agentId);
  if (!human || !bot) throw new Error("membres absents");
  userMemberId = human.id;
  agentMemberId = bot.id;
});

afterEach(async () => {
  await server.cleanup();
});

function mainThread() {
  const row = server.db
    .select({ id: thread.id })
    .from(thread)
    .where(and(eq(thread.channelId, roomId), eq(thread.isMain, true)))
    .get();
  if (!row) throw new Error("conversation absente");
  return row;
}

/** A run of the agent in a thread, with `count` messages posted on the way. */
function agentRun(threadId: string, status: "running" | "done", count: number) {
  const id = newId();
  server.db
    .insert(run)
    .values({
      id,
      threadId,
      agentMemberId,
      status,
      providerId: "p",
      model: "m",
      startedAt: new Date(),
    })
    .run();
  for (let step = 0; step < count; step++) {
    postMessage(server.db, {
      threadId,
      authorMemberId: agentMemberId,
      bodyMd: `Étape ${step}`,
      runId: id,
    });
  }
  return id;
}

async function mainRoom() {
  const response = await server.browser.get(
    `/api/workspaces/${workspaceId}/sidebar`,
  );
  const room = sidebarSchema
    .parse(await response.json())
    .rooms.find((entry) => entry.id === roomId);
  if (!room) throw new Error("salon absent");
  return room;
}

test("a run counts for one unread once it is over, and shows as working before", async () => {
  const main = mainThread().id;
  const id = agentRun(main, "running", 2);
  expect(await mainRoom()).toMatchObject({
    unread: 0,
    working: [agentMemberId],
  });
  server.db.update(run).set({ status: "done" }).where(eq(run.id, id)).run();
  expect(await mainRoom()).toMatchObject({ unread: 1, working: [] });
  agentRun(main, "done", 3);
  expect((await mainRoom()).unread).toBe(2);
});

test("a muted room has no unread in the workspace total", async () => {
  agentRun(mainThread().id, "done", 1);
  const total = async () =>
    roomUnreadSchema.parse(
      await (await server.browser.get("/api/me/room-unread")).json(),
    ).workspaces[workspaceId];
  expect(await total()).toBe(1);
  const mute = (muted: boolean) =>
    server.browser.post(`/api/channels/${roomId}/mute`, { muted });
  expect((await mute(true)).status).toBe(204);
  expect(await total()).toBe(0);
  expect((await mainRoom()).muted).toBe(true);
  await mute(false);
  expect(await total()).toBe(1);
});
