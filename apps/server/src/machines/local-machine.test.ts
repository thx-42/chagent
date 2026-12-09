import type {
  MachineDescription,
  MachineUsage,
  SpawnerRequest,
  SpawnerResult,
} from "@chagent/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { SpawnerLink } from "../computers/link.ts";
import { machine } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { ensureLocalMachine, refreshLocalMachine } from "./local-machine.ts";

type LinkRequest = SpawnerRequest extends infer R
  ? R extends SpawnerRequest
    ? Omit<R, "id">
    : never
  : never;

const description: MachineDescription = {
  os: "linux",
  arch: "x64",
  cpus: 8,
  memoryBytes: 16_000_000_000,
  diskBytes: 500_000_000_000,
  dockerVersion: "27.3.1",
  gvisor: true,
  lanIsolated: true,
  isolation: "container",
};

const usage: MachineUsage = {
  cpuPercent: 12.5,
  memoryUsedBytes: 2_000_000_000,
  diskUsedBytes: 30_000_000_000,
};

function testLink(
  options: { fail?: boolean } = {},
): Pick<SpawnerLink, "request" | "connected"> {
  return {
    connected: () => true,
    async request<R extends LinkRequest>(
      request: R,
    ): Promise<SpawnerResult<R["type"]>> {
      if (options.fail) throw new Error("spawner unavailable");
      const result = request.type === "machine.describe" ? description : usage;
      return result as SpawnerResult<R["type"]>;
    },
  };
}

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeEach(async () => {
  database = await createTestDatabase();
});

afterEach(async () => {
  await database.cleanup();
});

test("creates the local machine once", () => {
  ensureLocalMachine(database.db, "Ce serveur");
  ensureLocalMachine(database.db, "Ce serveur");

  const rows = database.db.select().from(machine).all();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    id: "local",
    name: "Ce serveur",
    kind: "local",
    state: "offline",
    description: null,
    usage: null,
    reservedMemoryBytes: 2_147_483_648,
  });
});

test("stores the description and usage, then marks the machine online", async () => {
  ensureLocalMachine(database.db, "Ce serveur");

  await refreshLocalMachine(database.db, testLink());

  expect(database.db.select().from(machine).get()).toMatchObject({
    state: "online",
    description,
    usage,
  });
});

test("marks the machine offline when the spawner does not answer", async () => {
  ensureLocalMachine(database.db, "Ce serveur");
  await refreshLocalMachine(database.db, testLink());

  await refreshLocalMachine(database.db, testLink({ fail: true }));

  expect(database.db.select().from(machine).get()).toMatchObject({
    state: "offline",
    description,
    usage,
  });
});
