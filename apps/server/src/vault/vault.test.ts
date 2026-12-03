import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { newId } from "../db/id.ts";
import { vaultSecret, workspace } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { createSecretRegistry } from "../secret-registry.ts";
import { formatVaultRef, parseVaultRef } from "./refs.ts";
import { createVault } from "./vault.ts";
import { loadVaultKey } from "./vault-key.ts";

const testVault = it.extend("fixture", async ({ onTestFinished }) => {
  const { db, cleanup } = await createTestDatabase();
  onTestFinished(cleanup);
  const key = randomBytes(32);
  const registry = createSecretRegistry();
  const vault = createVault({ db, key, registry });
  db.insert(workspace)
    .values(
      ["first", "second"].map((id) => ({
        id,
        name: id,
        icon: "M",
        locale: "fr",
        timezone: "UTC",
        createdAt: new Date(),
      })),
    )
    .run();
  return { db, registry, vault };
});

testVault(
  "round-trips Unicode, keeps plaintext out of all columns and registers writes",
  ({ fixture: { db, registry, vault } }) => {
    const value = "clé-française-🐈";
    const ref = vault.set("first", "api_key-1", value);
    expect(ref).toBe("{{vault:api_key-1}}");
    expect(registry.mask(value)).toBe("[Redacted]");
    expect(vault.resolve("first", ref)).toBe(value);
    const [row] = db.select().from(vaultSecret).all();
    expect(row?.iv).toHaveLength(12);
    expect(row?.tag).toHaveLength(16);
    for (const column of Object.values(row ?? {})) {
      expect(String(column)).not.toContain(value);
    }
  },
);

testVault(
  "replaces a secret and renews its IV",
  ({ fixture: { db, vault } }) => {
    const ref = vault.set("first", "api", "ancienne-clé");
    const previous = db.select().from(vaultSecret).get();
    expect(vault.set("first", "api", "nouvelle-clé")).toBe(ref);
    const rows = db.select().from(vaultSecret).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.iv).not.toEqual(previous?.iv);
    expect(vault.resolve("first", ref)).toBe("nouvelle-clé");
  },
);

testVault(
  "scopes lookups and removal to the workspace",
  ({ fixture: { vault } }) => {
    const ref = vault.set("first", "api", "clé-première");
    expect(() => vault.resolve("second", ref)).toThrow(
      expect.objectContaining({ code: "SECRET_NOT_FOUND" }),
    );
    vault.set("second", "api", "clé-seconde");
    vault.remove("first", "api");
    expect(() => vault.resolve("first", ref)).toThrow(
      expect.objectContaining({ code: "SECRET_NOT_FOUND" }),
    );
    expect(vault.resolve("second", ref)).toBe("clé-seconde");
  },
);

testVault(
  "rejects a wrong key, tampering and rows moved to another location",
  ({ fixture: { db, registry, vault } }) => {
    const ref = vault.set("first", "api", "clé-intacte");
    const otherVault = createVault({ db, key: randomBytes(32), registry });
    const unreadable = expect.objectContaining({
      code: "SECRET_UNREADABLE",
      cause: expect.any(Error),
    });
    expect(() => otherVault.resolve("first", ref)).toThrow(unreadable);

    const row = db.select().from(vaultSecret).get();
    if (!row)
      throw new Error("Enregistrez le secret avant de copier sa ligne.");
    db.insert(vaultSecret)
      .values([
        { ...row, id: newId(), name: "copy" },
        { ...row, id: newId(), workspaceId: "second" },
      ])
      .run();
    expect(() => vault.resolve("first", "{{vault:copy}}")).toThrow(unreadable);
    expect(() => vault.resolve("second", ref)).toThrow(unreadable);

    db.update(vaultSecret)
      .set({ tag: Buffer.alloc(16) })
      .where(eq(vaultSecret.id, row.id))
      .run();
    expect(() => vault.resolve("first", ref)).toThrow(unreadable);
  },
);

it.each(["clé-collée", "{{vault:INVALID}}", "{{vault:api}}\n", "{{vault:}}"])(
  "rejects an invalid reference without echoing the input",
  (ref) => {
    expect(() => parseVaultRef(ref)).toThrow(
      expect.objectContaining({ code: "INVALID_VAULT_REF" }),
    );
    expect(() => parseVaultRef(ref)).not.toThrow(
      expect.objectContaining({
        message: expect.stringContaining(ref),
      }),
    );
    expect(() => formatVaultRef(ref)).toThrow(
      expect.objectContaining({ code: "INVALID_VAULT_REF" }),
    );
  },
);

it("uses the supplied key or creates and reloads vault.key", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "chagent-vault-"));
  try {
    const path = join(dataDir, "vault.key");
    const env = { dataDir, vaultKey: undefined };
    const generated = await loadVaultKey(env);
    expect(generated).toHaveLength(32);
    expect(
      Buffer.from((await readFile(path, "utf8")).trim(), "base64"),
    ).toEqual(generated);
    expect(await loadVaultKey(env)).toEqual(generated);
    const supplied = randomBytes(32);
    expect(await loadVaultKey({ dataDir, vaultKey: supplied })).toBe(supplied);
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});
