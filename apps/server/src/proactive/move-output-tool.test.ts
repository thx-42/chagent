// "Send that to the room": an agent moves where its own workflow message goes.
import { dmResponseSchema, workflowGraphSchema } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { createSignedInApp } from "../api/testing.ts";
import { channel, workflow } from "../db/schema.ts";
import { type ScriptedStep, sequenceModel } from "../runs/testing.ts";
import { workspaceWithMoka } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

const graph = workflowGraphSchema.parse({
  nodes: [
    { id: "go", type: "manual", config: {} },
    {
      id: "tell",
      type: "message",
      config: {
        agent: "moka",
        destination: { kind: "dm", human: "teo" },
        text: "Rapport.",
      },
    },
  ],
  edges: [{ from: "go", to: "tell" }],
});

test("Moka moves its message to the room, and only its own", async () => {
  let script = sequenceModel([{ text: "Salut." }]);
  server = await createSignedInApp({ modelFactory: () => script.model });
  const { ws, humanId, agentId } = await workspaceWithMoka(server);
  const saved = server.workflows.save(
    { workspaceId: ws, memberId: humanId },
    { name: "Rapport", description: "", graph, active: true },
  );
  const room = server.db
    .select({ id: channel.id })
    .from(channel)
    .where(eq(channel.kind, "room"))
    .get();
  const move = (nodeId: string): ScriptedStep => ({
    tool: {
      name: "move_workflow_output",
      input: {
        workflowId: saved.id,
        nodeId,
        destination: { kind: "room", roomId: room?.id },
      },
    },
  });
  script = sequenceModel([
    move("go"),
    { text: "Non." },
    move("tell"),
    { text: "Fait." },
  ]);
  const dm = dmResponseSchema.parse(
    await (await server.browser.post(`/api/agents/${agentId}/dm`, {})).json(),
  );
  for (const bodyMd of [
    "Déplace le déclencheur.",
    "Envoie le rapport dans le salon.",
  ]) {
    await server.browser.post(`/api/threads/${dm.threadId}/messages`, {
      bodyMd,
    });
    await server.runs.idle();
  }
  expect(script.prompts[1]).toContain("seul l’agent qui l’écrit");
  const row = server.db.select().from(workflow).get();
  const tell = row?.graph.nodes.find((node) => node.id === "tell");
  expect(tell?.type === "message" && tell.config).toMatchObject({
    destination: { kind: "room", roomId: room?.id },
    moved: { by: "moka" },
  });
  expect(row?.updatedByMemberId).toBe(humanId);
});
