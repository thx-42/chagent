// From an agent's proposal to messages: accept, schedule, launch (D-081).
import { workflowGraphSchema } from "@chagent/shared";
import { and, eq, isNull } from "drizzle-orm";
import pino from "pino";
import { afterEach, expect, test } from "vitest";
import { createSignedInApp } from "../api/testing.ts";
import { newId } from "../db/id.ts";
import {
  member,
  message,
  schedule,
  thread,
  workflow,
  workflowProposal,
} from "../db/schema.ts";
import { sequenceModel } from "../runs/testing.ts";
import { createSecretRegistry } from "../secret-registry.ts";
import { workspaceWithMoka } from "./testing.ts";
import { createWorkflowService } from "./workflows.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

const graph = workflowGraphSchema.parse({
  nodes: [
    { id: "morning", type: "schedule", config: { cron: "0 8 * * *" } },
    { id: "now", type: "manual", config: {} },
    {
      id: "review",
      type: "agent",
      config: {
        agent: "moka",
        input: "{{ morning.time }}",
        instructions: "Revue.",
      },
    },
    {
      id: "tell",
      type: "message",
      config: {
        agent: "moka",
        destination: { kind: "dm", human: "teo" },
        text: "{{ review.reply }}",
      },
    },
  ],
  edges: [
    { from: "morning", to: "review" },
    { from: "now", to: "review" },
    { from: "review", to: "tell" },
  ],
});

/** Moka proposed the graph; the model answers what `say` holds. */
async function proposed(say: { text: string }) {
  server = await createSignedInApp({
    modelFactory: () => sequenceModel([say]).model,
  });
  const { ws, humanId } = await workspaceWithMoka(server);
  const moka = server.db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.workspaceId, ws), eq(member.role, "agent")))
    .get();
  const proposalId = newId();
  server.db
    .insert(workflowProposal)
    .values({
      id: proposalId,
      workspaceId: ws,
      agentMemberId: moka?.id ?? "",
      name: "Revue du matin",
      description: "",
      graph,
      createdAt: new Date(),
    })
    .run();
  const service = createWorkflowService({
    ...server,
    registry: createSecretRegistry(),
    modelFactory: () => sequenceModel([say]).model,
    logger: pino({ level: "silent" }),
  });
  return { ws, humanId, mokaId: moka?.id ?? "", proposalId, service };
}

test("an accepted proposal is scheduled, then runs by hand and on time", async () => {
  const say = { text: "Salut." };
  const { ws, humanId, mokaId, proposalId, service } = await proposed(say);
  const accepted = service.accept({
    workspaceId: ws,
    proposalId,
    memberId: humanId,
  });
  expect(accepted).toMatchObject({ name: "Revue du matin", active: true });
  const [entry] = server.db.select().from(schedule).all();
  expect(entry).toMatchObject({
    refId: accepted.id,
    nodeId: "morning",
    cron: "0 8 * * *",
  });
  expect(() =>
    service.accept({ workspaceId: ws, proposalId, memberId: humanId }),
  ).toThrow(expect.objectContaining({ code: "NOT_FOUND" }));

  say.text = "Tout va bien, sauf le disque.";
  const byHand = await service.launch({
    workspaceId: ws,
    workflowId: accepted.id,
    nodeId: "now",
    output: { by: "teo" },
    by: humanId,
  });
  expect(byHand.status).toBe("done");
  say.text = "NOTHING";
  await service.onDue({
    id: entry?.id ?? "",
    workspaceId: ws,
    kind: "workflow",
    refId: accepted.id,
    nodeId: "morning",
    payload: null,
    scheduledAt: new Date("2026-12-06T07:00:00Z"),
  });
  // What Teo sees: the agent's messages outside its hidden work threads.
  const sent = server.db
    .select({ body: message.bodyMd })
    .from(message)
    .innerJoin(thread, eq(thread.id, message.threadId))
    .where(
      and(eq(message.authorMemberId, mokaId), isNull(thread.workflowRunId)),
    )
    .all()
    .map((row) => row.body);
  expect(sent).toContain("Tout va bien, sauf le disque.");
  expect(sent).not.toContain("NOTHING");
  const row = server.db.select().from(workflow).get();
  expect(row?.updatedByMemberId).toBe(humanId);
});
