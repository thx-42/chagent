import {
  createAgentResponseSchema,
  providerUsageListSchema,
  threadStateSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { newId } from "../db/id.ts";
import { provider, run } from "../db/schema.ts";
import { scriptedModel } from "../runs/testing.ts";
import { createSignedInApp } from "./testing.ts";

type Server = Awaited<ReturnType<typeof createSignedInApp>>;
let server: Server;

afterEach(async () => {
  await server.cleanup();
});

/** A workspace whose agent greeted with 15 tokens (12 in, 3 out) this month. */
async function setUp() {
  server = await createSignedInApp({
    modelFactory: () => scriptedModel(["Oui."]),
  });
  const workspaceId = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  ).id;
  const providerId = newId();
  server.db
    .insert(provider)
    .values({
      id: providerId,
      workspaceId,
      preset: "deepseek",
      name: "deepseek",
      baseUrl: "https://example.test/v1",
      apiKeyRef: server.vault.set(workspaceId, "key", "sk-test"),
    })
    .run();
  const created = await server.browser.post(
    `/api/workspaces/${workspaceId}/agents`,
    {
      handle: "minou",
      name: "Minou",
      description: "Assistant",
      appearance: { hue: 24, pattern: "solid" },
      provider: "deepseek",
      model: "deepseek-chat",
      body: "Tu es Minou.",
    },
  );
  const { threadId = "" } = createAgentResponseSchema.parse(
    await created.json(),
  );
  await server.runs.idle();
  return { workspaceId, providerId, threadId };
}

async function lastRun(threadId: string) {
  await server.browser.post(`/api/threads/${threadId}/messages`, {
    bodyMd: "Tu es là ?",
  });
  await server.runs.idle();
  const response = await server.browser.get(
    `/api/threads/${threadId}/messages`,
  );
  return threadStateSchema.parse(await response.json()).runs.at(-1);
}

test("starts no turn past the monthly cap, then again the next month", async () => {
  const { workspaceId, providerId, threadId } = await setUp();
  const limits = {
    monthlyTokenCap: 15,
    inputPricePerMillion: 0.27,
    outputPricePerMillion: 1.1,
  };
  const saved = await server.browser.get(
    `/api/workspaces/${workspaceId}/providers/${providerId}/limits`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(limits),
    },
  );
  expect(providerUsageListSchema.parse(await saved.json())).toMatchObject({
    canEdit: true,
    providers: [{ ...limits, inputTokens: 12, outputTokens: 3 }],
  });

  const refused = await lastRun(threadId);
  expect(refused?.status).toBe("error");
  expect(refused?.error).toContain("plafond de 15 jetons");

  // The greeting moves to last month: this month has nothing left to count.
  const lastMonth = new Date();
  lastMonth.setMonth(lastMonth.getMonth() - 1, 1);
  server.db.update(run).set({ startedAt: lastMonth }).run();
  expect(
    server.db.select().from(run).where(eq(run.status, "error")).all(),
  ).toHaveLength(1);
  expect((await lastRun(threadId))?.status).toBe("done");
});
