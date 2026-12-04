import { z } from "zod";
import { handleSchema } from "./agent.ts";
import { agentAppearanceSchema, appearanceChangeSchema } from "./appearance.ts";

/** Answers an agent offers to tick under its question. */
export const choicesCardSchema = z.object({
  kind: z.literal("choices"),
  question: z.string().min(1).max(500),
  options: z.array(z.string().min(1).max(80)).min(1).max(12),
  multiple: z.boolean(),
  /** What the agent's cat would look like so far. */
  appearance: appearanceChangeSchema.optional(),
  /** The human passed it without answering; the agent is told so. */
  dismissed: z.boolean().optional(),
});

/** An identity the agent proposes; nothing changes until a human applies it. */
export const profileCardSchema = z.object({
  kind: z.literal("profile"),
  name: z.string().min(1).max(64),
  handle: handleSchema,
  title: z.string().max(40).optional(),
  description: z.string().max(280),
  instructions: z.string().max(20000),
  appearance: agentAppearanceSchema,
  applied: z.boolean(),
});

export const cardSchema = z.discriminatedUnion("kind", [
  choicesCardSchema,
  profileCardSchema,
]);

export const birthSchema = z.strictObject({
  provider: z.string().min(1),
  model: z.string().min(1),
});

export const birthResponseSchema = z.object({
  agentId: z.string(),
  threadId: z.string(),
});

export const applyProfileSchema = z.strictObject({
  name: z.string().trim().min(1).max(64),
  handle: handleSchema,
  appearance: agentAppearanceSchema,
  /** The proposal being accepted, which also brings its description. */
  messageId: z.string().min(1).optional(),
});

export type ChoicesCard = z.infer<typeof choicesCardSchema>;
export type ProfileCard = z.infer<typeof profileCardSchema>;
export type Card = z.infer<typeof cardSchema>;
export type Birth = z.infer<typeof birthSchema>;
export type BirthResponse = z.infer<typeof birthResponseSchema>;
export type ApplyProfile = z.infer<typeof applyProfileSchema>;
