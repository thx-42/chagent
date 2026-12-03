import { z } from "zod";

export const handleSchema = z.string().regex(/^[a-z][a-z0-9_]{1,31}$/);

export const agentAppearanceSchema = z.strictObject({
  hue: z.number().int().min(0).max(359),
  pattern: z.enum(["solid", "stripes", "spots"]),
});

export const agentHeaderSchema = z.strictObject({
  handle: handleSchema,
  provider: z.string().min(1),
  model: z.string().min(1),
  name: z.string().min(1).max(64),
  description: z.string().max(280),
  appearance: agentAppearanceSchema,
});

export const agentFileSchema = z.object({
  header: agentHeaderSchema,
  body: z.string().max(20000),
});

export type AgentAppearance = z.infer<typeof agentAppearanceSchema>;
export type AgentHeader = z.infer<typeof agentHeaderSchema>;
export type AgentFile = z.infer<typeof agentFileSchema>;
