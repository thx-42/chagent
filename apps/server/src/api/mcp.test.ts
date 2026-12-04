import {
  mcpServerSchema,
  mcpServersSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import { member } from "../db/schema.ts";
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

function serversUrl(): string {
  return `/api/workspaces/${workspaceId}/mcp-servers`;
}

function postServer(body: unknown): Promise<Response> {
  return server.browser.get(serversUrl(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function list(): Promise<ReturnType<typeof mcpServersSchema.parse>> {
  return mcpServersSchema.parse(
    await (await server.browser.get(serversUrl())).json(),
  );
}

const remote = {
  name: "linear",
  title: "Linear",
  config: {
    kind: "remote",
    url: "https://mcp.linear.app/mcp",
    headers: { Authorization: "Bearer lin_secret" },
  },
};

test("seals a header secret in the vault and never returns it", async () => {
  const response = await postServer(remote);
  expect(response.status).toBe(201);
  const createdText = await response.text();
  expect(createdText).not.toContain("lin_secret");
  const created = mcpServerSchema.parse(JSON.parse(createdText));
  expect(created.config).toEqual({
    kind: "remote",
    url: remote.config.url,
    headers: { Authorization: "{{vault:mcp-linear_authorization}}" },
  });

  const listedText = await (await server.browser.get(serversUrl())).text();
  expect(listedText).not.toContain("lin_secret");
  expect(mcpServersSchema.parse(JSON.parse(listedText)).servers).toEqual([
    created,
  ]);

  expect(
    server.vault.resolve(workspaceId, "{{vault:mcp-linear_authorization}}"),
  ).toBe("Bearer lin_secret");
});

test("imports a two-server block and suffixes a name already taken", async () => {
  expect(
    (
      await postServer({
        name: "github",
        title: "GitHub",
        config: { kind: "local", command: "npx", args: [] },
      })
    ).status,
  ).toBe(201);

  const block = JSON.stringify({
    mcpServers: {
      linear: {
        type: "http",
        url: "https://mcp.linear.app/mcp",
        headers: { Authorization: "Bearer lin_1" },
      },
      github: {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-github"],
        env: { GITHUB_PERSONAL_ACCESS_TOKEN: "ghp_x" },
      },
    },
  });
  const response = await server.browser.get(`${serversUrl()}/import`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: block }),
  });
  expect(response.status).toBe(201);
  expect(
    mcpServersSchema
      .parse(await response.json())
      .servers.map((server) => server.name),
  ).toEqual(["linear", "github-2"]);
});

test("refuses a name already taken", async () => {
  expect((await postServer(remote)).status).toBe(201);
  const duplicate = await postServer(remote);
  expect(duplicate.status).toBe(409);
  expect((await duplicate.json()) as { code: string }).toMatchObject({
    code: "MCP_SERVER_EXISTS",
  });
});

test("deletes a server and removes its secret from the vault", async () => {
  const created = mcpServerSchema.parse(
    await (await postServer(remote)).json(),
  );
  const removed = await server.browser.get(
    `${serversUrl()}/${encodeURIComponent(created.name)}`,
    { method: "DELETE" },
  );
  expect(removed.status).toBe(204);
  expect((await list()).servers).toEqual([]);
  expect(() =>
    server.vault.resolve(workspaceId, "{{vault:mcp-linear_authorization}}"),
  ).toThrow();
});

test("refuses a signed-in user who is not a member of the workspace", async () => {
  server.db.delete(member).where(eq(member.workspaceId, workspaceId)).run();
  const response = await server.browser.get(serversUrl());
  expect(response.status).toBe(404);
  expect((await response.json()) as { code: string }).toMatchObject({
    code: "NOT_FOUND",
  });
});

test("seals an OAuth client secret, and deleting keeps other secrets", async () => {
  const providerRef = server.vault.set(workspaceId, "provider_abc", "sk-keep");
  const response = await postServer({
    name: "google",
    title: "Google",
    config: {
      kind: "remote",
      url: "https://example.test/mcp",
      headers: { "X-Other": providerRef },
      oauth: { clientId: "id", clientSecret: "client_secret_value" },
    },
  });
  const text = await response.text();
  expect(text).not.toContain("client_secret_value");
  expect(text).toContain("{{vault:mcp-google_client-secret}}");
  await server.browser.get(`${serversUrl()}/google`, { method: "DELETE" });
  expect(server.vault.resolve(workspaceId, providerRef)).toBe("sk-keep");
  expect(() =>
    server.vault.resolve(workspaceId, "{{vault:mcp-google_client-secret}}"),
  ).toThrow();
});
