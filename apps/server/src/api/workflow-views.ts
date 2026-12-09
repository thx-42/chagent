import { asc, desc, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import {
  type workflow,
  type workflowProposal,
  workflowRun,
  workflowStep,
} from "../db/schema.ts";

type WorkflowRow = typeof workflow.$inferSelect;
type RunRow = typeof workflowRun.$inferSelect;
type StepRow = typeof workflowStep.$inferSelect;

const iso = (date: Date) => date.toISOString();

export function detail(row: WorkflowRow) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    active: row.active,
    graph: row.graph,
    updatedAt: iso(row.updatedAt),
  };
}

function runSummary(row: RunRow) {
  return {
    id: row.id,
    triggerNodeId: row.triggerNodeId,
    status: row.status,
    error: row.error,
    startedAt: iso(row.startedAt),
    endedAt: row.endedAt ? iso(row.endedAt) : null,
  };
}

function stepView(row: StepRow) {
  return {
    nodeId: row.nodeId,
    status: row.status,
    output: row.output ?? null,
    error: row.error,
    startedAt: iso(row.startedAt),
    endedAt: row.endedAt ? iso(row.endedAt) : null,
  };
}

function stepsOf(db: Database, runId: string): StepRow[] {
  return db
    .select()
    .from(workflowStep)
    .where(eq(workflowStep.workflowRunId, runId))
    .orderBy(asc(workflowStep.startedAt))
    .all();
}

export function runView(db: Database, row: RunRow) {
  return { ...runSummary(row), steps: stepsOf(db, row.id).map(stepView) };
}

function lastRun(db: Database, workflowId: string) {
  return db
    .select()
    .from(workflowRun)
    .where(eq(workflowRun.workflowId, workflowId))
    .orderBy(desc(workflowRun.startedAt))
    .limit(1)
    .get();
}

export function summary(db: Database, row: WorkflowRow) {
  const latest = lastRun(db, row.id);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    active: row.active,
    updatedAt: iso(row.updatedAt),
    lastRun: latest ? runSummary(latest) : null,
  };
}

export function proposalView(row: typeof workflowProposal.$inferSelect) {
  return {
    id: row.id,
    workflowId: row.workflowId,
    agentMemberId: row.agentMemberId,
    name: row.name,
    description: row.description,
    graph: row.graph,
    status: row.status,
    createdAt: iso(row.createdAt),
    decidedByMemberId: row.decidedByMemberId,
    decidedAt: row.decidedAt ? iso(row.decidedAt) : null,
  };
}
