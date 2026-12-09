import type { GmailSensorConfig, ImapSensorConfig } from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { Logger } from "pino";
import type { Database } from "../db/database.ts";
import { sensor } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { createVault } from "../vault/vault.ts";
import { listEvents } from "./caldav.ts";
import {
  type CalendarWatchDeps,
  checkCalendarSensor,
  fireDueEvents,
  isCaldav,
  isCalendarDue,
} from "./calendar-watch.ts";
import { fetchNewGmail } from "./gmail.ts";
import {
  fetchNewMail,
  type ImapConnection,
  type ImapState,
  type Mail,
} from "./imap.ts";
import { sensorListeners } from "./sensor-listeners.ts";
import type { SensorRow } from "./sensor-store.ts";
import type { WorkflowService } from "./workflows.ts";

type Vault = ReturnType<typeof createVault>;

export type SensorWatchDeps = {
  db: Database;
  vault: Vault;
  workflows: Pick<WorkflowService, "launch">;
  logger: Pick<Logger, "error" | "warn">;
  now?: () => Date;
  /** The IMAP reader; tests replace it. */
  fetchMail?: typeof fetchNewMail;
  /** The Gmail reader; tests replace it. */
  fetchGmail?: typeof fetchNewGmail;
  /** The CalDAV reader; tests replace it. */
  listCalendar?: typeof listEvents;
};

type ImapRow = SensorRow & { config: ImapSensorConfig };
type MailRow = SensorRow & { config: ImapSensorConfig | GmailSensorConfig };

const everyMs = 60_000;

/** The stored JSON state as the IMAP reader expects it. */
function imapStateOf(state: Record<string, string> | null): ImapState | null {
  if (!state) return null;
  const lastUid = Number(state.lastUid);
  if (typeof state.uidValidity !== "string" || !Number.isFinite(lastUid)) {
    return null;
  }
  return { uidValidity: state.uidValidity, lastUid };
}

function storedState(state: ImapState): Record<string, string> {
  return { uidValidity: state.uidValidity, lastUid: String(state.lastUid) };
}

function isMail(row: SensorRow): row is MailRow {
  return row.config.kind === "imap" || row.config.kind === "gmail";
}

function isDue(row: MailRow, now: Date): boolean {
  if (row.checkedAt === null) return true;
  return (
    now.getTime() >= row.checkedAt.getTime() + row.config.everyMinutes * everyMs
  );
}

function connectionOf(
  config: ImapSensorConfig,
  password: string,
): ImapConnection {
  return {
    host: config.host,
    port: config.port,
    secure: config.secure,
    user: config.user,
    password,
    mailbox: config.mailbox,
  };
}

function errorCode(error: unknown): string {
  return error instanceof AppError ? error.code : "INTERNAL";
}

function recordFailure(
  deps: SensorWatchDeps,
  row: MailRow,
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
    "sensor check failed",
  );
}

/** What a mail sensor read, and the state to keep for its next check. */
type MailRead = { state: Record<string, string>; mails: Mail[] };

async function readImap(
  deps: SensorWatchDeps,
  row: ImapRow,
): Promise<MailRead> {
  const fetchMail = deps.fetchMail ?? fetchNewMail;
  const password = deps.vault.resolve(row.workspaceId, row.config.password);
  const result = await fetchMail(
    connectionOf(row.config, password),
    imapStateOf(row.state),
  );
  return { state: storedState(result.state), mails: result.mails };
}

async function readGmail(
  deps: SensorWatchDeps,
  row: SensorRow & { config: GmailSensorConfig },
): Promise<MailRead> {
  const fetchGmail = deps.fetchGmail ?? fetchNewGmail;
  const { workspaceId, config } = row;
  const historyId = row.state?.historyId;
  const result = await fetchGmail(
    {
      clientId: config.google.clientId,
      clientSecret: deps.vault.resolve(workspaceId, config.google.clientSecret),
      refreshToken: deps.vault.resolve(workspaceId, config.password),
    },
    historyId ? { historyId } : null,
  );
  return { state: { historyId: result.state.historyId }, mails: result.mails };
}

function readMail(deps: SensorWatchDeps, row: MailRow): Promise<MailRead> {
  return row.config.kind === "gmail"
    ? readGmail(deps, { ...row, config: row.config })
    : readImap(deps, { ...row, config: row.config });
}

/** Reads one mailbox, stores where it stopped, and launches its workflows. */
async function checkSensor(
  deps: SensorWatchDeps,
  row: MailRow,
  now: Date,
): Promise<void> {
  let mails: Mail[];
  try {
    const result = await readMail(deps, row);
    deps.db
      .update(sensor)
      .set({ state: result.state, checkedAt: now, error: null })
      .where(eq(sensor.id, row.id))
      .run();
    mails = result.mails;
  } catch (error) {
    recordFailure(deps, row, now, error);
    return;
  }

  for (const mail of mails) {
    for (const listener of sensorListeners(
      deps.db,
      row.workspaceId,
      "mail",
      row.id,
    )) {
      try {
        await deps.workflows.launch({
          workspaceId: row.workspaceId,
          workflowId: listener.workflowId,
          nodeId: listener.nodeId,
          output: {
            from: mail.from,
            subject: mail.subject,
            content: mail.text,
          },
        });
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

function logFailure(
  deps: SensorWatchDeps,
  row: SensorRow,
  error: unknown,
): void {
  deps.logger.error(
    {
      code: errorCode(error),
      sensorId: row.id,
      workspaceId: row.workspaceId,
    },
    "sensor check failed",
  );
}

function calendarDeps(deps: SensorWatchDeps): CalendarWatchDeps {
  return {
    db: deps.db,
    vault: deps.vault,
    workflows: deps.workflows,
    logger: deps.logger,
    listCalendar: deps.listCalendar ?? listEvents,
  };
}

/** IMAP reads on their turn; calendars are refreshed, then always checked. */
async function runTick(deps: SensorWatchDeps, now: Date): Promise<void> {
  const calendars = calendarDeps(deps);
  for (const row of deps.db.select().from(sensor).all()) {
    if (isMail(row)) {
      if (!isDue(row, now)) continue;
      try {
        await checkSensor(deps, row, now);
      } catch (error) {
        logFailure(deps, row, error);
      }
      continue;
    }
    if (!isCaldav(row)) continue;
    try {
      if (isCalendarDue(row, now)) {
        await checkCalendarSensor(calendars, row, now);
      }
      await fireDueEvents(calendars, row, now);
    } catch (error) {
      logFailure(deps, row, error);
    }
  }
}

/** Polls IMAP sensors and launches the workflows that listen to them. */
export function createSensorWatch(deps: SensorWatchDeps): {
  tick(): Promise<void>;
  start(): void;
} {
  let running = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  const tick = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      await runTick(deps, deps.now ? deps.now() : new Date());
    } finally {
      running = false;
    }
  };

  const start = (): void => {
    if (timer !== undefined) return;
    timer = setInterval(() => {
      void tick().catch((error: unknown) => {
        deps.logger.warn(
          { code: errorCode(error) },
          "sensor watch tick failed",
        );
      });
    }, everyMs);
    timer.unref();
  };

  return { tick, start };
}
