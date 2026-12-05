import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { workflow } from "../db/schema.ts";

/** A workflow that watches a sensor, and the trigger node it starts from. */
export type SensorListener = {
  workflowId: string;
  nodeId: string;
};

/**
 * The active workflows of a workspace with a trigger of this kind on this
 * sensor, one entry per workflow: the first matching node starts the run.
 */
export function sensorListeners(
  db: Database,
  workspaceId: string,
  kind: "mail" | "webhook",
  sensorId: string,
): SensorListener[] {
  return db
    .select()
    .from(workflow)
    .where(
      and(eq(workflow.workspaceId, workspaceId), eq(workflow.active, true)),
    )
    .all()
    .flatMap((row) => {
      const node = row.graph.nodes.find(
        (candidate) =>
          candidate.type === kind && candidate.config.sensor === sensorId,
      );
      return node ? [{ workflowId: row.id, nodeId: node.id }] : [];
    });
}
