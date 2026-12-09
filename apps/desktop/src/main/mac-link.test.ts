import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  createSignedInApp,
  testOrigin,
} from "../../../server/src/api/testing.ts";
import { requestCode, waitForApproval } from "./device-login.ts";
import { linkMac, loadLink, macFiles, spawnerUrl } from "./mac-link.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
let dir: string;

beforeEach(async () => {
  server = await createSignedInApp({ pairDevice: true });
  dir = await mkdtemp(join(tmpdir(), "chagent-mac-"));
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set("x-forwarded-for", "203.0.113.9");
    return server.app.request(url, { ...init, headers });
  });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await server.cleanup();
  await rm(dir, { recursive: true, force: true });
});

/** The app's token, as the sign-in leaves it. */
async function appToken(): Promise<string> {
  vi.useFakeTimers();
  const code = await requestCode(testOrigin);
  const token = waitForApproval(testOrigin, code, new AbortController().signal);
  await server.browser.get(`/api/auth/device?user_code=${code.user_code}`);
  await server.browser.post("/api/auth/device/approve", {
    userCode: code.user_code,
  });
  await vi.advanceTimersByTimeAsync(10_000);
  vi.useRealTimers();
  return token;
}

test("linking makes this Mac a machine and leaves its token for chagent-node only", async () => {
  const link = await linkMac({
    dir,
    origin: testOrigin,
    bearer: await appToken(),
    computerName: "MacBook-Air-de-Teo",
  });

  const machines = await server.browser.get("/api/instance/machines");
  const listed = (await machines.json()) as {
    machines: { id: string; name: string; kind: string }[];
  };
  expect(listed.machines).toContainEqual(
    expect.objectContaining({
      id: link.machineId,
      name: "MacBook-Air-de-Teo",
      kind: "device",
    }),
  );
  const files = macFiles(dir);
  expect((await stat(files.token)).mode & 0o777).toBe(0o600);
  expect((await readFile(files.token, "utf8")).length).toBeGreaterThan(20);
  expect(await loadLink(dir)).toEqual(link);
});

test("without the person's session, no Mac is linked", async () => {
  await expect(
    linkMac({ dir, origin: testOrigin, bearer: "nope", computerName: "x" }),
  ).rejects.toThrow();
  expect(await loadLink(dir)).toBeUndefined();
});

test("the spawner socket follows the instance's scheme", () => {
  expect(spawnerUrl("https://chagent.example")).toBe(
    "wss://chagent.example/spawner",
  );
  expect(spawnerUrl("http://localhost:4710")).toBe(
    "ws://localhost:4710/spawner",
  );
});
