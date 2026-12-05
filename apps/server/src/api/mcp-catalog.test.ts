import {
  mcpAccessSchema,
  mcpServersSchema,
  officialsSchema,
  registryDraftSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import { readAgentFile, writeAgentFile } from "../agents/agent-store.ts";
import { newId } from "../db/id.ts";
import { mcpRegistry } from "../db/mcp-schema.ts";
import { agent, provider } from "../db/schema.ts";
import { ensureBrowsers } from "../mcp/grants.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
let workspaceId: string;

beforeEach(async () => {
  server = await createSignedInApp();
  const response = await server.browser.post("/api/workspaces", {
    name: "Maison",
    icon: "M",
    locale: "fr",
    timezone: "Europe/Paris",
  });
  workspaceId = workspaceSchema.parse(await response.json()).id;
});

afterEach(async () => {
  await server.cleanup();
});

function officialUrl(id: string): string {
  return `/api/workspaces/${workspaceId}/mcp-officials/${id}`;
}

function addOfficial(id: string, body: unknown): Promise<Response> {
  return server.browser.get(officialUrl(id), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("adds GitHub with a token, sealed as a vault reference", async () => {
  const response = await addOfficial("github", { token: "ghp_secret" });
  expect(response.status).toBe(201);
  const text = await response.text();
  expect(text).not.toContain("ghp_secret");
  const servers = mcpServersSchema.parse(JSON.parse(text)).servers;
  expect(servers[0]?.config).toEqual({
    kind: "remote",
    url: "https://api.githubcopilot.com/mcp/",
    headers: { Authorization: "{{vault:mcp-github_authorization}}" },
  });
  expect(
    server.vault.resolve(workspaceId, "{{vault:mcp-github_authorization}}"),
  ).toBe("Bearer ghp_secret");

  const listed = officialsSchema.parse(
    await (
      await server.browser.get(`/api/workspaces/${workspaceId}/mcp-officials`)
    ).json(),
  );
  expect(listed.officials.find((entry) => entry.id === "github")?.added).toBe(
    true,
  );
});

test("refuses Google without a client", async () => {
  const response = await addOfficial("google", {});
  expect(response.status).toBe(400);
  expect((await response.json()) as { code: string }).toMatchObject({
    code: "MCP_OFFICIAL_INPUT",
  });
});

test("adds the three Google servers with a client", async () => {
  const response = await addOfficial("google", {
    clientId: "client-id",
    clientSecret: "client-secret",
  });
  expect(response.status).toBe(201);
  expect(
    mcpServersSchema
      .parse(await response.json())
      .servers.map((entry) => entry.name),
  ).toEqual(["gmail", "google-drive", "google-calendar"]);
});

function seedPackage(name: string, identifier: string): void {
  server.db
    .insert(mcpRegistry)
    .values({
      name,
      version: "2.0.0",
      title: "Database",
      description: "Runs SQL queries",
      server: {
        name,
        version: "2.0.0",
        description: "Runs SQL queries",
        packages: [
          {
            registryType: "npm",
            identifier,
            version: "1.2.3",
            transport: { type: "stdio" },
            environmentVariables: [
              {
                name: "ACME_TOKEN",
                isRequired: true,
                isSecret: true,
                description: "API token",
              },
            ],
          },
        ],
      },
      syncedAt: new Date("2026-12-04T10:00:00.000Z"),
    })
    .run();
}

test("drafts an npm package with a secret variable", async () => {
  seedPackage("acme/weather", "@acme/weather");
  const draft = registryDraftSchema.parse(
    await (
      await server.browser.get(
        `/api/workspaces/${workspaceId}/mcp-registry-draft?name=acme%2Fweather`,
      )
    ).json(),
  );
  expect(draft).toMatchObject({
    name: "weather",
    title: "Database",
    config: {
      kind: "local",
      command: "npx",
      args: ["-y", "@acme/weather@1.2.3"],
      env: { ACME_TOKEN: "" },
    },
    fields: [
      {
        key: "ACME_TOKEN",
        required: true,
        secret: true,
        description: "API token",
      },
    ],
  });
});

test("refuses an identifier starting with a dash", async () => {
  seedPackage("acme/bad", "-evil");
  const response = await server.browser.get(
    `/api/workspaces/${workspaceId}/mcp-registry-draft?name=acme%2Fbad`,
  );
  expect(response.status).toBe(404);
});

test("adding the browser ticks it for the agents that have a computer", async () => {
  server.db
    .insert(provider)
    .values({
      id: newId(),
      workspaceId,
      preset: "openrouter",
      name: "openrouter",
      baseUrl: "https://example.test/v1",
      apiKeyRef: server.vault.set(workspaceId, "key", "sk-test"),
    })
    .run();
  for (const handle of ["moka", "felix"]) {
    await server.browser.post(`/api/workspaces/${workspaceId}/agents`, {
      handle,
      name: handle,
      description: "",
      appearance: { hue: 240, pattern: "solid" },
      provider: "openrouter",
      model: "m",
      body: "Tu es un chat.",
    });
  }
  await server.runs.idle();
  const moka = server.db
    .select({ path: agent.filePath })
    .from(agent)
    .where(eq(agent.handle, "moka"))
    .get();
  const file = await readAgentFile(moka?.path ?? "");
  await writeAgentFile(moka?.path ?? "", {
    ...file,
    header: { ...file.header, computer: true },
  });
  expect((await addOfficial("browser", {})).status).toBe(201);
  const access = mcpAccessSchema.parse(
    await (
      await server.browser.get(`/api/workspaces/${workspaceId}/mcp-access`)
    ).json(),
  );
  expect(access.agents.map((entry) => [entry.handle, entry.mcp])).toEqual([
    ["moka", [{ server: "browser" }]],
    ["felix", []],
  ]);
});

test("a workspace whose computers predate the browser gets it at start", async () => {
  server.db
    .insert(provider)
    .values({
      id: newId(),
      workspaceId,
      preset: "openrouter",
      name: "openrouter",
      baseUrl: "https://example.test/v1",
      apiKeyRef: server.vault.set(workspaceId, "key", "sk-test"),
    })
    .run();
  const created = await server.browser.post(
    `/api/workspaces/${workspaceId}/agents`,
    {
      handle: "moka",
      name: "moka",
      description: "",
      appearance: { hue: 240, pattern: "solid" },
      provider: "openrouter",
      model: "m",
      body: "Tu es un chat.",
    },
  );
  expect(created.ok).toBe(true);
  await server.runs.idle();
  const path =
    server.db
      .select({ path: agent.filePath })
      .from(agent)
      .where(eq(agent.handle, "moka"))
      .get()?.path ?? "";
  const file = await readAgentFile(path);
  await writeAgentFile(path, {
    ...file,
    header: { ...file.header, computer: true },
  });
  await ensureBrowsers(server.db, server.vault);
  expect((await readAgentFile(path)).header.mcp).toEqual([
    { server: "browser" },
  ]);
  // Unticked by a human afterwards: it stays unticked at the next start.
  await writeAgentFile(path, file);
  await ensureBrowsers(server.db, server.vault);
  expect((await readAgentFile(path)).header.mcp).toBeUndefined();
});
