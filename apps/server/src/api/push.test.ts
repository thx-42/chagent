import { pushKeySchema } from "@chagent/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import { pushSubscription } from "../db/schema.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;

beforeEach(async () => {
  server = await createSignedInApp();
});

afterEach(async () => {
  await server.cleanup();
});

function call(method: string, body: unknown): Promise<Response> {
  return server.browser.get("/api/push/subscriptions", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("serves the VAPID key, stores a subscription, then forgets it", async () => {
  const key = pushKeySchema.parse(
    await (await server.browser.get("/api/push/key")).json(),
  );
  expect(key.publicKey).toMatch(/^[A-Za-z0-9_-]{87}$/);

  const endpoint = "https://push.example.test/send/abc";
  const subscription = {
    endpoint,
    keys: { p256dh: "p".repeat(87), auth: "a".repeat(22) },
  };
  expect((await call("POST", subscription)).status).toBe(204);
  expect(server.db.select().from(pushSubscription).all()).toMatchObject([
    { endpoint },
  ]);

  const insecure = await call("POST", {
    ...subscription,
    endpoint: "http://push.example.test/send/abc",
  });
  expect(insecure.status).toBe(400);

  expect((await call("DELETE", { endpoint })).status).toBe(204);
  expect(server.db.select().from(pushSubscription).all()).toHaveLength(0);
});
