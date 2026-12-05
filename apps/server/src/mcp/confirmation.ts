import type { ToolDecision } from "@chagent/shared";
import { z } from "zod";

/**
 * A server asking the human to confirm a call before it answers (MCP
 * 2026-07-28 `input_required`, as Google Workspace does): what to show, and
 * what to send back with the same call.
 */
export const mcpConfirmationSchema = z.object({
  message: z.string(),
  /** The id the server gave its question. */
  key: z.string(),
  /** The field of the form that carries the choice. */
  field: z.string(),
  choices: z.array(z.string()),
  /** Opaque, sent back as received. */
  requestState: z.string().optional(),
});

export type McpConfirmation = z.infer<typeof mcpConfirmationSchema>;

/** What a retried call carries. */
export type McpAnswer = {
  inputResponses: Record<
    string,
    { action: "accept"; content: Record<string, string> }
  >;
  requestState?: string;
};

const allowOnce = "ALLOW_ONCE";
const allowTool = "ALLOW_TOOL_ALWAYS";
const messageLimit = 4000;

const requestSchema = z.object({
  method: z.literal("elicitation/create"),
  params: z.object({
    message: z.string(),
    requestedSchema: z.object({
      properties: z.record(
        z.string(),
        z.object({ enum: z.array(z.string()).optional() }),
      ),
    }),
  }),
});

const resultSchema = z.object({
  inputRequests: z.record(z.string(), requestSchema),
  requestState: z.string().optional(),
});

/**
 * Reads an `input_required` result as an allow-or-deny question; undefined
 * for anything else a server could ask, which chagent cannot answer.
 */
export function readConfirmation(result: unknown): McpConfirmation | undefined {
  const parsed = resultSchema.safeParse(result);
  if (!parsed.success) return undefined;
  const [first, ...others] = Object.entries(parsed.data.inputRequests);
  if (!first || others.length > 0) return undefined;
  const [key, { params }] = first;
  const [property, ...more] = Object.entries(params.requestedSchema.properties);
  if (!property || more.length > 0) return undefined;
  const [field, { enum: choices = [] }] = property;
  if (!choices.includes(allowOnce)) return undefined;
  const { requestState } = parsed.data;
  return {
    message: params.message.slice(0, messageLimit),
    key,
    field,
    choices,
    ...(requestState !== undefined && { requestState }),
  };
}

/** The retry of a call a human allowed; a refusal is never sent. */
export function confirmationAnswer(
  confirmation: McpConfirmation,
  decision: Exclude<ToolDecision["decision"], "deny">,
): McpAnswer {
  const { key, field, choices, requestState } = confirmation;
  const choice =
    decision === "always" && choices.includes(allowTool)
      ? allowTool
      : allowOnce;
  return {
    inputResponses: {
      [key]: { action: "accept", content: { [field]: choice } },
    },
    ...(requestState !== undefined && { requestState }),
  };
}
