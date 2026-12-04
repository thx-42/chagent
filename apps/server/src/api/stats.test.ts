// `/stats` and `/usage` (D-050): figures computed from the thread, no model.
import {
  agentUsageSchema,
  createAgentResponseSchema,
  threadStatsSchema,
  workspaceSchema,
} from "@chagent/shared";
import { afterEach, expect, test } from "vitest";
import { newId } from "../db/id.ts";
import { provider } from "../db/schema.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

async function agentInThread() {
  server = await createSignedInApp();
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
  const created = createAgentResponseSchema.parse(
    await (
      await server.browser.post(`/api/workspaces/${ws}/agents`, {
        handle: "moka",
        name: "Moka",
        description: "",
        appearance: { hue: 240, pattern: "solid" },
        provider: "deepseek",
        model: "deepseek-chat",
        body: "Tu es Moka.",
      })
    ).json(),
  );
  await server.runs.idle();
  return created;
}

test("les chiffres du fil et la consommation de l’agent", async () => {
  const created = await agentInThread();
  await server.browser.post(`/api/threads/${created.threadId}/messages`, {
    bodyMd: "Bonjour",
  });
  await server.runs.idle();

  const stats = threadStatsSchema.parse(
    await (
      await server.browser.get(`/api/threads/${created.threadId}/stats`)
    ).json(),
  );
  expect(stats).toMatchObject({
    messages: 3,
    humanMessages: 1,
    agentMessages: 2,
    toolCalls: 0,
  });
  expect(stats.totals.runs).toBe(2);
  expect(stats.totals.outputTokens).toBeGreaterThan(0);

  const usage = agentUsageSchema.parse(
    await (await server.browser.get(`/api/agents/${created.id}/usage`)).json(),
  );
  expect(usage).toMatchObject({
    model: "deepseek-chat",
    providerName: "deepseek",
    subscription: false,
  });
  expect(usage.providerId).not.toBeNull();
  expect(usage.week).toEqual(stats.totals);
  expect(usage.today.runs).toBe(2);

  const other = await server.browser.get("/api/threads/inconnu/stats");
  expect(other.status).toBe(404);
});
