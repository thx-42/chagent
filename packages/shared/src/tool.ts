import { z } from "zod";

/** The tools an agent with a computer can call. */
export const computerToolNames = ["bash", "read_file", "write_file"] as const;

export const toolCallStatusSchema = z.enum([
  /** Waiting for a human to allow or deny it. */
  "pending",
  "running",
  "done",
  "error",
  "denied",
]);

export const toolCallSchema = z.object({
  id: z.string(),
  runId: z.string(),
  toolName: z.enum(computerToolNames),
  /** What the line shows: the command, or the path. */
  summary: z.string(),
  status: toolCallStatusSchema,
  /** Output shown when the line is unfolded, already cut to a readable size. */
  output: z.string().nullable(),
  exitCode: z.number().int().nullable(),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime().nullable(),
});

export const toolDecisionSchema = z.strictObject({
  decision: z.enum(["allow", "deny", "always"]),
  /** Why it was denied, passed on to the agent. */
  reason: z.string().trim().max(2000).optional(),
});

export type ToolCallStatus = z.infer<typeof toolCallStatusSchema>;
export type ToolCall = z.infer<typeof toolCallSchema>;
export type ToolDecision = z.infer<typeof toolDecisionSchema>;
