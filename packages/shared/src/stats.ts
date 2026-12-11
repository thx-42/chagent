import { z } from "zod";

/** Tokens and turns over a span of time. */
export const tokenTotalsSchema = z.object({
  runs: z.number().int().nonnegative(),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
});

/** What `/stats` shows: the thread in figures (D-050). */
export const threadStatsSchema = z.object({
  messages: z.number().int().nonnegative(),
  humanMessages: z.number().int().nonnegative(),
  agentMessages: z.number().int().nonnegative(),
  totals: tokenTotalsSchema,
  toolCalls: z.number().int().nonnegative(),
  /** Time agents spent working, ended runs only. */
  workMs: z.number().int().nonnegative(),
  since: z.iso.datetime(),
});

/** A project in figures: its conversation and every session of it. */
export const projectStatsSchema = z.object({
  messages: z.number().int().nonnegative(),
  totals: tokenTotalsSchema,
  toolCalls: z.number().int().nonnegative(),
  /** Time agents spent working, ended runs only. */
  workMs: z.number().int().nonnegative(),
});

/** What `/usage` shows besides its provider's quotas (D-050). */
export const agentUsageSchema = z.object({
  /** Null when the agent's provider is gone. */
  providerId: z.string().nullable(),
  providerName: z.string(),
  /** A subscription has quotas to show (D-040, D-041). */
  subscription: z.boolean(),
  model: z.string(),
  today: tokenTotalsSchema,
  week: tokenTotalsSchema,
});

export type TokenTotals = z.infer<typeof tokenTotalsSchema>;
export type ThreadStats = z.infer<typeof threadStatsSchema>;
export type ProjectStats = z.infer<typeof projectStatsSchema>;
export type AgentUsage = z.infer<typeof agentUsageSchema>;
