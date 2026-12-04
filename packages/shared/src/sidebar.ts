import { z } from "zod";
import {
  agentFileSchema,
  agentTaglineSchema,
  agentTitleSchema,
  effortSchema,
  fixedEffortSchema,
  handleSchema,
} from "./agent.ts";
import { agentAppearanceSchema } from "./appearance.ts";

export const createAgentSchema = z.strictObject({
  handle: handleSchema,
  name: z.string().trim().min(1).max(64),
  title: agentTitleSchema.optional(),
  description: agentTaglineSchema,
  appearance: agentAppearanceSchema,
  provider: z.string().min(1),
  model: z.string().min(1),
  effort: effortSchema.optional(),
  effortMax: fixedEffortSchema.optional(),
  body: z.string().max(20000),
});

export const updateAgentSchema = z.strictObject({
  name: z.string().trim().min(1).max(64),
  title: agentTitleSchema.optional(),
  description: agentTaglineSchema,
  appearance: agentAppearanceSchema,
  provider: z.string().min(1),
  model: z.string().min(1),
  effort: effortSchema.optional(),
  effortMax: fixedEffortSchema.optional(),
  body: z.string().max(20000),
});

export const agentSummarySchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  handle: z.string(),
  name: z.string(),
  title: z.string(),
  description: z.string(),
  appearance: agentAppearanceSchema,
  provider: z.string(),
  model: z.string(),
});

export const agentsSchema = z.object({ agents: z.array(agentSummarySchema) });

export const agentDetailSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  file: agentFileSchema,
});

export const createAgentResponseSchema = z.object({
  id: z.string(),
  channelId: z.string().optional(),
  threadId: z.string().optional(),
});

export const sidebarThreadSchema = z.object({
  id: z.string(),
  title: z.string(),
});

export const sidebarRoomSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  principalAgentMemberId: z.string().nullable(),
  threads: z.array(sidebarThreadSchema),
});

export const sidebarMemberSchema = z.object({
  id: z.string(),
  kind: z.enum(["human", "agent"]),
  handle: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable().optional(),
  agentId: z.string().optional(),
  appearance: agentAppearanceSchema.optional(),
  title: z.string().optional(),
  description: z.string().optional(),
  nascent: z.boolean().optional(),
});

export const sidebarSchema = z.object({
  rooms: z.array(sidebarRoomSchema),
  members: z.array(sidebarMemberSchema),
});

export type CreateAgent = z.infer<typeof createAgentSchema>;
export type UpdateAgent = z.infer<typeof updateAgentSchema>;
export type AgentSummary = z.infer<typeof agentSummarySchema>;
export type AgentDetail = z.infer<typeof agentDetailSchema>;
export type CreateAgentResponse = z.infer<typeof createAgentResponseSchema>;
export type Sidebar = z.infer<typeof sidebarSchema>;
export type SidebarRoom = z.infer<typeof sidebarRoomSchema>;
export type SidebarMember = z.infer<typeof sidebarMemberSchema>;
