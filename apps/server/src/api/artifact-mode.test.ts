// Creation mode (D-125): say it, announce it, then create; a broken page goes back to fix.
import { artifactSummarySchema, dmResponseSchema } from "@chagent/shared";
import { afterEach, expect, test } from "vitest";
import { z } from "zod";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { type ScriptedStep, sequenceModel } from "../runs/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

const files = [
  {
    path: "index.html",
    content: "<!doctype html><title>Visas</title><body><h1>Visas</h1></body>",
  },
];
const create: ScriptedStep = {
  tool: { name: "create_artifact", input: { title: "Visas", files } },
};
const begin = (text?: string): ScriptedStep => ({
  ...(text === undefined ? {} : { text }),
  tool: {
    name: "begin_artifact",
    input: { title: "Visas", plan: "Un tableau des visas." },
  },
});

async function inDm() {
  const script = { current: sequenceModel([{ text: "Salut." }]) };
  server = await createSignedInApp({
    modelFactory: () => script.current.model,
  });
  const { ws, agentId } = await workspaceWithMoka(server);
  const dm = dmResponseSchema.parse(
    await (await server.browser.post(`/api/agents/${agentId}/dm`, {})).json(),
  );
  const say = async (steps: ScriptedStep[]) => {
    script.current = sequenceModel(steps);
    await server.browser.post(`/api/threads/${dm.threadId}/messages`, {
      bodyMd: "Une app des visas.",
    });
    await server.runs.idle();
    return JSON.stringify(script.current.prompts);
  };
  const made = async () =>
    z
      .object({ artifacts: z.array(artifactSummarySchema) })
      .parse(
        await (
          await server.browser.get(`/api/workspaces/${ws}/artifacts`)
        ).json(),
      ).artifacts;
  return { say, made, script };
}

test("Moka answers, announces creation mode, then creates", async () => {
  const { say, made } = await inDm();
  // Straight to the page: refused, the model is told to announce first.
  expect(await say([create, { text: "ok" }])).toContain(
    "Appelle d'abord begin_artifact",
  );
  // Announcing without a word to the human first: refused too.
  expect(await say([begin(), { text: "ok" }])).toContain(
    "Réponds d'abord à l'humain",
  );
  expect(await made()).toEqual([]);
  const prompts = await say([
    begin("Je te fais ça."),
    create,
    { text: "Voilà." },
  ]);
  // The rules of a good page come back with creation mode.
  expect(prompts).toContain("Tu es en mode création d'artefact");
  expect((await made()).map((artifact) => artifact.title)).toEqual(["Visas"]);
});

test("what broke in a human's browser goes to Moka to fix", async () => {
  const { say, made, script } = await inDm();
  await say([begin("Je te fais ça."), create, { text: "Voilà." }]);
  const [artifact] = await made();
  if (!artifact) throw new Error("Moka made nothing");
  script.current = sequenceModel([{ text: "Je corrige." }]);
  const sent = await server.browser.post(
    `/api/artifacts/${artifact.id}/problems`,
    {
      version: 1,
      problems: ["ReferenceError: Globe is not defined (index.html:12)"],
    },
  );
  expect(sent.status).toBe(204);
  await server.runs.idle();
  expect(JSON.stringify(script.current.prompts)).toContain(
    "Globe is not defined",
  );
});
