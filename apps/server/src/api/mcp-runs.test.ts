import { fileURLToPath } from "node:url";
import {
  type AgentHeader,
  createAgentResponseSchema,
  threadStateSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import { readAgentFile, writeAgentFile } from "../agents/agent-store.ts";
import { newId } from "../db/id.ts";
import { agent, provider } from "../db/schema.ts";
import { startMcpHttpServer } from "../mcp/testing/http-server.ts";
import {
  startLocalProcess,
  stopLocalProcesses,
} from "../mcp/testing/local-process.ts";
import { type ScriptedStep, sequenceModel } from "../runs/testing.ts";
import { createSignedInApp } from "./testing.ts";

const echoServer = fileURLToPath(
  new URL("../mcp/testing/echo-server.ts", import.meta.url),
);

let server: Awaited<ReturnType<typeof createSignedInApp>>;
let remote: Awaited<ReturnType<typeof startMcpHttpServer>>;
let script: ReturnType<typeof sequenceModel>;
const started: string[][] = [];

beforeEach(async () => {
  remote = await startMcpHttpServer();
  started.length = 0;
  script = sequenceModel([{ text: "Salut." }]);
  server = await createSignedInApp({
    modelFactory: () => script.model,
    mcpComputers: {
      computerOf: async () => "computer-1",
      openProcess: ({ command }) => {
        started.push(command);
        return startLocalProcess(command).transport;
      },
    },
  });
});

afterEach(async () => {
  await server.cleanup();
  await remote.close();
  stopLocalProcesses();
});

async function post(path: string, body: unknown): Promise<unknown> {
  const response = await server.browser.post(path, body);
  const json: unknown = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(json));
  return json;
}

/** An agent given some MCP servers, greeted, then driven by the script. */
async function setUp(
  steps: ScriptedStep[],
  servers: unknown[],
  header: Partial<AgentHeader>,
) {
  const workspaceId = workspaceSchema.parse(
    await post("/api/workspaces", {
      name: "Maison",
      icon: "M",
      locale: "fr",
      timezone: "Europe/Paris",
    }),
  ).id;
  server.db
    .insert(provider)
    .values({
      id: newId(),
      workspaceId,
      preset: "deepseek",
      name: "deepseek",
      baseUrl: "https://example.test/v1",
      apiKeyRef: server.vault.set(workspaceId, "key", "sk-very-secret"),
    })
    .run();
  server.vault.set(workspaceId, "test-token", "secret-1");
  for (const entry of servers) {
    await post(`/api/workspaces/${workspaceId}/mcp-servers`, entry);
  }
  const created = createAgentResponseSchema.parse(
    await post(`/api/workspaces/${workspaceId}/agents`, {
      handle: "moka",
      name: "Moka",
      description: "",
      appearance: { hue: 240, pattern: "solid" },
      provider: "deepseek",
      model: "deepseek-chat",
      body: "Tu es Moka.",
    }),
  );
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
    header: { ...file.header, ...header },
  });
  script = sequenceModel(steps);
  return { threadId: created.threadId ?? "", path, workspaceId };
}

const web = () => ({
  name: "web",
  title: "Web",
  config: {
    kind: "remote",
    url: remote.url,
    headers: { Authorization: "Bearer {{vault:test-token}}" },
  },
});

async function state(threadId: string) {
  const response = await server.browser.get(
    `/api/threads/${threadId}/messages`,
  );
  return threadStateSchema.parse(await response.json());
}

async function say(threadId: string, bodyMd: string) {
  await server.browser.post(`/api/threads/${threadId}/messages`, { bodyMd });
  await server.runs.idle();
}

const offered = () =>
  script.model.doStreamCalls[0]?.tools?.map((tool) => tool.name) ?? [];

const echo = { tool: { name: "web__echo", input: { text: "miaou" } } };

test("calls a granted server's tool, its token never reaching the model", async () => {
  const { threadId } = await setUp([echo, { text: "Reçu." }], [web()], {
    access: "ask",
    mcp: [{ server: "web" }],
  });
  await say(threadId, "Répète miaou.");
  const thread = await state(threadId);
  // Marked read-only by its server: no question, even in "ask" access.
  expect(thread.toolCalls).toMatchObject([
    { toolName: "web__echo", status: "done", output: "miaou" },
  ]);
  expect(offered()).toContain("web__echo");
  expect(script.prompts[1]).toContain("miaou");
  expect(script.prompts.join()).not.toContain("secret-1");
});

test("offers nothing of a server the agent was not given", async () => {
  const { threadId } = await setUp([echo, { text: "Tant pis." }], [web()], {});
  await say(threadId, "Répète miaou.");
  const thread = await state(threadId);
  expect(offered()).not.toContain("web__echo");
  expect(thread.toolCalls).toEqual([]);
  expect(thread.messages.at(-1)?.bodyMd).toBe("Tant pis.");
});

test("refuses a tool turned off, and journals the refusal", async () => {
  const { threadId } = await setUp([echo, { text: "Bien." }], [web()], {
    mcp: [{ server: "web", tools: { echo: "deny" } }],
  });
  await say(threadId, "Répète miaou.");
  expect(offered()).not.toContain("web__echo");
  expect((await state(threadId)).toolCalls).toMatchObject([
    { toolName: "web__echo", status: "denied" },
  ]);
});

test("asks for a tool set to ask; 'always' then allows that tool only", async () => {
  const { threadId, path } = await setUp([echo, { text: "Fini." }], [web()], {
    access: "ask",
    mcp: [{ server: "web", tools: { echo: "ask" } }],
  });
  await say(threadId, "Répète miaou.");
  const pending = (await state(threadId)).toolCalls[0];
  expect(pending).toMatchObject({ status: "pending" });
  await server.browser.post(`/api/tool-calls/${pending?.id}/decision`, {
    decision: "always",
  });
  await server.runs.idle();
  const after = await state(threadId);
  expect(after.toolCalls[0]).toMatchObject({ status: "done", output: "miaou" });
  expect(after.messages.at(-1)?.bodyMd).toBe("Fini.");
  const { header } = await readAgentFile(path);
  expect(header.access).toBe("ask");
  expect(header.mcp).toEqual([{ server: "web", tools: { echo: "allow" } }]);
});

test("runs a local server in the agent's computer, found by name", async () => {
  const local = {
    name: "local",
    title: "Local",
    config: {
      kind: "local",
      command: process.execPath,
      args: [echoServer],
      env: {},
    },
  };
  const found = {
    name: "call_found_tool",
    input: { name: "local__echo", arguments: { text: "ronron" } },
  };
  const { threadId } = await setUp(
    [{ tool: found }, { text: "Voilà." }],
    [local],
    { computer: true, mcp: [{ server: "local" }] },
  );
  await say(threadId, "Répète ronron.");
  expect((await state(threadId)).toolCalls).toMatchObject([
    { toolName: "local__echo", status: "done", output: "ronron" },
  ]);
  expect(started).toEqual([[process.execPath, echoServer]]);
});

test("tells the agent which server cannot be reached, and answers anyway", async () => {
  const down = {
    name: "down",
    title: "Panne",
    config: { kind: "remote", url: "http://127.0.0.1:9/mcp", headers: {} },
  };
  const { threadId } = await setUp([{ text: "Je fais sans." }], [down], {
    mcp: [{ server: "down" }],
  });
  await say(threadId, "Bonjour.");
  expect(script.prompts[0]).toContain("injoignables pour l’instant");
  expect(script.prompts[0]).toContain("Panne");
  expect((await state(threadId)).runs.at(-1)?.status).toBe("done");
});
