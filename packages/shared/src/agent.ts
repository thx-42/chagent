import { z } from "zod";
import { agentAppearanceSchema } from "./appearance.ts";

export const handleSchema = z.string().regex(/^[a-z][a-z0-9_]{1,31}$/);

export const agentHeaderSchema = z.strictObject({
  handle: handleSchema,
  provider: z.string().min(1),
  model: z.string().min(1),
  name: z.string().min(1).max(64),
  description: z.string().max(280),
  appearance: agentAppearanceSchema,
  /** Set until a human applies the agent's first profile. */
  nascent: z.literal(true).optional(),
  /** Power zone: the agent has its own computer. */
  computer: z.literal(true).optional(),
  /** Power zone: ask before each command and write; full access when absent. */
  access: z.literal("ask").optional(),
});

export const agentFileSchema = z.object({
  header: agentHeaderSchema,
  body: z.string().max(20000),
});

export type AgentHeader = z.infer<typeof agentHeaderSchema>;
export type AgentFile = z.infer<typeof agentFileSchema>;
