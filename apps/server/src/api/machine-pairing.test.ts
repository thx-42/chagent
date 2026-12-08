import {
  devicePairedSchema,
  machinePairingSchema,
  machinesSchema,
} from "@chagent/shared";
import { hashPassword } from "better-auth/crypto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { accountEmail } from "../auth/registration.ts";
import { createBrowser } from "../auth/testing/passkey-client.ts";
import { account, user } from "../db/schema.ts";
import { createSignedInApp, testOrigin } from "./testing.ts";

const secondPassword = "a second account password";
let server: Awaited<ReturnType<typeof createSignedInApp>>;

beforeEach(async () => {
  server = await createSignedInApp({ pairDevice: true });
});

afterEach(async () => {
  await server.cleanup();
});

/** A second account, signed in by password: a later user, so not the admin. */
async function signInSecondAccount() {
  const userId = "lea";
  const createdAt = new Date(Date.now() + 60_000);
  server.db
    .insert(user)
    .values({
      id: userId,
      name: "Léa",
      email: accountEmail(userId),
      handle: "lea",
      createdAt,
      updatedAt: createdAt,
    })
    .run();
  server.db
    .insert(account)
    .values({
      id: "lea-credential",
      accountId: userId,
      providerId: "credential",
      userId,
      password: await hashPassword(secondPassword),
      createdAt,
      updatedAt: createdAt,
    })
    .run();
  const browser = createBrowser(server.app, testOrigin);
  const response = await browser.post("/api/sign-in/password", {
    handle: "lea",
    password: secondPassword,
  });
  expect(response.status).toBe(200);
  return browser;
}

test("another account cannot open a pairing code", async () => {
  const other = await signInSecondAccount();

  const response = await other.post("/api/machines/pairing", {});

  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({ code: "INSTANCE_ADMIN_ONLY" });
});

test("the administrator's code pairs a computer, which joins the machines", async () => {
  const opened = await server.browser.post("/api/machines/pairing", {});
  expect(opened.status).toBe(201);
  const { code, expiresAt } = machinePairingSchema.parse(await opened.json());
  expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
  expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now());

  const paired = await server.app.request("/spawner/pair", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      code: code.toLowerCase().replace("-", ""),
      name: "MacBook",
      os: "macOS 26",
      arch: "arm64",
    }),
  });
  expect(paired.status).toBe(201);
  const result = devicePairedSchema.parse(await paired.json());
  expect(result.token).not.toBe("");

  const { machines } = machinesSchema.parse(
    await (await server.browser.get("/api/instance/machines")).json(),
  );
  expect(machines.find((entry) => entry.id === result.machineId)).toMatchObject(
    {
      name: "MacBook",
      kind: "device",
      state: "offline",
    },
  );
});
