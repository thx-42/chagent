// A workflow's agent node: a hidden run, its reply, or silence (D-081).
import {
  createAgentResponseSchema,
  workflowGraphSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { createSignedInApp } from "../../api/testing.ts";
import { newId } from "../../db/id.ts";
import { member, provider, workflow, workflowStep } from "../../db/schema.ts";
import { sequenceModel } from "../../runs/testing.ts";
import { executeWorkflow } from "../workflow-run.ts";
import { runAgentNode } from "./agent-node.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

const graph = workflowGraphSchema.parse({
  nodes: [
    { id: "start", type: "manual", config: {} },
    {
      id: "review",
      type: "agent",
      config: {
        agent: "moka",
        input: "Disque / : {{ start.by }}",
        instructions: "Préviens au-delà de 85 %.",
      },
    },
  ],
  edges: [{ from: "start", to: "review" }],
});

/** A workspace with Moka on an API key; returns it and its human member. */
async function workspaceWithMoka() {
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
  createAgentResponseSchema.parse(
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
  const human = server.db
    .select({ id: member.id })
    .from(member)
    .where(eq(member.workspaceId, ws))
    .all()[0];
  return { ws, humanId: human?.id ?? "" };
}

async function setUp(reply: string) {
  let script = sequenceModel([{ text: "Salut." }]);
  server = await createSignedInApp({ modelFactory: () => script.model });
  const { ws, humanId } = await workspaceWithMoka();
  const workflowId = newId();
  const at = new Date();
  server.db
    .insert(workflow)
    .values({
      id: workflowId,
      workspaceId: ws,
      name: "Disque",
      description: "",
      graph,
      updatedByMemberId: humanId,
      createdAt: at,
      updatedAt: at,
    })
    .run();
  script = sequenceModel([{ text: reply }]);
  const result = await executeWorkflow(
    {
      db: server.db,
      handlers: {
        agent: (run) => runAgentNode({ db: server.db, runs: server.runs }, run),
      },
    },
    {
      workflowId,
      workspaceId: ws,
      graph,
      trigger: { nodeId: "start", output: { by: "91 %" } },
      signal: new AbortController().signal,
    },
  );
  const sidebar = await (
    await server.browser.get(`/api/workspaces/${ws}/sidebar`)
  ).text();
  const step = server.db
    .select()
    .from(workflowStep)
    .where(eq(workflowStep.nodeId, "review"))
    .get();
  return { result, prompt: script.prompts[0] ?? "", sidebar, step };
}

test("the agent reads the input and its instructions, out of sight", async () => {
  const { result, prompt, sidebar, step } = await setUp(
    "Disque à 91 % : nettoie /var/log.",
  );
  expect(step?.error ?? null).toBe(null);
  expect(step?.status).toBe("done");
  expect(step?.output?.reply).toBe("Disque à 91 % : nettoie /var/log.");
  expect(result.status).toBe("silent"); // no output node in this graph
  expect(prompt).toContain("Préviens au-delà de 85 %.");
  expect(prompt).toContain("Disque / : 91 %");
  expect(prompt).toContain("réponds exactement NOTHING");
  expect(sidebar).not.toContain("Disque");
});

test("NOTHING stops the branch", async () => {
  const quiet = await setUp("NOTHING");
  expect(quiet.step?.status).toBe("skipped");
});
