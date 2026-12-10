import {
  createAgentResponseSchema,
  sessionSummarySchema,
  sessionsSchema,
  threadSchema,
  workspaceSchema,
} from "@felis/shared";
import { afterEach, expect, test } from "vitest";
import { newId } from "../db/id.ts";
import { provider } from "../db/schema.ts";
import { sequenceModel } from "../runs/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;

afterEach(() => server.cleanup());

async function setUp() {
  // The summary is read without a stream: the model's second argument.
  const script = sequenceModel(
    [{ text: "Salut." }, { text: "Vol du 12 avril retenu." }],
    { title: "Voyage au Japon", summary: "Départ le 12 avril." },
  );
  server = await createSignedInApp({ modelFactory: () => script.model });
  const workspaceId = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "",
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
      apiKeyRef: server.vault.set(workspaceId, "key", "sk-secret"),
    })
    .run();
  const created = createAgentResponseSchema.parse(
    await (
      await server.browser.post(`/api/workspaces/${workspaceId}/agents`, {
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
  const list = async (query = "") =>
    sessionsSchema.parse(
      await (
        await server.browser.get(
          `/api/workspaces/${workspaceId}/sessions${query}`,
        )
      ).json(),
    ).sessions;
  return { threadId: created.threadId ?? "", list };
}

test("a session takes its name from its first words and is found again", async () => {
  const { threadId, list } = await setUp();
  const opened = threadSchema.parse(
    await (
      await server.browser.post(`/api/threads/${threadId}/new`, {})
    ).json(),
  );
  await server.browser.post(`/api/threads/${opened.id}/messages`, {
    bodyMd: "Cherche un vol pour Kyoto",
  });
  await server.runs.idle();

  expect(await list("?q=kyoto")).toMatchObject([
    { threadId: opened.id, title: "Cherche un vol pour Kyoto", kind: "room" },
  ]);
  expect(await list("?q=introuvable")).toEqual([]);

  const response = await server.browser.post(
    `/api/threads/${opened.id}/summary`,
    {},
  );
  expect(sessionSummarySchema.parse(await response.json()).title).toBe(
    "Voyage au Japon",
  );
  expect(await list("?q=12 avril")).toMatchObject([
    { title: "Voyage au Japon", summary: "Départ le 12 avril." },
  ]);
});
