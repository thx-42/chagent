import { z } from "zod";

/** A chief's change on one of its reports, as the org chart lists it (D-085). */
export const agentChangeSchema = z.object({
  id: z.string(),
  kind: z.enum(["create", "update", "retire"]),
  status: z.enum(["pending", "applied", "declined", "undone"]),
  chiefMemberId: z.string(),
  /** The report's handle and name, as the change sees it. */
  handle: z.string(),
  name: z.string(),
  agentId: z.string().nullable(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
});

export const agentChangesSchema = z.object({
  changes: z.array(agentChangeSchema),
});

export type AgentChangeView = z.infer<typeof agentChangeSchema>;
