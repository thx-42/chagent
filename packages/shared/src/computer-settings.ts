import { z } from "zod";
import { computerStateSchema } from "./computer.ts";

/** An agent's right to the computers, as its page shows it. */
export const computerStatusSchema = z.object({
  /** False when no spawner is configured on this instance. */
  available: z.boolean(),
  enabled: z.boolean(),
  access: z.enum(["full", "ask"]),
  /** The computer whose screen is the agent's: only one it may use. */
  computerId: z.string().nullable(),
  /** Every computer of its workspace, and whether it may use it. */
  computers: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullable(),
      number: z.number().int().positive(),
      allowed: z.boolean(),
    }),
  ),
  state: computerStateSchema,
  /** A human holds that computer: the agent's actions wait. */
  takenOver: z.boolean(),
  /** The agent uses it right now. */
  using: z.boolean(),
  /** The agent waits in line for a computer. */
  waiting: z.boolean(),
});

/** Power zone: only a human changes it, from the agent's page. */
export const computerSettingsSchema = z.strictObject({
  enabled: z.boolean(),
  access: z.enum(["full", "ask"]),
});

/** Power zone: whether one agent may use one computer. */
export const computerRightSchema = z.strictObject({ allowed: z.boolean() });

export const computerControlSchema = z.strictObject({
  action: z.enum(["start", "stop", "reset", "take", "give"]),
});

/** One computer of the workspace, shared by its agents. */
export const workspaceComputerSchema = z.object({
  id: z.string(),
  /** Null: the screen names it « Computer <number> ». */
  name: z.string().nullable(),
  number: z.number().int().positive(),
  state: computerStateSchema,
  /** The agent (its agent id) using it now. */
  holderAgentId: z.string().nullable(),
  takenOver: z.boolean(),
  lastUsedAt: z.number(),
  /** The agents (agent ids) a human allowed to use it. */
  agentIds: z.array(z.string()),
});

export const computerListSchema = z.object({
  available: z.boolean(),
  computers: z.array(workspaceComputerSchema),
  /** Agents (agent ids) waiting for a computer, first in line first. */
  waiting: z.array(z.string()),
});

export const computerNameSchema = z.strictObject({
  name: z.string().trim().min(1).max(60).nullable(),
});

export type WorkspaceComputer = z.infer<typeof workspaceComputerSchema>;
export type ComputerList = z.infer<typeof computerListSchema>;
export type ComputerStatus = z.infer<typeof computerStatusSchema>;
export type ComputerSettings = z.infer<typeof computerSettingsSchema>;
export type ComputerControlInput = z.infer<typeof computerControlSchema>;
