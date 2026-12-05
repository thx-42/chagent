import type { CaldavSensorConfig } from "@chagent/shared";
import { and, eq, gte, isNull } from "drizzle-orm";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { calendarEntry, calendarFire, sensor } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { createVault } from "../vault/vault.ts";
import {
  type CalendarEvent,
  calendarWindow,
  connectionOf,
  type listEvents,
} from "./caldav.ts";
import {
  type CalendarListener,
  calendarListeners,
} from "./sensor-listeners.ts";
import type { SensorRow } from "./sensor-store.ts";
import type { WorkflowService } from "./workflows.ts";

type Vault = ReturnType<typeof createVault>;

export type CalendarWatchDeps = {
  db: Database;
  vault: Vault;
  workflows: Pick<WorkflowService, "launch">;
  logger: Pick<Logger, "error" | "warn">;
  /** The calendar reader; tests replace it. */
  listCalendar: typeof listEvents;
};

export type CalendarRow = SensorRow & { config: CaldavSensorConfig };

type EntryRow = typeof calendarEntry.$inferSelect;

const everyMs = 60_000;
const windowMs = 15 * everyMs;

export function isCaldav(row: SensorRow): row is CalendarRow {
  return row.config.kind === "caldav";
}

export function isCalendarDue(row: CalendarRow, now: Date): boolean {
  if (row.checkedAt === null) return true;
  return (
    now.getTime() >= row.checkedAt.getTime() + row.config.everyMinutes * everyMs
  );
}

function errorCode(error: unknown): string {
  return error instanceof AppError ? error.code : "INTERNAL";
}

function recordFailure(
  deps: CalendarWatchDeps,
  row: CalendarRow,
  now: Date,
  error: unknown,
): void {
  const code = errorCode(error);
  deps.db
    .update(sensor)
    .set({ checkedAt: now, error: code })
    .where(eq(sensor.id, row.id))
    .run();
  // No error object: its text could carry what the reader was given.
  deps.logger.error(
    { code, sensorId: row.id, workspaceId: row.workspaceId },
    "calendar check failed",
  );
}

/** Future entries not fired yet make room for the events just read. */
function replaceEntries(
  deps: CalendarWatchDeps,
  row: CalendarRow,
  events: CalendarEvent[],
  now: Date,
): void {
  deps.db
    .delete(calendarEntry)
    .where(
      and(
        eq(calendarEntry.sensorId, row.id),
        gte(calendarEntry.startsAt, now),
        isNull(calendarEntry.firedAt),
      ),
    )
    .run();
  for (const event of events) {
    deps.db
      .insert(calendarEntry)
      .values({
        id: newId(),
        workspaceId: row.workspaceId,
        sensorId: row.id,
        uid: event.uid,
        title: event.title,
        startsAt: event.start,
        endsAt: event.end,
        description: event.description,
      })
      .onConflictDoUpdate({
        target: [
          calendarEntry.sensorId,
          calendarEntry.uid,
          calendarEntry.startsAt,
        ],
        set: {
          title: event.title,
          endsAt: event.end,
          description: event.description,
        },
      })
      .run();
  }
}

/** Reads the next two weeks and stores them; failures land in `sensor.error`. */
export async function checkCalendarSensor(
  deps: CalendarWatchDeps,
  row: CalendarRow,
  now: Date,
): Promise<void> {
  try {
    const password = deps.vault.resolve(row.workspaceId, row.config.password);
    const events = await deps.listCalendar(
      connectionOf(row.config, password),
      calendarWindow(now),
    );
    replaceEntries(deps, row, events, now);
    deps.db
      .update(sensor)
      .set({ checkedAt: now, error: null })
      .where(eq(sensor.id, row.id))
      .run();
  } catch (error) {
    recordFailure(deps, row, now, error);
  }
}

function isWithinWindow(
  entry: EntryRow,
  listener: CalendarListener,
  now: Date,
): boolean {
  const due = entry.startsAt.getTime() - listener.minutesBefore * everyMs;
  const elapsed = now.getTime() - due;
  return elapsed >= 0 && elapsed < windowMs;
}

function alreadyFired(
  deps: CalendarWatchDeps,
  entry: EntryRow,
  listener: CalendarListener,
): boolean {
  const found = deps.db
    .select({ entryId: calendarFire.entryId })
    .from(calendarFire)
    .where(
      and(
        eq(calendarFire.entryId, entry.id),
        eq(calendarFire.workflowId, listener.workflowId),
        eq(calendarFire.nodeId, listener.nodeId),
      ),
    )
    .get();
  return found !== undefined;
}

function markFired(
  deps: CalendarWatchDeps,
  entry: EntryRow,
  listener: CalendarListener,
  now: Date,
): void {
  deps.db
    .insert(calendarFire)
    .values({
      entryId: entry.id,
      workflowId: listener.workflowId,
      nodeId: listener.nodeId,
    })
    .onConflictDoNothing()
    .run();
  deps.db
    .update(calendarEntry)
    .set({ firedAt: now })
    .where(and(eq(calendarEntry.id, entry.id), isNull(calendarEntry.firedAt)))
    .run();
}

function outputOf(entry: EntryRow): Record<string, string> {
  return {
    title: entry.title,
    start: entry.startsAt.toISOString(),
    end: entry.endsAt.toISOString(),
    description: entry.description,
  };
}

async function launchFor(
  deps: CalendarWatchDeps,
  row: CalendarRow,
  entry: EntryRow,
  listener: CalendarListener,
  now: Date,
): Promise<void> {
  await deps.workflows.launch({
    workspaceId: row.workspaceId,
    workflowId: listener.workflowId,
    nodeId: listener.nodeId,
    output: outputOf(entry),
  });
  markFired(deps, entry, listener, now);
}

/** Launches every trigger whose lead time just came, once per node. */
export async function fireDueEvents(
  deps: CalendarWatchDeps,
  row: CalendarRow,
  now: Date,
): Promise<void> {
  const listeners = calendarListeners(deps.db, row.workspaceId, row.id);
  if (listeners.length === 0) return;
  const entries = deps.db
    .select()
    .from(calendarEntry)
    .where(eq(calendarEntry.sensorId, row.id))
    .all();
  for (const entry of entries) {
    for (const listener of listeners) {
      if (!isWithinWindow(entry, listener, now)) continue;
      if (alreadyFired(deps, entry, listener)) continue;
      try {
        await launchFor(deps, row, entry, listener, now);
      } catch (error) {
        deps.logger.error(
          {
            code: errorCode(error),
            sensorId: row.id,
            workflowId: listener.workflowId,
          },
          "workflow launch failed",
        );
      }
    }
  }
}
