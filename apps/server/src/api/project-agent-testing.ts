import {
  createAgentResponseSchema,
  type ProjectAgentRight,
  threadStateSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { expect } from "vitest";
import { newId } from "../db/id.ts";
import { agent, provider } from "../db/schema.ts";
import { type ScriptedStep, sequenceModel } from "../runs/testing.ts";
import { gitServer } from "./project-git-testing.ts";

export type AgentSetup = Awaited<ReturnType<typeof gitServer>>;

/** A project with its agent Moka, given `right`, then driven by `steps`. */
export async function startWithAgent(
  right: ProjectAgentRight,
  steps: ScriptedStep[],
) {
  let script = sequenceModel([{ text: "Salut." }]);
  /** The model id each run asked for, in order. */
  const requested: string[] = [];
  const setup = await gitServer({
    access: true,
    modelFactory: (input) => {
      requested.push(input.modelId);
      return script.model;
    },
  });
  const { server, workspaceId, project } = setup;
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
  const response = await server.browser.post(
    `/api/workspaces/${workspaceId}/agents`,
    {
      handle: "moka",
      name: "Moka",
      description: "",
      appearance: { hue: 240, pattern: "solid" },
      provider: "deepseek",
      model: "deepseek-chat",
      body: "Tu es Moka.",
    },
  );
  const created = createAgentResponseSchema.parse(await response.json());
  await server.runs.idle();
  const row = server.db
    .select({ id: agent.id })
    .from(agent)
    .where(eq(agent.handle, "moka"))
    .get();
  const base = `/api/workspaces/${workspaceId}/projects/${project.id}`;
  const set = await server.browser.get(`${base}/agents/${row?.id}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ right }),
  });
  expect(set.status).toBe(200);
  script = sequenceModel(steps);
  const threadId = created.threadId ?? "";
  return {
    setup,
    base,
    script: () => script,
    requested,
    async say(bodyMd: string) {
      await server.browser.post(`/api/threads/${threadId}/messages`, {
        bodyMd,
      });
      await server.runs.idle();
      const state = await server.browser.get(
        `/api/threads/${threadId}/messages`,
      );
      return threadStateSchema.parse(await state.json()).toolCalls;
    },
  };
}

export const call = (
  name: string,
  input: Record<string, unknown>,
): ScriptedStep => ({
  tool: { name, input: { project: "kumo-web", ...input } },
});
