import { randomBytes } from "node:crypto";
import type {
  SaveSensor,
  SensorConfig,
  SensorHook,
  SensorView,
  SensorViewConfig,
} from "@chagent/shared";
import { sensorConfigSchema, sensorViewSchema } from "@chagent/shared";
import { and, asc, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { sensor } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { createVault } from "../vault/vault.ts";

type Vault = ReturnType<typeof createVault>;

export type SensorRow = typeof sensor.$inferSelect;

export type SaveSensorInput = {
  workspaceId: string;
  id?: string | undefined;
};

export type SavedSensor = {
  sensor: SensorRow;
  hook: SensorHook | undefined;
};

/** Where a sensor's secret lives in the vault. */
function secretName(id: string): string {
  return `sensor-${id}`;
}

/** The secret already in the vault, when the human left the secret out. */
function storedSecret(
  existing: SensorRow | undefined,
  kind: SaveSensor["config"]["kind"],
): string | undefined {
  if (!existing) return undefined;
  if (kind === "imap" || kind === "caldav") {
    return existing.config.kind === kind ? existing.config.password : undefined;
  }
  return existing.config.kind === "webhook"
    ? existing.config.secret
    : undefined;
}

function withSecret(
  config: SaveSensor["config"],
  ref: string,
  existing: SensorRow | undefined,
): SensorConfig {
  // A Google calendar stays signed in when its name or calendar changes.
  const google =
    existing?.config.kind === "caldav" ? existing.config.google : undefined;
  return sensorConfigSchema.parse(
    config.kind === "imap" || config.kind === "caldav"
      ? { ...config, password: ref, ...(google && { google }) }
      : { ...config, secret: ref },
  );
}

function withoutSecret(config: SensorConfig): SensorViewConfig {
  switch (config.kind) {
    case "imap": {
      const { password: _password, ...rest } = config;
      return rest;
    }
    case "caldav": {
      const { password: _password, google, ...rest } = config;
      return google ? { ...rest, google: { clientId: google.clientId } } : rest;
    }
    case "gmail": {
      const { password: _password, google, ...rest } = config;
      return { ...rest, google: { clientId: google.clientId } };
    }
    case "webhook": {
      const { secret: _secret, ...rest } = config;
      return rest;
    }
  }
}

export function sensorIn(
  db: Database,
  workspaceId: string,
  id: string,
): SensorRow {
  const row = db
    .select()
    .from(sensor)
    .where(and(eq(sensor.id, id), eq(sensor.workspaceId, workspaceId)))
    .get();
  if (!row) throw new AppError("SENSOR_NOT_FOUND", "api:errors.sensorNotFound");
  return row;
}

/** The sensor as the API shows it: no secret and no vault reference. */
export function sensorView(row: SensorRow): SensorView {
  return sensorViewSchema.parse({
    id: row.id,
    name: row.name,
    kind: row.config.kind,
    config: withoutSecret(row.config),
    error: row.error,
    checkedAt: row.checkedAt ? row.checkedAt.toISOString() : null,
  });
}

export function sensorViews(db: Database, workspaceId: string): SensorView[] {
  return db
    .select()
    .from(sensor)
    .where(eq(sensor.workspaceId, workspaceId))
    .orderBy(asc(sensor.createdAt))
    .all()
    .map(sensorView);
}

/** A Gmail inbox keeps its sign-in: only its name and rhythm change. */
function renameGmail(
  db: Database,
  workspaceId: string,
  existing: SensorRow | undefined,
  data: SaveSensor,
): SavedSensor {
  if (existing?.config.kind !== "gmail" || data.config.kind !== "gmail") {
    throw new AppError("INVALID_REQUEST", "api:errors.gmailSignInRequired");
  }
  const { user, everyMinutes } = data.config;
  const config = { ...existing.config, user, everyMinutes };
  db.update(sensor)
    .set({ name: data.name, config })
    .where(eq(sensor.id, existing.id))
    .run();
  return { sensor: sensorIn(db, workspaceId, existing.id), hook: undefined };
}

/**
 * Creates a sensor or replaces it: the plain secret goes to the vault under
 * `sensor-<id>` and only its reference stays in the config. A webhook created
 * without a secret gets a random one, returned once so the human can copy it.
 */
export function saveSensor(
  db: Database,
  vault: Vault,
  input: SaveSensorInput,
  data: SaveSensor,
): SavedSensor {
  const id = input.id ?? newId();
  const existing = input.id ? sensorIn(db, input.workspaceId, id) : undefined;
  if (existing && existing.config.kind !== data.config.kind) {
    throw new AppError("INVALID_REQUEST", "api:errors.sensorKindChanged");
  }

  if (data.config.kind === "gmail") {
    return renameGmail(db, input.workspaceId, existing, data);
  }

  const name = secretName(id);
  const kept = storedSecret(existing, data.config.kind);
  let ref: string;
  let hookSecret: string | undefined;
  if (data.config.kind === "imap" || data.config.kind === "caldav") {
    const password = data.config.password;
    if (password !== undefined) {
      ref = vault.set(input.workspaceId, name, password);
    } else if (kept !== undefined) {
      ref = kept;
    } else {
      throw new AppError(
        "INVALID_REQUEST",
        "api:errors.sensorPasswordRequired",
      );
    }
  } else if (data.config.secret !== undefined) {
    hookSecret = data.config.secret;
    ref = vault.set(input.workspaceId, name, hookSecret);
  } else if (kept !== undefined) {
    ref = kept;
  } else {
    hookSecret = randomBytes(32).toString("base64url");
    ref = vault.set(input.workspaceId, name, hookSecret);
  }
  const config = withSecret(data.config, ref, existing);

  if (existing) {
    db.update(sensor)
      .set({ name: data.name, config })
      .where(eq(sensor.id, id))
      .run();
  } else {
    db.insert(sensor)
      .values({
        id,
        workspaceId: input.workspaceId,
        name: data.name,
        config,
        createdAt: new Date(),
      })
      .run();
  }

  return {
    sensor: sensorIn(db, input.workspaceId, id),
    hook:
      existing === undefined && config.kind === "webhook"
        ? { url: `/hooks/${id}`, secret: hookSecret ?? "" }
        : undefined,
  };
}

/** Removes the sensor and its secret: nothing should outlive it in the vault. */
export function deleteSensor(
  db: Database,
  vault: Vault,
  workspaceId: string,
  id: string,
): void {
  sensorIn(db, workspaceId, id);
  vault.remove(workspaceId, secretName(id));
  vault.remove(workspaceId, `${secretName(id)}-client`);
  db.delete(sensor).where(eq(sensor.id, id)).run();
}
