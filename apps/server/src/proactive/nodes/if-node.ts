import type { WorkflowNode } from "@chagent/shared";
import { AppError } from "../../errors.ts";
import { workspaceLocale } from "../../i18n/workspace-locale.ts";
import {
  type QuarantineDeps,
  readInQuarantine,
} from "../quarantine-engines.ts";
import type { NodeOutcome, NodeRun } from "../workflow-run.ts";
import { memberByHandle } from "./member-lookup.ts";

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

/** A condition by rule: no model involved. */
export function runIfRule(run: NodeRun<IfNode>, rule: Rule): NodeOutcome {
  const yes = decide(rule, run.fill(rule.value));
  return { status: "done", output: {}, branch: yes ? "yes" : "no" };
}

/** What the parents brought, as "field: value" blocks for the reader. */
function contentOf(run: NodeRun<IfNode>): string {
  return run.parents
    .flatMap((id) => Object.entries(run.values.get(id) ?? {}))
    .map(([field, value]) => `${field}:\n${value}`)
    .join("\n\n");
}

/**
 * A condition: by rule, or a yes/no question read in quarantine by an
 * agent's model, without tools (the parents may carry outside content).
 */
export async function runIf(
  deps: QuarantineDeps,
  run: NodeRun<IfNode>,
): Promise<NodeOutcome> {
  const { config } = run.node;
  if (config.mode === "rule") return runIfRule(run, config);
  const reader = memberByHandle(
    deps.db,
    run.workspaceId,
    config.agent,
    "agent",
  );
  const reading = await readInQuarantine(deps, {
    content: contentOf(run),
    fields: [],
    question: run.fill(config.question),
    locale: workspaceLocale(deps.db, run.workspaceId),
    workspaceId: run.workspaceId,
    agentMemberId: reader.id,
    signal: run.signal,
  });
  // No clear answer is not a yes.
  return {
    status: "done",
    output: {},
    branch: reading.answer === true ? "yes" : "no",
  };
}
