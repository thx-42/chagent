import { randomBytes } from "node:crypto";
import type { Locale } from "@chagent/shared";
import { z } from "zod";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import type { Verdict } from "../permissions/authorize.ts";
import { askWithoutTools, type ToollessDeps } from "../runs/toolless.ts";
import { type Entered, enteredRun } from "./entered.ts";

/** The guard's answer: the action follows the request, or it doubts. */
export const guardAnswerSchema = z.strictObject({
  verdict: z.enum(["clear", "doubt"]),
  reason: z.string(),
});

const reasonLimit = 300;
const actionLimit = 4000;

export type GuardCall = { toolName: string; input: unknown };

/**
 * What the guard reads. The outside texts sit between tags carrying a nonce
 * they cannot know, the same defence as the quarantine (D-081).
 */
export function guardPrompt(
  entered: Pick<Entered, "request" | "outside">,
  call: GuardCall,
  locale: Locale,
): { instructions: string; message: string } {
  const tag = `outside-${randomBytes(8).toString("hex")}`;
  const action = JSON.stringify(call.input ?? {}).slice(0, actionLimit);
  const outside = entered.outside
    .map((text) => `<${tag}>\n${text}\n</${tag}>`)
    .join("\n\n");
  return {
    instructions: translate(locale, "runs:model.guard.instructions", { tag }),
    message: translate(locale, "runs:model.guard.message", {
      request:
        entered.request.trim() ||
        translate(locale, "runs:model.guard.noRequest"),
      tool: call.toolName,
      action,
      outside,
    }),
  };
}

export type GuardDeps = ToollessDeps;

type Job = {
  runId: string;
  threadId: string;
  workspaceId: string;
  agentMemberId: string;
};

/** The guard's doubt, or undefined when the action may go on as decided. */
async function doubtOf(
  deps: GuardDeps,
  job: Job,
  call: GuardCall,
  entered: Entered,
  locale: Locale,
): Promise<string | undefined> {
  const { instructions, message } = guardPrompt(entered, call, locale);
  try {
    const raw = await askWithoutTools(deps, {
      workspaceId: job.workspaceId,
      agentMemberId: job.agentMemberId,
      instructions,
      message,
      schema: guardAnswerSchema,
      locale,
      signal: AbortSignal.timeout(120_000),
    });
    const answer = guardAnswerSchema.parse(raw);
    if (answer.verdict === "clear") return undefined;
    const reason = answer.reason.trim().slice(0, reasonLimit);
    return reason || translate(locale, "runs:model.guard.noReason");
  } catch (error) {
    // A guard that cannot read never lets an important action through: its
    // failure becomes the doubt the human reads.
    const detail =
      error instanceof AppError
        ? error.code
        : error instanceof Error
          ? error.name
          : "unknown";
    return translate(locale, "runs:model.guard.failed", { detail });
  }
}

export type Guarded = { verdict: Verdict; guard?: string | undefined };

/**
 * The hidden guard (D-094): an important action, in a run that outside text
 * has reached, is checked by the agent's model without any tool. A doubt
 * turns it into a question for the human, or a refusal when nobody can
 * answer. A run that only heard humans is not checked: nothing to fear.
 */
export async function guardCall(
  deps: GuardDeps,
  job: Job,
  call: GuardCall,
  input: { verdict: Verdict; locale: Locale },
): Promise<Guarded> {
  if (input.verdict === "deny") return { verdict: "deny" };
  const entered = enteredRun(deps.db, job);
  if (entered.outside.length === 0) return { verdict: input.verdict };
  const doubt = await doubtOf(deps, job, call, entered, input.locale);
  if (doubt === undefined) return { verdict: input.verdict };
  return { verdict: entered.noHuman ? "deny" : "ask", guard: doubt };
}
