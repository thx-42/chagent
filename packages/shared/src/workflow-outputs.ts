import type { WorkflowNode, WorkflowNodeType } from "./workflow-nodes.ts";

/**
 * The fields each kind of node leaves for the next ones, read as
 * `{{ node.field }}`. A quarantine node adds the fields it was asked for.
 */
export const workflowNodeOutputs = {
  schedule: ["time"],
  mail: ["from", "subject", "content"],
  webhook: ["body"],
  calendar: ["title", "start", "end", "description"],
  manual: ["by"],
  bash: ["output", "exit_code"],
  http: ["status", "body"],
  mcp: ["result"],
  read_file: ["content"],
  if: [],
  wait: [],
  agent: ["reply"],
  quarantine: ["title", "summary", "answer"],
  message: [],
  notify: [],
  calendar_event: [],
} as const satisfies Record<WorkflowNodeType, readonly string[]>;

/** The fields one node leaves, its quarantine fields included. */
export function outputsOf(node: WorkflowNode): readonly string[] {
  const fixed: readonly string[] = workflowNodeOutputs[node.type];
  return node.type === "quarantine" ? [...fixed, ...node.config.fields] : fixed;
}
