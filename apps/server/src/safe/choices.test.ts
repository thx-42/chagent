// The keys a human picks for chagent itself (D-155): names only, no unlock.
import { safeChoicesSchema, workspaceSchema } from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSignedInApp } from "../api/testing.ts";
import { member } from "../db/schema.ts";
import { instanceAdminId } from "../machines/admin.ts";
import { safeChoices } from "./choices.ts";
import { saveItem } from "./items.ts";
import { ensureSafes } from "./safes.ts";
import { createSharedSafe } from "./shared-safes.ts";
import { personWithItem } from "./testing-items.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
let workspaceId: string;
beforeEach(async () => {
  server = await createSignedInApp();
  const created = await server.browser.post("/api/workspaces", {
    name: "Maison",
    icon: "M",
    locale: "fr",
    timezone: "Europe/Paris",
  });
  workspaceId = workspaceSchema.parse(await created.json()).id;
});
afterEach(() => server.cleanup());

const item = (safeId: string, name: string, value: string) => ({
  safeId,
  name,
  description: "",
  sites: [],
  allAgents: false,
  agentIds: [],
  fields: { kind: "secret" as const, genre: "ssh" as const, value },
});

/** The admin's Git token in the workspace vault; Bob, a plain member, with
 *  his own key and none of the workspace's vaults. */
function seed() {
  const deps = { db: server.db, crypto: server.vault };
  const admin = instanceAdminId(server.db) ?? "";
  personWithItem(deps, {
    workspaceId,
    userId: admin,
    name: "github",
    fields: { kind: "secret", genre: "token", value: "ghp_never-shown" },
  });
  personWithItem(deps, {
    workspaceId,
    userId: "bob",
    name: "bob-shared",
    fields: { kind: "login", username: "bob", password: "pw-hidden", totp: "" },
  });
  server.db
    .update(member)
    .set({ role: "member" })
    .where(eq(member.id, "member-bob"))
    .run();
  const bob = { workspaceId, userId: "bob", memberId: "member-bob" };
  ensureSafes(server.db, bob);
  const personal = safeChoices(deps, bob).safes[0]?.id ?? "";
  saveItem(deps, bob, item(personal, "bob-nas", "bob-private-key"));
  const seat = server.db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.workspaceId, workspaceId), eq(member.userId, admin)))
    .get();
  const owner = { workspaceId, userId: admin, memberId: seat?.id ?? "" };
  const ops = createSharedSafe(server.db, owner, "Ops");
  saveItem(deps, owner, item(ops, "ops-ssh", "ops-private-key"));
  return { deps, bob };
}

describe("the keys a human may pick", () => {
  it("lists names and genres without the vault open, never a value", async () => {
    seed();
    const response = await server.browser.get(
      `/api/workspaces/${workspaceId}/safe-choices`,
    );
    expect(response.status).toBe(200);
    const text = await response.text();
    for (const value of ["ghp_never-shown", "pw-hidden", "ops-private-key"]) {
      expect(text).not.toContain(value);
    }
    const choices = safeChoicesSchema.parse(JSON.parse(text));
    expect(choices.items.map((entry) => entry.name).sort()).toEqual([
      "bob-shared",
      "github",
      "ops-ssh",
    ]);
    expect(choices.items.find((e) => e.name === "github")).toMatchObject({
      kind: "secret",
      genre: "token",
    });
    expect(choices.safes.map((safe) => safe.name)).toContain("Ops");
  });

  it("leaves out the vaults a member has no role in", () => {
    const { deps, bob } = seed();
    const choices = safeChoices(deps, bob);
    expect(choices.items.map((entry) => entry.name)).toEqual(["bob-nas"]);
    expect(choices.safes).toEqual([
      expect.objectContaining({ kind: "personal" }),
    ]);
  });
});
