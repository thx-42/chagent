import type { WorkflowNode } from "@chagent/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import { openDm } from "../../chat/dms.ts";
import type { Database } from "../../db/database.ts";
import { newId } from "../../db/id.ts";
import {
  handle,
  member,
  message,
  run,
  thread,
  workflow,
  workflowRun,
} from "../../db/schema.ts";
import { AppError } from "../../errors.ts";
import { translate } from "../../i18n/i18n.ts";
import { workspaceLocale } from "../../i18n/workspace-locale.ts";
import type { NodeOutcome, NodeRun } from "../workflow-run.ts";

type AgentNode = Extract<WorkflowNode, { type: "agent" }>;

export type AgentNodeDeps = {
  db: Database;
  runs: {
    /** Runs the agent in the thread; resolves with the run's id once it stopped. */
    work(threadId: string, agentMemberId: string): Promise<string>;
    cancel(runId: string): Promise<void>;
  };
};

/** The answer that means: nothing worth sending. */
export const nothing = "NOTHING";

function agentMember(db: Database, workspaceId: string, agent: string) {
  const row = db
    .select({ id: member.id })
    .from(member)
    .innerJoin(handle, eq(handle.agentId, member.agentId))
    .where(and(eq(member.workspaceId, workspaceId), eq(handle.handle, agent)))
    .get();
  if (!row) {
    throw new AppError("NOT_FOUND", "runs:errors.nodeNoAgent", {
      params: { agent },
    });
  }
  return row.id;
}

function workflowOf(db: Database, workflowRunId: string) {
  const row = db
    .select({ name: workflow.name, by: workflow.updatedByMemberId })
    .from(workflowRun)
    .innerJoin(workflow, eq(workflow.id, workflowRun.workflowId))
    .where(eq(workflowRun.id, workflowRunId))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "runs:errors.runNotFound");
  return row;
}

/**
 * A hidden thread in the agent's private conversation with the human who
 * last changed the workflow, opened if needed.
 */
function workThread(
  db: Database,
  input: { agentMemberId: string; by: string; title: string; runId: string },
) {
  const people = db
    .select({ id: member.id, userId: member.userId, agentId: member.agentId })
    .from(member)
    .where(inArray(member.id, [input.by, input.agentMemberId]))
    .all();
  const human = people.find((row) => row.id === input.by);
  const agentId = people.find((row) => row.id === input.agentMemberId)?.agentId;
  if (!human?.userId || !agentId) {
    throw new AppError("NOT_FOUND", "runs:errors.nodeNoConversation");
  }
  const { channelId } = openDm(db, human.userId, agentId);
  const id = newId();
  db.insert(thread)
    .values({
      id,
      channelId,
      title: input.title,
      createdByMemberId: human.id,
      workflowRunId: input.runId,
      createdAt: new Date(),
    })
    .run();
  return { id, author: human.id };
}

/** The text the run posted, and how it stopped. */
function outcomeOf(db: Database, runId: string) {
  const row = db.select().from(run).where(eq(run.id, runId)).get();
  const texts = db
    .select({ body: message.bodyMd })
    .from(message)
    .where(and(eq(message.runId, runId), eq(message.hidden, false)))
    .orderBy(asc(message.createdAt), asc(message.id))
    .all();
  return {
    status: row?.status,
    error: row?.error ?? null,
    reply: texts
      .map((text) => text.body)
      .join("\n\n")
      .trim(),
  };
}

function askText(node: NodeRun<AgentNode>, workflowName: string, db: Database) {
  const { config } = node.node;
  const locale = workspaceLocale(db, node.workspaceId);
  const ask = translate(locale, "runs:model.workflow.agentInput", {
    workflow: workflowName,
    instructions: node.fill(config.instructions),
    input: node.fill(config.input),
  });
  if (!config.maySkip) return ask;
  return `${ask}\n\n${translate(locale, "runs:model.workflow.maySkip", { nothing })}`;
}

/**
 * Hands the input and the instructions to the agent, in a run like any other
 * (its tools, under authorize()). "NOTHING" stops the branch in silence.
 */
export async function runAgentNode(
  deps: AgentNodeDeps,
  node: NodeRun<AgentNode>,
): Promise<NodeOutcome> {
  const { db } = deps;
  const { config } = node.node;
  const agentMemberId = agentMember(db, node.workspaceId, config.agent);
  const flow = workflowOf(db, node.workflowRunId);
  const work = workThread(db, {
    agentMemberId,
    by: flow.by,
    title: flow.name,
    runId: node.workflowRunId,
  });
  db.insert(message)
    .values({
      id: newId(),
      threadId: work.id,
      authorMemberId: work.author,
      bodyMd: askText(node, flow.name, db),
      hidden: true,
      createdAt: new Date(),
    })
    .run();
  const runId = await deps.runs.work(work.id, agentMemberId);
  const done = outcomeOf(db, runId);
  if (done.status === "waiting") {
    await deps.runs.cancel(runId);
    throw new AppError("NODE_WAITED", "runs:errors.nodeWaited", {
      params: { agent: config.agent },
    });
  }
  if (done.status !== "done") {
    throw new AppError("NODE_RUN_FAILED", "runs:errors.nodeRunFailed", {
      params: { agent: config.agent, error: done.error ?? done.status ?? "" },
    });
  }
  const output = { reply: done.reply, thread_id: work.id, run_id: runId };
  const silent = config.maySkip && (done.reply === nothing || !done.reply);
  return silent ? { status: "stop", output } : { status: "done", output };
}
