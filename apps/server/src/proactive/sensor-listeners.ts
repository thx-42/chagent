import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { workflow } from "../db/schema.ts";

/** A workflow that watches a sensor, and the trigger node it starts from. */
export type SensorListener = {
  workflowId: string;
  nodeId: string;
};

/** A calendar trigger that watches a sensor, and when it wants to fire. */
export type CalendarListener = SensorListener & { minutesBefore: number };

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

/**
 * Every active calendar trigger of a workspace on this sensor, with its own
 * lead time: two nodes may watch the same event at different moments.
 */
export function calendarListeners(
  db: Database,
  workspaceId: string,
  sensorId: string,
): CalendarListener[] {
  return db
    .select()
    .from(workflow)
    .where(
      and(eq(workflow.workspaceId, workspaceId), eq(workflow.active, true)),
    )
    .all()
    .flatMap((row) =>
      row.graph.nodes.flatMap((node) =>
        node.type === "calendar" && node.config.sensor === sensorId
          ? [
              {
                workflowId: row.id,
                nodeId: node.id,
                minutesBefore: node.config.minutesBefore,
              },
            ]
          : [],
      ),
    );
}
