import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pino from "pino";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createTestDatabase } from "../db/testing.ts";
import { announceSetup } from "./announce-setup.ts";
import { assertTokenUsable, hashToken } from "./setup-token.ts";

let dir: string;
let db: Awaited<ReturnType<typeof createTestDatabase>>;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "chagent-setup-"));
  db = await createTestDatabase();
});

afterEach(async () => {
  await db.cleanup();
  await rm(dir, { recursive: true, force: true });
});

test("the Mac app finds a usable setup token that only its owner reads", async () => {
  const file = join(dir, "setup.token");
  await announceSetup(
    db.db,
    "http://localhost:4720",
    file,
    pino({ level: "silent" }),
  );
  const token = await readFile(file, "utf8");
  expect(() =>
    assertTokenUsable(db.db, hashToken(token), "setup"),
  ).not.toThrow();
  expect((await stat(file)).mode & 0o777).toBe(0o600);
});
