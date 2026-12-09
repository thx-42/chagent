import { type WorkflowGraph, workflowGraphSchema } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { newId } from "../db/id.ts";
import {
  member,
  workflow,
  workflowRun,
  workflowStep,
  workspace,
} from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { executeWorkflow, type NodeHandlers } from "./workflow-run.ts";

let cleanup: () => Promise<void> = async () => undefined;
afterEach(() => cleanup());

const graph = workflowGraphSchema.parse({
  nodes: [
    { id: "start", type: "manual", config: {} },
    {
      id: "stats",
      type: "bash",
      config: { computer: "minou", script: "df -h" },
    },
    {
      id: "full",
      type: "if",
      config: {
        mode: "rule",
        value: "{{ stats.output }}",
        operator: "contains",
        expected: "91%",
      },
    },
    {
      id: "review",
      type: "agent",
      config: {
        agent: "minou",
        input: "{{ stats.output }}",
        instructions: "Review.",
      },
    },
    {
      id: "post",
      type: "message",
      config: {
        agent: "minou",
        destination: { kind: "room", roomId: "r" },
        text: "{{ review.reply }}",
      },
    },
  ],
  edges: [
    { from: "start", to: "stats" },
    { from: "stats", to: "full" },
    { from: "full", to: "review", branch: "yes" },
    { from: "review", to: "post" },
  ],
});

/** Handlers of our own: the disk report, a rule, an agent that may stay silent. */
function handlers(
  disk: string,
  says: string,
): { handlers: NodeHandlers; posted: string[] } {
  const posted: string[] = [];
  return {
    posted,
    handlers: {
      bash: async () => ({
        status: "done",
        output: { output: disk, exit_code: "0" },
      }),
      if: async ({ node, fill }) => {
        const config = node.config;
        const yes =
          config.mode === "rule" &&
          fill(config.value).includes(config.expected);
        return { status: "done", output: {}, branch: yes ? "yes" : "no" };
      },
      agent: async ({ fill, node }) =>
        says
          ? {
              status: "done",
              output: { reply: `${says} (${fill(node.config.input)})` },
            }
          : { status: "stop", output: {} },
      message: async ({ fill, node }) => {
        posted.push(fill(node.config.text));
        return { status: "done", output: {} };
      },
    },
  };
}

async function run(disk: string, says: string, failing = false) {
  const base = await createTestDatabase();
  cleanup = base.cleanup;
  const { db } = base;
  const workspaceId = newId();
  const memberId = newId();
  const workflowId = newId();
  const at = new Date();
  db.insert(workspace)
    .values({
      id: workspaceId,
      name: "M",
      icon: "M",
      locale: "fr",
      timezone: "Europe/Paris",
      createdAt: at,
    })
    .run();
  db.insert(member)
    .values({ id: memberId, workspaceId, agentId: newId(), role: "agent" })
    .run();
  db.insert(workflow)
    .values({
      id: workflowId,
      workspaceId,
      name: "Disk",
      description: "",
      graph,
      updatedByMemberId: memberId,
      createdAt: at,
      updatedAt: at,
    })
    .run();
  const made = handlers(disk, says);
  if (failing)
    made.handlers.bash = async () => Promise.reject(new Error("exec refused"));
  const result = await executeWorkflow(
    { db, handlers: made.handlers },
    {
      workflowId,
      workspaceId,
      graph: graph as WorkflowGraph,
      trigger: { nodeId: "start", output: {} },
      signal: new AbortController().signal,
    },
  );
  const steps = db
    .select()
    .from(workflowStep)
    .where(eq(workflowStep.workflowRunId, result.workflowRunId))
    .all();
  const row = db
    .select()
    .from(workflowRun)
    .where(eq(workflowRun.id, result.workflowRunId))
    .get();
  return {
    result,
    posted: made.posted,
    steps: Object.fromEntries(steps.map((s) => [s.nodeId, s.status])),
    row,
  };
}

describe("running a workflow", () => {
  it("passes each node's output on, down the branch the rule chose", async () => {
    const { result, posted, steps } = await run("/ 91% used", "Clean /var/log");
    expect(result.status).toBe("done");
    expect(posted).toEqual(["Clean /var/log (/ 91% used)"]);
    expect(steps).toEqual({
      start: "done",
      stats: "done",
      full: "done",
      review: "done",
      post: "done",
    });
  });

  it("stays silent when the branch is not taken or the agent has nothing to say", async () => {
    const calm = await run("/ 40% used", "unused");
    expect(calm.result.status).toBe("silent");
    expect(calm.steps).toEqual({ start: "done", stats: "done", full: "done" });
    const quiet = await run("/ 91% used", "");
    expect(quiet.result.status).toBe("silent");
    expect(quiet.steps.review).toBe("skipped");
    expect(quiet.posted).toEqual([]);
  });

  it("records a failing node and stops the run there", async () => {
    const { result, steps, row } = await run("", "", true);
    expect(result.status).toBe("failed");
    expect(steps).toEqual({ start: "done", stats: "failed" });
    expect(row?.error).toBe("exec refused");
    expect(row?.endedAt).toBeInstanceOf(Date);
  });
});
