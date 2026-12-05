import { z } from "zod";
import {
  agentHeartbeatSchema,
  handleSchema,
  manageReportsSchema,
} from "./agent.ts";

/** An agent's place in the org chart, as a human sets it (D-082, D-087). */
export const agentHierarchySchema = z.strictObject({
  reportsTo: handleSchema.nullable(),
  directLine: handleSchema.nullable(),
  heartbeat: agentHeartbeatSchema.nullable(),
  manageReports: manageReportsSchema.nullable(),
});

export type AgentHierarchy = z.infer<typeof agentHierarchySchema>;
