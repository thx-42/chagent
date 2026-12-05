import { workspaceSchema } from "@chagent/shared";
import { afterEach, expect, it } from "vitest";
import { createSignedInApp } from "../api/testing.ts";
import { newId } from "../db/id.ts";
import { agentSecret, safeItem } from "../db/schema.ts";
import { openFields } from "./fields.ts";
import { importAgentSecrets } from "./import.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

it("moves the agents' logins into the shared vault, once", async () => {
  server = await createSignedInApp();
  const { db, vault, browser } = server;
  const created = await browser.post("/api/workspaces", {
    name: "Maison",
    icon: "M",
    locale: "fr",
    timezone: "Europe/Paris",
  });
  const workspaceId = workspaceSchema.parse(await created.json()).id;
  vault.set(workspaceId, "agent-tdac", "pa55-tdac");
  db.insert(agentSecret)
    .values({
      id: newId(),
      workspaceId,
      name: "tdac",
      description: "Site de la TDAC",
      sites: ["tdac.go.th"],
      vaultName: "agent-tdac",
      createdByMemberId: "m",
      updatedAt: new Date(),
    })
    .run();
  expect(importAgentSecrets(db, vault)).toBe(1);
  expect(importAgentSecrets(db, vault)).toBe(0);
  const [item] = db.select().from(safeItem).all();
  expect(item).toMatchObject({
    name: "tdac",
    allAgents: true,
    sites: ["tdac.go.th"],
  });
  expect(item && openFields(vault, item)).toMatchObject({
    password: "pa55-tdac",
  });
  expect(() => vault.resolve(workspaceId, "{{vault:agent-tdac}}")).toThrow();
});
