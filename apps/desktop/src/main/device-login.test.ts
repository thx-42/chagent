import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  createSignedInApp,
  testOrigin,
} from "../../../server/src/api/testing.ts";
import {
  formatUserCode,
  LoginError,
  probeInstance,
  requestCode,
  waitForApproval,
} from "./device-login.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;

beforeEach(async () => {
  server = await createSignedInApp();
  // The app talks to a real chagent server, from one address like a Mac would.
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
});

/** Lets the polling loop run while fake time passes. */
async function elapse(ms: number): Promise<void> {
  for (let passed = 0; passed < ms; passed += 1000) {
    await vi.advanceTimersByTimeAsync(1000);
  }
}

test("a chagent instance answers the probe, another site does not", async () => {
  await expect(probeInstance(testOrigin)).resolves.toBeUndefined();
  vi.stubGlobal("fetch", () => Promise.resolve(new Response("<html>")));
  await expect(probeInstance(testOrigin)).rejects.toMatchObject({
    reason: "not-chagent",
  });
});

test("the app keeps polling until the owner approves, then holds a working token", async () => {
  vi.useFakeTimers();
  const code = await requestCode(testOrigin);
  expect(formatUserCode(code.user_code)).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  const token = waitForApproval(testOrigin, code, new AbortController().signal);

  // The owner takes a minute: the polls must not trip the rate limit.
  await elapse(60_000);
  await server.browser.get(`/api/auth/device?user_code=${code.user_code}`);
  await server.browser.post("/api/auth/device/approve", {
    userCode: code.user_code,
  });
  await elapse(10_000);

  const me = await server.app.request("/api/me", {
    headers: { authorization: `Bearer ${await token}`, origin: testOrigin },
  });
  expect(me.status).toBe(200);
});

test("a denied code stops the wait", async () => {
  vi.useFakeTimers();
  const code = await requestCode(testOrigin);
  const token = waitForApproval(testOrigin, code, new AbortController().signal);
  const outcome = expect(token).rejects.toMatchObject({ reason: "denied" });
  await server.browser.get(`/api/auth/device?user_code=${code.user_code}`);
  await server.browser.post("/api/auth/device/deny", {
    userCode: code.user_code,
  });
  await elapse(10_000);
  await outcome;
});

test("cancelling stops the wait at once", async () => {
  const code = await requestCode(testOrigin);
  const controller = new AbortController();
  const token = waitForApproval(testOrigin, code, controller.signal);
  controller.abort();
  await expect(token).rejects.toBeInstanceOf(LoginError);
  await expect(token).rejects.toMatchObject({ reason: "cancelled" });
});
