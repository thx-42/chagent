import { z } from "zod";
import {
  agentHeartbeatSchema,
  handleSchema,
  manageReportsSchema,
} from "./agent.ts";

/**
 * What a human grants an agent around the org chart (D-082, D-087); its place
 * in the chart belongs to its seat (D-129).
 */
export const agentHierarchySchema = z.strictObject({
  directLine: handleSchema.nullable(),
  heartbeat: agentHeartbeatSchema.nullable(),
  manageReports: manageReportsSchema.nullable(),
});

export type AgentHierarchy = z.infer<typeof agentHierarchySchema>;
