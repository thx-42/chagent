import { z } from "zod";
import { cardSchema } from "./card.ts";

export const createThreadSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
});

/** What a message names apart from its text, by id (D-048, D-049). */
export const mentionsSchema = z.strictObject({
  /** Members: a named agent is woken up. */
  members: z.array(z.string().min(1)).max(10).default([]),
  /** Files sent earlier in the workspace, given to the agent. */
  files: z.array(z.string().min(1)).max(10).default([]),
  /** Skills the agent must apply for this turn. */
  skills: z.array(z.string().min(1).max(64)).max(5).default([]),
});

export const postMessageSchema = z.strictObject({
  bodyMd: z
    .string()
    .min(1)
    .max(20000)
    .refine((value) => value.trim().length > 0, {
      message: "empty body",
    }),
  mentions: mentionsSchema.optional(),
});

export const markReadSchema = z.strictObject({
  messageId: z.string().min(1),
});

export const threadSchema = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.iso.datetime(),
});

export const messageSchema = z.object({
  id: z.string(),
  authorMemberId: z.string(),
  bodyMd: z.string(),
  runId: z.string().nullable(),
  createdAt: z.iso.datetime(),
  card: cardSchema.nullable(),
  mentions: mentionsSchema,
});

export const messagesSchema = z.object({
  messages: z.array(messageSchema),
});

export const dmResponseSchema = z.object({
  channelId: z.string(),
  threadId: z.string(),
});

export const dmThreadSchema = z.object({
  id: z.string(),
  title: z.string(),
  unread: z.number().int().nonnegative(),
});

export const dmSchema = z.object({
  channelId: z.string(),
  workspaceId: z.string(),
  agentId: z.string(),
  unread: z.number().int().nonnegative(),
  threads: z.array(dmThreadSchema),
});

export const dmsSchema = z.object({
  dms: z.array(dmSchema),
});

export const handleAvailabilitySchema = z.object({
  available: z.boolean(),
});

export type CreateThread = z.infer<typeof createThreadSchema>;
export type Mentions = z.infer<typeof mentionsSchema>;
export type PostMessage = z.infer<typeof postMessageSchema>;
export type Thread = z.infer<typeof threadSchema>;
export type Message = z.infer<typeof messageSchema>;
export type DmResponse = z.infer<typeof dmResponseSchema>;
export type Dm = z.infer<typeof dmSchema>;
export type DmThread = z.infer<typeof dmThreadSchema>;
export type HandleAvailability = z.infer<typeof handleAvailabilitySchema>;
