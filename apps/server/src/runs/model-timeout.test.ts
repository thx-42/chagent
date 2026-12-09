// A provider that stops sending fails the run instead of holding it.
import { workspaceSchema } from "@chagent/shared";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, expect, test } from "vitest";
import { createSignedInApp } from "../api/testing.ts";
import { newId } from "../db/id.ts";
import { provider, run } from "../db/schema.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;

afterEach(() => server.cleanup());

/** Answers the request, then never sends a single chunk. */
const silent = new MockLanguageModelV4({
  doStream: async () => ({ stream: new ReadableStream({}) }),
});

test("a silent model fails the run instead of holding it", async () => {
  server = await createSignedInApp({
    modelFactory: () => silent,
    modelTimeout: { firstChunkMs: 300, chunkMs: 300 },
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
  server.db
    .insert(provider)
    .values({
      id: newId(),
      workspaceId,
      preset: "deepseek",
      name: "deepseek",
      baseUrl: "https://example.test/v1",
      apiKeyRef: server.vault.set(workspaceId, "key", "sk-test"),
    })
    .run();
  await server.browser.post(`/api/workspaces/${workspaceId}/agents`, {
    handle: "moka",
    name: "Moka",
    description: "",
    appearance: { hue: 240, pattern: "solid" },
    provider: "deepseek",
    model: "deepseek-chat",
    body: "Tu es Moka.",
  });
  expect(server.db.select().from(run).get()?.status).toBe("running");
  await server.runs.idle();
  const failed = server.db.select().from(run).get();
  expect(failed?.status).toBe("error");
  expect(failed?.error).toMatch(/plus rien envoyé/);
});
