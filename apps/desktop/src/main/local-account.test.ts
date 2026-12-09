import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { probeInstance } from "./device-login.ts";
import { handleOf, localSession } from "./local-account.ts";

const port = 4790 + Math.floor(Math.random() * 100);
const origin = `http://localhost:${port}`;
let dir: string;
let server: ChildProcess;
// The keychain stands for itself here: what matters is that the password is sealed.
const cipher = {
  encrypt: (plain: string) => Buffer.from(plain).reverse(),
  decrypt: (sealed: Buffer) => Buffer.from(sealed).reverse().toString(),
};

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "chagent-local-"));
  server = spawn(
    process.execPath,
    [join(import.meta.dirname, "../../../server/src/main.ts")],
    {
      env: {
        ...process.env,
        CHAGENT_LISTEN: `127.0.0.1:${port}`,
        CHAGENT_ORIGIN: origin,
        CHAGENT_DATA_DIR: join(dir, "data"),
        CHAGENT_SETUP_TOKEN_FILE: join(dir, "setup.token"),
      },
      stdio: "ignore",
    },
  );
  for (let tries = 0; ; tries++) {
    try {
      await probeInstance(origin);
      break;
    } catch (error) {
      if (tries > 120) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}, 60_000);

afterAll(async () => {
  server.kill();
  await rm(dir, { recursive: true, force: true });
});

test("handles come from the Mac's account name", () => {
  expect(handleOf("Théo Babou")).toBe("theo_babou");
  expect(handleOf("42")).toBe("moi");
});

test("the app installs this Mac's instance, then signs in again by itself", async () => {
  const files = {
    setupToken: join(dir, "setup.token"),
    account: join(dir, "account.json"),
  };
  const first = await localSession(origin, files, cipher);
  const me = await fetch(`${origin}/api/me`, {
    headers: { authorization: `Bearer ${first}` },
  });
  expect(me.status).toBe(200);
  // The setup token is spent and gone; the password is kept sealed only.
  expect(existsSync(files.setupToken)).toBe(false);
  const stored = await readFile(files.account, "utf8");
  expect(stored).not.toContain(
    cipher.decrypt(Buffer.from(JSON.parse(stored).sealedPassword, "base64")),
  );

  const again = await localSession(origin, files, cipher);
  expect(again).not.toBe(first);
}, 60_000);
