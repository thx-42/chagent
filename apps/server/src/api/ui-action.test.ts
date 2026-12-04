// An interface an agent shows (D-047), and the action a human sends back.
import {
  createAgentResponseSchema,
  threadStateSchema,
  workspaceSchema,
} from "@chagent/shared";
import { afterEach, expect, test } from "vitest";
import { newId } from "../db/id.ts";
import { provider } from "../db/schema.ts";
import { type ScriptedStep, sequenceModel } from "../runs/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

const form = {
  title: "Réservation",
  components: [
    { id: "root", component: "Column", children: ["nom", "ok"] },
    {
      id: "nom",
      component: "TextField",
      label: "Nom",
      value: { "@path": "/nom" },
    },
    {
      id: "ok",
      component: "Button",
      child: "ok_label",
      action: {
        event: { name: "reserver", context: { nom: { "@path": "/nom" } } },
      },
    },
    { id: "ok_label", component: "Text", text: "Réserver" },
  ],
  data: { nom: "" },
};

async function setUp(steps: ScriptedStep[]) {
  let script = sequenceModel([{ text: "Salut." }]);
  server = await createSignedInApp({ modelFactory: () => script.model });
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
  script = sequenceModel(steps);
  return { threadId: created.threadId ?? "", script };
}

async function messages(threadId: string) {
  const response = await server.browser.get(
    `/api/threads/${threadId}/messages`,
  );
  return threadStateSchema.parse(await response.json()).messages;
}

test("une interface montrée renvoie son action à l’agent, qui répond", async () => {
  const { threadId, script } = await setUp([
    { tool: { name: "show_ui", input: form } },
    { text: "C’est réservé." },
  ]);
  await server.browser.post(`/api/threads/${threadId}/messages`, {
    bodyMd: "Je veux réserver.",
  });
  await server.runs.idle();
  const shown = (await messages(threadId)).at(-1);
  expect(shown?.card).toMatchObject({ kind: "ui", title: "Réservation" });

  const sent = await server.browser.post(
    `/api/messages/${shown?.id}/ui-action`,
    {
      action: "reserver",
      context: { nom: "Teo" },
    },
  );
  expect(sent.status).toBe(201);
  await server.runs.idle();

  const after = await messages(threadId);
  expect(after.find((m) => m.id === shown?.id)?.card).toMatchObject({
    answer: { action: "reserver", context: { nom: "Teo" } },
  });
  expect(after.at(-2)?.bodyMd).toBe("**Réservation** · reserver\n- nom : Teo");
  expect(after.at(-1)?.bodyMd).toBe("C’est réservé.");
  expect(script.prompts.at(-1)).toContain("- nom : Teo");
});

test("une interface sans racine n’est pas montrée", async () => {
  const { threadId } = await setUp([
    {
      tool: {
        name: "show_ui",
        input: { components: [{ id: "a", component: "Text", text: "x" }] },
      },
    },
    { text: "Désolé." },
  ]);
  await server.browser.post(`/api/threads/${threadId}/messages`, {
    bodyMd: "Montre.",
  });
  await server.runs.idle();
  expect((await messages(threadId)).some((m) => m.card?.kind === "ui")).toBe(
    false,
  );
});
