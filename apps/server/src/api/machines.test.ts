import { defaultLocale, machinesSchema } from "@chagent/shared";
import { hashPassword } from "better-auth/crypto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { accountEmail } from "../auth/registration.ts";
import { createBrowser } from "../auth/testing/passkey-client.ts";
import { account, user } from "../db/schema.ts";
import { translate } from "../i18n/i18n.ts";
import { ensureLocalMachine } from "../machines/local-machine.ts";
import { createSignedInApp, testOrigin } from "./testing.ts";

const secondPassword = "a second account password";
let server: Awaited<ReturnType<typeof createSignedInApp>>;

beforeEach(async () => {
  server = await createSignedInApp();
  ensureLocalMachine(
    server.db,
    translate(defaultLocale, "machines:local.name"),
  );
});

afterEach(async () => {
  await server.cleanup();
});

/** A second account, signed in by password: a later user, so not the admin. */
async function signInSecondAccount(
  app: Awaited<ReturnType<typeof createSignedInApp>>,
) {
  const userId = "lea";
  const createdAt = new Date(Date.now() + 60_000);
  app.db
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
  app.db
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
  const browser = createBrowser(app.app, testOrigin);
  const response = await browser.post("/api/sign-in/password", {
    handle: "lea",
    password: secondPassword,
  });
  expect(response.status).toBe(200);
  return browser;
}

test("the first account lists the machines, starting with Ce serveur", async () => {
  const response = await server.browser.get("/api/instance/machines");
  expect(response.status).toBe(200);

  const { machines } = machinesSchema.parse(await response.json());
  expect(machines).toMatchObject([
    {
      id: "local",
      name: "Ce serveur",
      kind: "local",
      state: "offline",
      reservedMemoryBytes: 2_147_483_648,
    },
  ]);
});

test("another account is refused", async () => {
  const other = await signInSecondAccount(server);

  const response = await other.get("/api/instance/machines");

  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({
    code: "INSTANCE_ADMIN_ONLY",
  });
});
