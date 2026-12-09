import {
  sensorCreatedSchema,
  sensorsSchema,
  sensorViewSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { sensor } from "../db/schema.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

async function workspaceWith(
  server: Awaited<ReturnType<typeof createSignedInApp>>,
) {
  return workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  ).id;
}

function imapInput(name: string, password?: string) {
  return {
    name,
    config: {
      kind: "imap",
      host: "imap.example.test",
      port: 993,
      secure: true,
      user: "teo@example.test",
      ...(password === undefined ? {} : { password }),
      mailbox: "INBOX",
      everyMinutes: 5,
    },
  };
}

async function createImap(ws: string, name: string, password: string) {
  const response = await server.browser.post(
    `/api/workspaces/${ws}/sensors`,
    imapInput(name, password),
  );
  expect(response.status).toBe(201);
  const created = sensorCreatedSchema.parse(await response.json());
  expect(created.config).not.toHaveProperty("password");
  expect(JSON.stringify(created)).not.toContain(password);
  expect(JSON.stringify(created)).not.toContain("vault:");
  return created;
}

function vaultRefOf(id: string): string {
  const row = server.db.select().from(sensor).where(eq(sensor.id, id)).get();
  const config = row?.config;
  return config?.kind === "imap" || config?.kind === "caldav"
    ? config.password
    : "";
}

async function rename(ws: string, id: string) {
  const response = await server.browser.get(
    `/api/workspaces/${ws}/sensors/${id}`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(imapInput("Renommée")),
    },
  );
  expect(response.status).toBe(200);
  const updated = sensorViewSchema.parse(await response.json());
  expect(updated.name).toBe("Renommée");
  expect(updated.config).not.toHaveProperty("password");
  expect(JSON.stringify(updated)).not.toContain("vault:");
  return updated;
}

test("an IMAP sensor keeps its password in the vault and can be renamed without it", async () => {
  server = await createSignedInApp();
  const ws = await workspaceWith(server);
  const password = "p@ss-secret";

  const created = await createImap(ws, "Boîte", password);
  const ref = vaultRefOf(created.id);
  expect(server.vault.resolve(ws, ref)).toBe(password);

  await rename(ws, created.id);
  expect(server.vault.resolve(ws, ref)).toBe(password);

  const listed = sensorsSchema.parse(
    await (await server.browser.get(`/api/workspaces/${ws}/sensors`)).json(),
  );
  expect(listed.sensors.map((entry) => entry.id)).toContain(created.id);
  expect(JSON.stringify(listed)).not.toContain(password);
  expect(JSON.stringify(listed)).not.toContain("vault:");

  const deleted = await server.browser.get(
    `/api/workspaces/${ws}/sensors/${created.id}`,
    { method: "DELETE" },
  );
  expect(deleted.status).toBe(204);
  expect(
    server.db.select().from(sensor).where(eq(sensor.id, created.id)).get(),
  ).toBeUndefined();
  expect(() => server.vault.resolve(ws, ref)).toThrow(
    expect.objectContaining({ code: "SECRET_NOT_FOUND" }),
  );
});

test("a webhook gets a secret once, and only a mailbox can be tested", async () => {
  server = await createSignedInApp();
  const ws = await workspaceWith(server);

  const response = await server.browser.post(`/api/workspaces/${ws}/sensors`, {
    name: "Dépôt",
    config: { kind: "webhook" },
  });
  expect(response.status).toBe(201);
  const created = sensorCreatedSchema.parse(await response.json());
  const secret = created.hook?.secret ?? "";
  expect(created.hook?.url).toBe(`/hooks/${created.id}`);
  expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);

  const listed = await (
    await server.browser.get(`/api/workspaces/${ws}/sensors`)
  ).json();
  expect(JSON.stringify(listed)).not.toContain(secret);
  expect(JSON.stringify(listed)).not.toContain("vault:");

  const tested = await server.browser.post(
    `/api/workspaces/${ws}/sensors/${created.id}/test`,
    {},
  );
  expect(tested.status).toBe(422);
  expect(await tested.json()).toMatchObject({ code: "SENSOR_NOT_TESTABLE" });
});

test("a CalDAV calendar keeps its password in the vault, never in the answer", async () => {
  server = await createSignedInApp();
  const ws = await workspaceWith(server);
  const response = await server.browser.post(`/api/workspaces/${ws}/sensors`, {
    name: "Agenda",
    config: {
      kind: "caldav",
      url: "https://caldav.example.test/dav",
      user: "teo",
      password: "app-pass-1234",
      everyMinutes: 15,
    },
  });
  expect(response.status).toBe(201);
  const created = sensorCreatedSchema.parse(await response.json());
  expect(JSON.stringify(created)).not.toContain("app-pass-1234");
  expect(server.vault.resolve(ws, vaultRefOf(created.id))).toBe(
    "app-pass-1234",
  );
});
