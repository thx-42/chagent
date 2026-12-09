import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { type Cipher, InstanceStore } from "./instances.ts";

/** Stands in for the keychain: reversible, and never the plain token. */
const cipher: Cipher = {
  encrypt: (plain) => Buffer.from([...plain].reverse().join(""), "utf8"),
  decrypt: (sealed) => [...sealed.toString("utf8")].reverse().join(""),
};

let folder: string;
let store: InstanceStore;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "chagent-desktop-"));
  store = new InstanceStore(join(folder, "instances.json"), cipher);
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

test("a new Mac knows no instance", async () => {
  expect(await store.list()).toEqual([]);
  expect(await store.current()).toBeUndefined();
});

test("signing in remembers the instance, with its token sealed on disk", async () => {
  await store.signIn("https://kumo.studio", "old-token", 1);
  await store.signIn("https://chagent.teo.dev", "secret-token", 2);

  expect(await store.current()).toEqual({
    origin: "https://chagent.teo.dev",
    token: "secret-token",
  });
  expect((await store.list()).map((item) => item.origin)).toEqual([
    "https://chagent.teo.dev",
    "https://kumo.studio",
  ]);
  const onDisk = await readFile(join(folder, "instances.json"), "utf8");
  expect(onDisk).not.toContain("secret-token");
});

test("signing out forgets the token but keeps the address", async () => {
  await store.signIn("https://chagent.teo.dev", "secret-token", 1);
  await store.signOut("https://chagent.teo.dev");
  expect(await store.current()).toBeUndefined();
  expect(await store.list()).toEqual([
    { origin: "https://chagent.teo.dev", lastUsedAt: 1, signedIn: false },
  ]);
});
