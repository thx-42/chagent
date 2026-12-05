import { triggerTypes, type WorkflowGraph } from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { workflow, workflowProposal, workspace } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { DueSchedule } from "./scheduler.ts";
import { removeSchedules, setCronSchedule } from "./scheduler.ts";
import { type HandlerDeps, workflowHandlers } from "./workflow-handlers.ts";
import { executeWorkflow } from "./workflow-run.ts";

export type WorkflowServiceDeps = HandlerDeps & {
  logger: Pick<Logger, "warn" | "error">;
  now?: () => Date;
};

function timezoneOf(db: Database, workspaceId: string): string {
  return (
    db
      .select({ timezone: workspace.timezone })
      .from(workspace)
      .where(eq(workspace.id, workspaceId))
      .get()?.timezone ?? "UTC"
  );
}

function workflowIn(db: Database, workspaceId: string, id: string) {
  const row = db
    .select()
    .from(workflow)
    .where(and(eq(workflow.id, id), eq(workflow.workspaceId, workspaceId)))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "runs:errors.workflowNotFound");
  return row;
}

/** The schedule entries of a workflow: one per timed trigger, while active. */
function syncSchedules(
  db: Database,
  row: {
    id: string;
    workspaceId: string;
    active: boolean;
    graph: WorkflowGraph;
  },
  now: Date,
): void {
  removeSchedules(db, { kind: "workflow", refId: row.id });
  if (!row.active) return;
  const timezone = timezoneOf(db, row.workspaceId);
  for (const node of row.graph.nodes) {
    if (node.type !== "schedule") continue;
    setCronSchedule(db, {
      workspaceId: row.workspaceId,
      kind: "workflow",
      refId: row.id,
      nodeId: node.id,
      cron: node.config.cron,
      timezone,
      now,
    });
  }
}

/** Accepting a proposal: a human's click creates or replaces the workflow. */
function accept(
  db: Database,
  input: { workspaceId: string; proposalId: string; memberId: string },
  now: Date,
) {
  const proposal = db
    .select()
    .from(workflowProposal)
    .where(
      and(
        eq(workflowProposal.id, input.proposalId),
        eq(workflowProposal.workspaceId, input.workspaceId),
        eq(workflowProposal.status, "pending"),
      ),
    )
    .get();
  if (!proposal) {
    throw new AppError("NOT_FOUND", "runs:errors.proposalNotFound");
  }
  const id = proposal.workflowId ?? newId();
  const fields = {
    name: proposal.name,
    description: proposal.description,
    graph: proposal.graph,
    updatedByMemberId: input.memberId,
    updatedAt: now,
  };
  db.transaction((tx) => {
    if (proposal.workflowId) {
      workflowIn(tx, input.workspaceId, id);
      tx.update(workflow).set(fields).where(eq(workflow.id, id)).run();
    } else {
      tx.insert(workflow)
        .values({
          id,
          workspaceId: input.workspaceId,
          createdAt: now,
          ...fields,
        })
        .run();
    }
    tx.update(workflowProposal)
      .set({
        status: "accepted",
        decidedByMemberId: input.memberId,
        decidedAt: now,
      })
      .where(eq(workflowProposal.id, proposal.id))
      .run();
  });
  const row = workflowIn(db, input.workspaceId, id);
  syncSchedules(db, row, now);
  return row;
}

export function createWorkflowService(deps: WorkflowServiceDeps) {
  const { db } = deps;
  const now = deps.now ?? (() => new Date());
  const handlers = workflowHandlers(deps);

  /** Runs the workflow from one of its triggers, to the end. */
  async function launch(input: {
    workspaceId: string;
    workflowId: string;
    nodeId?: string | undefined;
    output: Record<string, string>;
    by?: string | undefined;
  }) {
    const row = workflowIn(db, input.workspaceId, input.workflowId);
    const trigger = row.graph.nodes.find((node) =>
      input.nodeId === undefined
        ? (triggerTypes as readonly string[]).includes(node.type)
        : node.id === input.nodeId,
    );
    if (!trigger)
      throw new AppError("NOT_FOUND", "runs:errors.workflowNotFound");
    return executeWorkflow(
      { db, handlers, now },
      {
        workflowId: row.id,
        workspaceId: row.workspaceId,
        graph: row.graph,
        trigger: {
          nodeId: trigger.id,
          output: input.output,
          launchedByMemberId: input.by,
        },
        signal: new AbortController().signal,
      },
    );
  }

  return {
    launch,
    accept: (input: Parameters<typeof accept>[1]) => accept(db, input, now()),
    /** Called by the scheduler when a timed trigger is due. */
    async onDue(due: DueSchedule): Promise<void> {
      if (due.kind !== "workflow") return;
      const row = workflowIn(db, due.workspaceId, due.refId);
      if (!row.active) return;
      await launch({
        workspaceId: due.workspaceId,
        workflowId: due.refId,
        nodeId: due.nodeId ?? undefined,
        output: { time: due.scheduledAt.toISOString() },
      });
    },
  };
}

export type WorkflowService = ReturnType<typeof createWorkflowService>;
