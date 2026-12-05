import {
  type SaveSensor,
  saveSensorSchema,
  sensorCreatedSchema,
  sensorsSchema,
  sensorViewSchema,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { testMailbox } from "../proactive/imap.ts";
import {
  deleteSensor,
  saveSensor,
  sensorIn,
  sensorView,
  sensorViews,
} from "../proactive/sensor-store.ts";
import type { createVault } from "../vault/vault.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

type SensorContext = Context<SessionEnv>;
type Vault = ReturnType<typeof createVault>;

function requiredParam(context: SensorContext, name: string): string {
  const value = context.req.param(name);
  if (!value) throw new AppError("NOT_FOUND", "api:errors.notFound");
  return value;
}

function memberWorkspace(db: Database, context: SensorContext): string {
  const workspaceId = requiredParam(context, "ws");
  requireMember(db, context.var.userId, workspaceId);
  return workspaceId;
}

function list(db: Database, context: SensorContext) {
  const workspaceId = memberWorkspace(db, context);
  return context.json(
    sensorsSchema.parse({ sensors: sensorViews(db, workspaceId) }),
  );
}

function create(
  db: Database,
  vault: Vault,
  context: SensorContext,
  input: SaveSensor,
) {
  const workspaceId = memberWorkspace(db, context);
  const saved = saveSensor(db, vault, { workspaceId }, input);
  const created = {
    ...sensorView(saved.sensor),
    ...(saved.hook ? { hook: saved.hook } : {}),
  };
  return context.json(sensorCreatedSchema.parse(created), 201);
}

function update(
  db: Database,
  vault: Vault,
  context: SensorContext,
  input: SaveSensor,
) {
  const workspaceId = memberWorkspace(db, context);
  const id = requiredParam(context, "id");
  const saved = saveSensor(db, vault, { workspaceId, id }, input);
  return context.json(sensorViewSchema.parse(sensorView(saved.sensor)));
}

function remove(db: Database, vault: Vault, context: SensorContext) {
  const workspaceId = memberWorkspace(db, context);
  deleteSensor(db, vault, workspaceId, requiredParam(context, "id"));
  return context.body(null, 204);
}

/** The "Test" button: connects with the vault's password and counts messages. */
async function test(db: Database, vault: Vault, context: SensorContext) {
  const workspaceId = memberWorkspace(db, context);
  const row = sensorIn(db, workspaceId, requiredParam(context, "id"));
  if (row.config.kind !== "imap") {
    throw new AppError("SENSOR_NOT_IMAP", "api:errors.sensorNotImap");
  }
  const {
    kind: _kind,
    everyMinutes: _every,
    password: ref,
    ...rest
  } = row.config;
  try {
    const password = vault.resolve(workspaceId, ref);
    const result = await testMailbox({ ...rest, password });
    return context.json(result);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    // The reader's own message, but a 422: the sensor could not be tested.
    throw new AppError("SENSOR_TEST_FAILED", error.key, {
      params: error.params,
      cause: error,
    });
  }
}

export function sensorRoutes(db: Database, vault: Vault) {
  return new Hono<SessionEnv>()
    .get("/workspaces/:ws/sensors", (context) => list(db, context))
    .post("/workspaces/:ws/sensors", jsonBody(saveSensorSchema), (context) =>
      create(db, vault, context, context.req.valid("json")),
    )
    .put("/workspaces/:ws/sensors/:id", jsonBody(saveSensorSchema), (context) =>
      update(db, vault, context, context.req.valid("json")),
    )
    .delete("/workspaces/:ws/sensors/:id", (context) =>
      remove(db, vault, context),
    )
    .post("/workspaces/:ws/sensors/:id/test", (context) =>
      test(db, vault, context),
    );
}
