import type { WorkflowNode } from "@chagent/shared";
import { AppError } from "../../errors.ts";
import type { NodeOutcome, NodeRun } from "../workflow-run.ts";

type IfNode = Extract<WorkflowNode, { type: "if" }>;
type Rule = Extract<IfNode["config"], { mode: "rule" }>;

function matches(pattern: string, value: string): boolean {
  try {
    return new RegExp(pattern).test(value);
  } catch (cause) {
    throw new AppError("IF_BAD_PATTERN", "runs:errors.ifBadPattern", {
      cause,
    });
  }
}

function numberOf(text: string): number {
  const trimmed = text.trim();
  const parsed = Number(trimmed);
  // Number("") is 0: an empty value is not a number either.
  if (trimmed === "" || Number.isNaN(parsed)) {
    throw new AppError("IF_NOT_NUMBER", "runs:errors.ifNotNumber");
  }
  return parsed;
}

function decide(rule: Rule, value: string): boolean {
  const { expected, operator } = rule;
  switch (operator) {
    case "equals":
      return value.trim() === expected.trim();
    case "contains":
      return value.includes(expected);
    case "matches":
      return matches(expected, value);
    case "gt":
      return numberOf(value) > numberOf(expected);
    case "lt":
      return numberOf(value) < numberOf(expected);
  }
}

/** A condition by rule; one asked to a model has its own handler. */
export async function runIfRule(run: NodeRun<IfNode>): Promise<NodeOutcome> {
  const { config } = run.node;
  if (config.mode !== "rule") {
    throw new AppError("NODE_UNSUPPORTED", "runs:errors.nodeUnsupported", {
      params: { node: run.node.id },
    });
  }
  const yes = decide(config, run.fill(config.value));
  return { status: "done", output: {}, branch: yes ? "yes" : "no" };
}
