import { randomBytes } from "node:crypto";
import { expect, it } from "vitest";
import { workspace } from "./db/schema.ts";
import { createTestDatabase } from "./db/testing.ts";
import { createLogger } from "./logger.ts";
import { createSecretRegistry } from "./secret-registry.ts";
import { createVault } from "./vault/vault.ts";

it("masks resolved values in messages, fields and serialized errors", async () => {
  const { db, cleanup } = await createTestDatabase();
  try {
    db.insert(workspace)
      .values({
        id: "ws",
        name: "Test",
        icon: "M",
        locale: "fr",
        timezone: "UTC",
        createdAt: new Date(),
      })
      .run();
    const key = randomBytes(32);
    const writer = createVault({ db, key, registry: createSecretRegistry() });
    const value = 'clé "citée"\navec \\ et 🐈';
    const ref = writer.set("ws", "api", value);
    const registry = createSecretRegistry();
    registry.add("");
    const reader = createVault({ db, key, registry });
    const lines: string[] = [];
    const logger = createLogger({
      registry,
      destination: { write: (line) => lines.push(line) },
    });
    const resolved = reader.resolve("ws", ref);
    logger.error(
      { detail: resolved, err: new Error(`Échec ${resolved}`) },
      `Appel ${resolved}`,
    );
    logger.info("Prêt");

    expect(lines).toHaveLength(2);
    const records = lines.map((line) => JSON.parse(line) as unknown);
    expect(records[0]).toMatchObject({
      name: "chagent",
      detail: "[Redacted]",
      msg: "Appel [Redacted]",
      err: {
        message: "Échec [Redacted]",
        stack: expect.stringContaining("Échec [Redacted]"),
      },
    });
    expect(records[1]).toMatchObject({ msg: "Prêt" });
    expect(lines.join("")).not.toContain(JSON.stringify(value).slice(1, -1));
  } finally {
    await cleanup();
  }
});

it("redacts sensitive fields at the root, one level down and in request headers", () => {
  const fields = {
    authorization: "sensitive-authorization",
    cookie: "sensitive-cookie",
    "set-cookie": "sensitive-set-cookie",
    apiKey: "sensitive-apiKey",
    api_key: "sensitive-api_key",
    token: "sensitive-token",
    password: "sensitive-password",
    secret: "sensitive-secret",
  };
  const lines: string[] = [];
  const logger = createLogger({
    registry: createSecretRegistry(),
    destination: { write: (line) => lines.push(line) },
  });
  logger.info({ ...fields, entry: fields, req: { headers: fields } });

  expect(lines).toHaveLength(1);
  expect(lines.join("")).not.toContain("sensitive-");
  const masked = Object.fromEntries(
    Object.keys(fields).map((field) => [field, "[Redacted]"]),
  );
  expect(JSON.parse(lines.join(""))).toMatchObject({
    ...masked,
    entry: masked,
    req: { headers: masked },
  });
});
