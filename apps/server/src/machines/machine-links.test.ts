import { createHash } from "node:crypto";
import pino from "pino";
import { afterEach, beforeEach, expect, test } from "vitest";
import { machine } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { createMachineLinks, type MachineLinks } from "./machine-links.ts";

const localToken = "local-token";

function addMachine(db: Parameters<typeof createMachineLinks>[0]["db"]) {
  const now = new Date();
  db.insert(machine)
    .values({
      id: "B",
      name: "B",
      kind: "ssh",
      state: "offline",
      updatedAt: now,
      createdAt: now,
    })
    .run();
}

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let links: MachineLinks;

beforeEach(async () => {
  database = await createTestDatabase();
  addMachine(database.db);
  links = createMachineLinks({
    db: database.db,
    localToken,
    logger: pino({ level: "silent" }),
  });
});

afterEach(async () => {
  await database.cleanup();
});

test("recognises the token it issued, and no other", () => {
  const token = links.issueToken("B");

  expect(links.machineOfToken(token)).toBe("B");
  expect(links.machineOfToken(`${token}x`)).toBeUndefined();
  expect(links.machineOfToken("another-token")).toBeUndefined();
});

test("the local machine keeps the token from its file", () => {
  expect(links.machineOfToken(localToken)).toBe("local");
});

test("the database stores only the token's hash", () => {
  const token = links.issueToken("B");

  const row = database.db
    .select({ hash: machine.spawnerTokenHash })
    .from(machine)
    .get();

  expect(row?.hash).toBe(
    createHash("sha256").update(token, "utf8").digest("hex"),
  );
  expect(row?.hash).not.toContain(token);
});
