// Naming agents in a message wakes them, one after the other (D-048).
import {
  createAgentResponseSchema,
  threadStateSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { newId } from "../db/id.ts";
import { agent, member, provider } from "../db/schema.ts";
import { scriptedModel } from "../runs/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

async function setUp() {
  server = await createSignedInApp({
    modelFactory: ({ modelId }) => scriptedModel([`Ici ${modelId}.`]),
  });
  const ws = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  ).id;
  server.db
    .insert(provider)
    .values({
      id: newId(),
      workspaceId: ws,
      preset: "deepseek",
      name: "deepseek",
      baseUrl: "https://example.test/v1",
      apiKeyRef: server.vault.set(ws, "key", "sk-secret"),
    })
    .run();
  const threads: string[] = [];
  for (const handle of ["moka", "pixel"]) {
    const created = createAgentResponseSchema.parse(
      await (
        await server.browser.post(`/api/workspaces/${ws}/agents`, {
          handle,
          name: handle,
          description: "",
          appearance: { hue: 240, pattern: "solid" },
          provider: "deepseek",
          model: handle,
          body: `Tu es ${handle}.`,
        })
      ).json(),
    );
    threads.push(created.threadId ?? "");
  }
  await server.runs.idle();
  const memberOf = (handle: string) =>
    server.db
      .select({ id: member.id })
      .from(member)
      .innerJoin(agent, eq(agent.id, member.agentId))
      .where(eq(agent.handle, handle))
      .get()?.id ?? "";
  return { ws, threadId: threads[0] ?? "", memberOf };
}

async function say(threadId: string, body: unknown) {
  const response = await server.browser.post(
    `/api/threads/${threadId}/messages`,
    body,
  );
  await server.runs.idle();
  return response;
}

async function lastBodies(threadId: string, n: number) {
  const response = await server.browser.get(
    `/api/threads/${threadId}/messages`,
  );
  const { messages } = threadStateSchema.parse(await response.json());
  return messages.slice(-n).map((m) => m.bodyMd);
}

test("@pixel répond dans le fil de moka, à la place de moka", async () => {
  const { threadId, memberOf } = await setUp();
  await say(threadId, {
    bodyMd: "@pixel tu en penses quoi ?",
    mentions: { members: [memberOf("pixel")] },
  });
  expect(await lastBodies(threadId, 2)).toEqual([
    "@pixel tu en penses quoi ?",
    "Ici pixel.",
  ]);
});

test("deux agents nommés répondent l’un après l’autre, dans l’ordre", async () => {
  const { threadId, memberOf } = await setUp();
  await say(threadId, {
    bodyMd: "@pixel et @moka ?",
    mentions: { members: [memberOf("pixel"), memberOf("moka")] },
  });
  expect(await lastBodies(threadId, 3)).toEqual([
    "@pixel et @moka ?",
    "Ici pixel.",
    "Ici moka.",
  ]);
});

test("un membre d’ailleurs est refusé", async () => {
  const { threadId } = await setUp();
  const response = await say(threadId, {
    bodyMd: "@personne",
    mentions: { members: ["inconnu"] },
  });
  expect(response.status).toBe(422);
});
