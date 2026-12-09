import type { WorkflowNode } from "@chagent/shared";
import { workspaceLocale } from "../../i18n/workspace-locale.ts";
import type { QuarantineDeps } from "../quarantine-engines.ts";
import { readInQuarantine } from "../quarantine-engines.ts";
import type { NodeOutcome, NodeRun } from "../workflow-run.ts";
import { memberByHandle } from "./member-lookup.ts";

type QuarantineNode = Extract<WorkflowNode, { type: "quarantine" }>;

/** What the parents brought, as "field: value" blocks for the reader. */
function contentOf(run: NodeRun<QuarantineNode>): string {
  return run.parents
    .flatMap((id) => Object.entries(run.values.get(id) ?? {}))
    .map(([field, value]) => `${field}:\n${value}`)
    .join("\n\n");
}

/**
 * Has the agent's model read the outside content, without any tool, and
 * keeps only its structured reading: the raw text never goes further.
 */
export async function runQuarantineNode(
  deps: QuarantineDeps,
  run: NodeRun<QuarantineNode>,
): Promise<NodeOutcome> {
  const { config } = run.node;
  const reader = memberByHandle(
    deps.db,
    run.workspaceId,
    config.agent,
    "agent",
  );
  const reading = await readInQuarantine(deps, {
    content: contentOf(run),
    fields: config.fields,
    locale: workspaceLocale(deps.db, run.workspaceId),
    workspaceId: run.workspaceId,
    agentMemberId: reader.id,
    signal: run.signal,
  });
  return {
    status: "done",
    output: {
      title: reading.title,
      summary: reading.summary,
      ...reading.fields,
    },
  };
}
