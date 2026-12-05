import { z } from "zod";
import { agentAppearanceSchema } from "./appearance.ts";
import { agentMcpSchema } from "./mcp.ts";

export const handleSchema = z.string().regex(/^[a-z][a-z0-9_]{1,31}$/);

/** The agent's role, shown under its name: "Travel assistant". */
export const agentTitleSchema = z.string().trim().max(40);

/** What it does, in one line, shown on its profile. */
export const agentTaglineSchema = z
  .string()
  .trim()
  .max(120)
  .regex(/^[^\r\n]*$/, "must fit on one line");

/** Reasoning effort levels, lightest first. */
export const fixedEfforts = ["low", "medium", "high", "xhigh"] as const;
export const fixedEffortSchema = z.enum(fixedEfforts);
/** A fixed level, or chosen per step by chagent up to `effortMax`. */
export const effortSchema = z.enum([...fixedEfforts, "auto"]);
export type FixedEffort = z.infer<typeof fixedEffortSchema>;
export type Effort = z.infer<typeof effortSchema>;

/** A provider the agent may hand a task to, and the model used there. */
export const agentDelegateSchema = z.strictObject({
  provider: z.string().min(1).max(64),
  model: z.string().min(1).max(200),
});

export const agentDelegatesSchema = z.array(agentDelegateSchema).max(16);

export const delegateSettingsSchema = z.strictObject({
  delegates: agentDelegatesSchema,
});

export type AgentDelegate = z.infer<typeof agentDelegateSchema>;

export const agentHeaderSchema = z.strictObject({
  handle: handleSchema,
  provider: z.string().min(1),
  model: z.string().min(1),
  /** Power zone: reasoning effort; the model's default when absent. */
  effort: effortSchema.optional(),
  /** Power zone: the most `auto` may spend. */
  effortMax: fixedEffortSchema.optional(),
  name: z.string().min(1).max(64),
  title: z.string().max(40).optional(),
  description: z.string().max(280),
  appearance: agentAppearanceSchema,
  /** Set until a human applies the agent's first profile. */
  nascent: z.literal(true).optional(),
  /** Power zone: the agent has its own computer. */
  computer: z.literal(true).optional(),
  /** Power zone: ask before each command and write; full access when absent. */
  access: z.literal("ask").optional(),
  /** Power zone: MCP servers given to the agent. */
  mcp: z.array(agentMcpSchema).max(64).optional(),
  /** Power zone: the providers temporary sub-agents may run on. */
  delegates: agentDelegatesSchema.optional(),
});

export const agentFileSchema = z.object({
  header: agentHeaderSchema,
  body: z.string().max(20000),
});

export type AgentHeader = z.infer<typeof agentHeaderSchema>;
export type AgentFile = z.infer<typeof agentFileSchema>;
