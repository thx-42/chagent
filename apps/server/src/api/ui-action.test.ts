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

test("une interface que le navigateur refuserait revient à l’agent", async () => {
  const icon = (name: string) => ({
    components: [{ id: "root", component: "Icon", name }],
  });
  const { threadId, script } = await setUp([
    { tool: { name: "show_ui", input: icon("plane") } },
    { tool: { name: "show_ui", input: icon("star") } },
  ]);
  await server.browser.post(`/api/threads/${threadId}/messages`, {
    bodyMd: "Montre.",
  });
  await server.runs.idle();
  expect(script.prompts[1]).toContain("Interface refusée");
  expect(script.prompts[1]).toContain("received 'plane'");
  expect((await messages(threadId)).at(-1)?.card).toMatchObject({
    components: [{ name: "star" }],
  });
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

test("une page libre envoie un texte par chagent.send, borné", async () => {
  const { threadId, script } = await setUp([
    {
      tool: {
        name: "show_html",
        input: { title: "Dés", html: "<button>Lancer</button>" },
      },
    },
    { text: "Un six !" },
  ]);
  await server.browser.post(`/api/threads/${threadId}/messages`, {
    bodyMd: "Lance un dé.",
  });
  await server.runs.idle();
  const shown = (await messages(threadId)).at(-1);
  expect(shown?.card).toMatchObject({ kind: "html", title: "Dés" });
  const page = await server.browser.get(`/api/messages/${shown?.id}/page`);
  const policy = page.headers.get("content-security-policy") ?? "";
  expect(policy).toContain("sandbox allow-scripts");
  expect(policy).toContain("connect-src 'none'");
  expect(policy).toContain("frame-ancestors 'self'");
  expect(await page.text()).toContain("<body><button>Lancer</button></body>");
  const url = `/api/messages/${shown?.id}/ui-action`;

  const tooLong = await server.browser.post(url, {
    action: "send",
    context: { text: "x".repeat(2001) },
  });
  expect(tooLong.status).toBe(422);
  const sent = await server.browser.post(url, {
    action: "send",
    context: { text: "J’ai fait 6" },
  });
  expect(sent.status).toBe(201);
  await server.runs.idle();

  const after = await messages(threadId);
  expect(after.find((m) => m.id === shown?.id)?.card).toMatchObject({
    sent: 1,
  });
  expect(after.at(-2)?.bodyMd).toBe("**Dés**\n\nJ’ai fait 6");
  expect(script.prompts.at(-1)).toContain("Elle a envoyé 1 message(s).");
});

test("une page montrée avec une interface refusée ne laisse pas l’agent en attente", async () => {
  const bad = {
    components: [{ id: "root", component: "Icon", name: "plane" }],
  };
  const { threadId, script } = await setUp([
    {
      tool: { name: "show_html", input: { title: "Dés", html: "<p>6</p>" } },
      also: { name: "show_ui", input: bad },
    },
    { text: "Voilà la page." },
  ]);
  await server.browser.post(`/api/threads/${threadId}/messages`, {
    bodyMd: "Refais la démo.",
  });
  await server.runs.idle();
  expect(script.prompts[1]).toContain("La carte sera affichée");
  expect(script.prompts[1]).toContain("Une seule carte par message");
  expect((await messages(threadId)).at(-1)).toMatchObject({
    bodyMd: "Voilà la page.",
    card: { kind: "html", title: "Dés" },
  });
});
