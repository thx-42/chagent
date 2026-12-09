// A human's own space: a workspace nobody else sees, where their agents follow.
import {
  createAgentResponseSchema,
  meSchema,
  sidebarSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import { message } from "../db/schema.ts";
import { runMessageNode } from "../proactive/nodes/message-node.ts";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { sequenceModel } from "../runs/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
let home: string;

beforeEach(async () => {
  server = await createSignedInApp({
    modelFactory: () => sequenceModel([{ text: "Salut." }]).model,
  });
  home = (await workspaceWithMoka(server)).ws;
});
afterEach(() => server.cleanup());

async function openSpace() {
  const response = await server.browser.post("/api/me/space", {});
  expect(response.status).toBe(200);
  return workspaceSchema.parse(await response.json());
}

async function addPersonal() {
  const response = await server.browser.post(`/api/workspaces/${home}/agents`, {
    personal: true,
    handle: "pixel",
    name: "Pixel",
    description: "",
    appearance: { hue: 10, pattern: "solid" },
    provider: "deepseek",
    model: "deepseek-chat",
    body: "Tu es Pixel.",
  });
  createAgentResponseSchema.parse(await response.json());
  await server.runs.idle();
}

async function agentsIn(workspaceId: string) {
  const response = await server.browser.get(
    `/api/workspaces/${workspaceId}/sidebar`,
  );
  return sidebarSchema
    .parse(await response.json())
    .members.filter((entry) => entry.kind === "agent")
    .map((entry) => entry.handle);
}

test("is opened once and listed with no workspace", async () => {
  const space = await openSpace();
  expect((await openSpace()).id).toBe(space.id);
  const me = meSchema.parse(await (await server.browser.get("/api/me")).json());
  expect(me.workspaces.map((entry) => entry.id)).toEqual([home]);
});

test("holds its human's personal agents only, whenever they were born", async () => {
  const space = await openSpace();
  expect(await agentsIn(space.id)).toEqual([]);
  await addPersonal();
  expect(await agentsIn(space.id)).toEqual(["pixel"]);
});

test("lets a workflow of one's own write to oneself, at the agent's home", async () => {
  await addPersonal();
  const space = await openSpace();
  const send = (workspaceId: string) =>
    runMessageNode(
      { db: server.db, notify: () => {} },
      {
        node: {
          id: "tell",
          type: "message",
          config: {
            agent: "pixel",
            destination: { kind: "dm", human: "teo" },
            text: "Pense à tes papiers.",
          },
        },
        workspaceId,
        workflowRunId: "r",
        values: new Map(),
        fill: (text) => text,
        parents: [],
        signal: new AbortController().signal,
      },
    );
  const sent = await send(space.id);
  const body = server.db
    .select({ body: message.bodyMd })
    .from(message)
    .where(eq(message.id, String(sent.output.message_id)))
    .get()?.body;
  expect(body).toBe("Pense à tes papiers.");
  const read = await server.browser.get(
    `/api/threads/${sent.output.thread_id}/messages`,
  );
  expect(read.status).toBe(200);
});
