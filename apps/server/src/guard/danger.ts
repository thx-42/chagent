import { randomBytes } from "node:crypto";
import type { Locale } from "@felis/shared";
import { z } from "zod";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { speakerIn } from "../providers/account.ts";
import { askWithoutTools, type ToollessDeps } from "../runs/toolless.ts";
import { type Entered, enteredRun } from "./entered.ts";

/** The guard's reading of a dangerous action: allowed, or a doubt (D-227). */
export const dangerAnswerSchema = z.strictObject({
  source: z.string(),
  why: z.string(),
  how: z.string().optional(),
  verdict: z.enum(["allow", "doubt"]),
  reason: z.string(),
});

const reasonLimit = 300;
const actionLimit = 4000;

export type DangerCall = { toolName: string; input: unknown; summary: string };

type Job = {
  runId: string;
  threadId: string;
  workspaceId: string;
  agentMemberId: string;
};

/**
 * What the guard reads before a dangerous action: who started the work, what
 * the humans asked, the action, and every outside text that reached the run,
 * fenced by a nonce they cannot know (the same defence as the quarantine).
 */
export function dangerPrompt(
  entered: Pick<Entered, "request" | "outside" | "origin">,
  call: DangerCall,
  locale: Locale,
): { instructions: string; message: string } {
  const tag = `outside-${randomBytes(8).toString("hex")}`;
  const outside = entered.outside
    .map((text) => `<${tag}>\n${text}\n</${tag}>`)
    .join("\n\n");
  return {
    instructions: translate(locale, "runs:model.guard.danger.instructions", {
      tag,
    }),
    message: translate(locale, "runs:model.guard.danger.message", {
      origin: translate(locale, `runs:model.guard.origin.${entered.origin}`),
      request:
        entered.request.trim() ||
        translate(locale, "runs:model.guard.noRequest"),
      tool: call.toolName,
      action: JSON.stringify(call.input ?? {}).slice(0, actionLimit),
      summary: call.summary,
      outside: outside || translate(locale, "runs:model.guard.noOutside"),
    }),
  };
}

/** Why the guard doubts, or undefined when the action may go. */
export async function doubtOf(
  deps: ToollessDeps,
  job: Job,
  entered: Entered,
  call: DangerCall,
  locale: Locale,
): Promise<string | undefined> {
  const { instructions, message } = dangerPrompt(entered, call, locale);
  try {
    const raw = await askWithoutTools(deps, {
      workspaceId: job.workspaceId,
      agentMemberId: job.agentMemberId,
      userId: speakerIn(deps.db, job.threadId),
      instructions,
      message,
      schema: dangerAnswerSchema,
      locale,
      signal: AbortSignal.timeout(120_000),
    });
    const answer = dangerAnswerSchema.parse(raw);
    if (answer.verdict === "allow") return undefined;
    return (
      answer.reason.trim().slice(0, reasonLimit) ||
      translate(locale, "runs:model.guard.noReason")
    );
  } catch (error) {
    // A guard that cannot read counts as a doubt, never as a green light.
    const detail =
      error instanceof AppError
        ? error.code
        : error instanceof Error
          ? error.name
          : "unknown";
    return translate(locale, "runs:model.guard.failed", { detail });
  }
}

export { enteredRun };
