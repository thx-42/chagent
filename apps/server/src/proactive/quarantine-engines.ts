import { AppError } from "../errors.ts";
import { askWithoutTools, type ToollessDeps } from "../runs/toolless.ts";
import {
  type QuarantineReading,
  type QuarantineRequest,
  quarantinePrompt,
  readingSchema,
  toReading,
} from "./quarantine.ts";

export type QuarantineDeps = ToollessDeps;

/**
 * Reads outside content with the model of an agent, without any tool, and
 * returns only a checked description of it (D-081).
 */
export async function readInQuarantine(
  deps: QuarantineDeps,
  input: QuarantineRequest & {
    workspaceId: string;
    agentMemberId: string;
    signal: AbortSignal;
  },
): Promise<QuarantineReading> {
  const { instructions, message } = quarantinePrompt(input);
  let raw: unknown;
  try {
    raw = await askWithoutTools(deps, {
      workspaceId: input.workspaceId,
      agentMemberId: input.agentMemberId,
      instructions,
      message,
      schema: readingSchema(input),
      locale: input.locale,
      signal: input.signal,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new AppError("QUARANTINE_FAILED", "runs:errors.quarantineFailed", {
        cause: error,
      });
    }
    throw error;
  }
  return toReading(input, raw);
}
