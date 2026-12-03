import { mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { loadOrCreateKeyFile } from "./key-file.ts";

let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "chagent-key-"));
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

test("creates a private key once and keeps it", async () => {
  const path = join(directory, "sub", "vault.key");
  const [first, second] = await Promise.all([
    loadOrCreateKeyFile(path),
    loadOrCreateKeyFile(path),
  ]);
  expect(first).toHaveLength(32);
  expect(second).toEqual(first);
  expect(await loadOrCreateKeyFile(path)).toEqual(first);
  expect((await stat(path)).mode & 0o777).toBe(0o600);
  expect(await readdir(join(directory, "sub"))).toEqual(["vault.key"]);
});

test("refuses a damaged key file instead of replacing it", async () => {
  const path = join(directory, "vault.key");
  await writeFile(path, "damaged");
  await expect(loadOrCreateKeyFile(path)).rejects.toMatchObject({
    code: "INVALID_KEY_FILE",
  });
});
