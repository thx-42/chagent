import { setTimeout as sleep } from "node:timers/promises";
import type { WorkflowNode } from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { Database } from "../../db/database.ts";
import { workspace } from "../../db/schema.ts";
import type { NodeOutcome, NodeRun } from "../workflow-run.ts";

type WaitNode = Extract<WorkflowNode, { type: "wait" }>;

/** Milliseconds until the next HH:MM in the workspace's time zone. */
export function untilNext(clock: string, timezone: string, now: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const [hours = 0, minutes = 0] = clock.split(":").map(Number);
  const nowSeconds =
    value("hour") * 3600 + value("minute") * 60 + value("second");
  const target = hours * 3600 + minutes * 60;
  const seconds = (target - nowSeconds + 86_400) % 86_400 || 86_400;
  return seconds * 1000;
}

/**
 * Holds the branch for a while; a stopped run stops waiting. After a
 * restart, the run resumes and the wait ends when it would have (tranche 8).
 */
export async function runWaitNode(
  deps: { db: Database; now?: () => Date },
  run: NodeRun<WaitNode>,
): Promise<NodeOutcome> {
  const { config } = run.node;
  const timezone =
    deps.db
      .select({ timezone: workspace.timezone })
      .from(workspace)
      .where(eq(workspace.id, run.workspaceId))
      .get()?.timezone ?? "UTC";
  const now = deps.now?.() ?? new Date();
  // Resumed after a restart: the wait counts from when it first began.
  const began = run.startedAt ?? now;
  const total =
    "minutes" in config
      ? config.minutes * 60_000
      : untilNext(config.until, timezone, began);
  const ms = Math.max(0, began.getTime() + total - now.getTime());
  await sleep(ms, undefined, { signal: run.signal });
  return { status: "done", output: {} };
}
