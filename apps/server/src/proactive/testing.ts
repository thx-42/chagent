// Shared by the workflow tests: a workspace with an agent on a fake model.
import { createAgentResponseSchema, workspaceSchema } from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { createSignedInApp } from "../api/testing.ts";
import { newId } from "../db/id.ts";
import { member, provider } from "../db/schema.ts";

type Server = Awaited<ReturnType<typeof createSignedInApp>>;

/** A workspace with Moka on an API key; returns it and its human member. */
export async function workspaceWithMoka(server: Server) {
  const ws = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  ).id;
  server.db
    .insert(provider)
    .values({
      id: newId(),
      workspaceId: ws,
      preset: "deepseek",
      name: "deepseek",
      baseUrl: "https://example.test/v1",
      apiKeyRef: server.vault.set(ws, "key", "sk-secret"),
    })
    .run();
  const created = createAgentResponseSchema.parse(
    await (
      await server.browser.post(`/api/workspaces/${ws}/agents`, {
        handle: "moka",
        name: "Moka",
        description: "",
        appearance: { hue: 240, pattern: "solid" },
        provider: "deepseek",
        model: "deepseek-chat",
        body: "Tu es Moka.",
      })
    ).json(),
  );
  await server.runs.idle();
  const humanId =
    server.db
      .select({ id: member.id })
      .from(member)
      .where(eq(member.workspaceId, ws))
      .all()[0]?.id ?? "";
  return { ws, humanId, agentId: created.id };
}
