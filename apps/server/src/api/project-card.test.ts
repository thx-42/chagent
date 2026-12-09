import {
  acceptedProjectCardSchema,
  createAgentResponseSchema,
  projectAgentRightsSchema,
  threadStateSchema,
} from "@chagent/shared";
import { afterEach, expect, test } from "vitest";
import { newId } from "../db/id.ts";
import { provider } from "../db/schema.ts";
import { type ScriptedStep, sequenceModel } from "../runs/testing.ts";
import { gitServer } from "./project-git-testing.ts";

type Setup = Awaited<ReturnType<typeof gitServer>>;
let setup: Setup;

afterEach(async () => {
  await setup.cleanup();
});

const mebibyte = 1024 ** 2;
const gibibyte = 1024 ** 3;

const proposal: ScriptedStep = {
  tool: {
    name: "propose_project",
    input: {
      name: "pizzeria-site",
      reason: "Refaire la page d’accueil de la pizzeria.",
      size: "custom",
      custom: { cpus: 0.5, memoryMb: 256, diskGb: 2 },
    },
  },
};

/** Moka proposes a project in its thread; returns the card's message. */
async function proposed() {
  let script = sequenceModel([{ text: "Salut." }]);
  setup = await gitServer({ modelFactory: () => script.model });
  const { server, workspaceId } = setup;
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
  script = sequenceModel([proposal, { text: "Je lance Astro." }]);
  const thread = `/api/threads/${created.threadId}/messages`;
  await server.browser.post(thread, { bodyMd: "Refais ma homepage." });
  await server.runs.idle();
  const state = threadStateSchema.parse(
    await (await server.browser.get(thread)).json(),
  );
  const message = state.messages.find((row) => row.card?.kind === "project");
  if (!message) throw new Error("no card");
  return {
    message,
    prompts: () => script.prompts,
    url: `/api/workspaces/${workspaceId}/project-cards/${message.id}`,
  };
}

const body = (memoryBytes: number) => ({
  name: "pizzeria-site",
  machineId: "local",
  source: { kind: "empty" },
  size: "custom",
  custom: { cpus: 0.5, memoryBytes, diskBytes: 2 * gibibyte },
  idleMinutes: 60,
});

test("accepting creates the project, gives the agent edit, starts it and tells the agent", async () => {
  const { message, prompts, url } = await proposed();
  expect(message.card).toMatchObject({
    kind: "project",
    custom: { cpus: 0.5, memoryBytes: 256 * mebibyte, diskBytes: 2 * gibibyte },
  });
  const { server, workspaceId } = setup;
  const response = await server.browser.post(url, body(256 * mebibyte));
  expect(response.status).toBe(201);
  const { card, project } = acceptedProjectCardSchema.parse(
    await response.json(),
  );
  expect(project).toMatchObject({
    name: "pizzeria-site",
    cpus: 0.5,
    memoryBytes: 256 * mebibyte,
    state: "running",
  });
  expect(card.applied).toEqual({ projectId: project.id });
  const rights = projectAgentRightsSchema.parse(
    await (
      await server.browser.get(
        `/api/workspaces/${workspaceId}/projects/${project.id}/agents`,
      )
    ).json(),
  );
  expect(rights.agents.map((row) => row.right)).toEqual(["edit"]);
  const lead = await server.browser.get(
    `/api/workspaces/${workspaceId}/projects/${project.id}/lead`,
  );
  expect(await lead.json()).toMatchObject({ lead: { kind: "agent" } });
  await server.runs.idle();
  expect(prompts().at(-1)).toContain(
    "« pizzeria-site » est créé et allumé (0,5 CPU, 256 Mo)",
  );

  const again = await server.browser.post(url, body(256 * mebibyte));
  expect(again.status).toBe(409);
});

test("a project that cannot start stays created and the agent hears why", async () => {
  const { prompts, url } = await proposed();
  const { server, workspaceId } = setup;
  // More memory than the machine has left beside the running kumo-web.
  const response = await server.browser.post(url, body(12 * gibibyte));
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ code: "PROJECT_NO_ROOM" });
  const list = await server.browser.get(
    `/api/workspaces/${workspaceId}/projects`,
  );
  expect(JSON.stringify(await list.json())).toContain("pizzeria-site");
  await server.runs.idle();
  expect(prompts().at(-1)).toContain(
    "« pizzeria-site » est créé, mais il n’a pas pu s’allumer : Il reste",
  );
  expect((await server.browser.post(url, body(gibibyte))).status).toBe(409);
});
