import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createAgentResponseSchema,
  threadStateSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { readAgentFile, writeAgentFile } from "../agents/agent-store.ts";
import { folderComputers } from "../computers/testing.ts";
import { newId } from "../db/id.ts";
import { agent, member, provider } from "../db/schema.ts";
import { subscriptionDir } from "../providers/subscriptions.ts";
import { createRunService } from "../runs/service.ts";
import { type ScriptedStep, sequenceModel } from "../runs/testing.ts";
import { createSecretRegistry } from "../secret-registry.ts";
import { createSignedInApp } from "./testing.ts";

type Server = Awaited<ReturnType<typeof createSignedInApp>>;
let server: Server;
let root: string;

afterEach(async () => {
  await server.cleanup();
  await rm(root, { recursive: true, force: true });
});

const fake = createRequire(import.meta.url).resolve(
  "../providers/codex/fake-app-server.ts",
);

/** The workspace's two providers; returns the fake ChatGPT's folder. */
async function addProviders(workspaceId: string): Promise<string> {
  const chatgpt = newId();
  server.db
    .insert(provider)
    .values([
      {
        id: newId(),
        workspaceId,
        preset: "deepseek",
        name: "deepseek",
        baseUrl: "https://example.test/v1",
        apiKeyRef: server.vault.set(workspaceId, "key", "sk-very-secret"),
      },
      {
        id: chatgpt,
        workspaceId,
        preset: "chatgpt",
        name: "chatgpt",
        baseUrl: "",
        apiKeyRef: null,
      },
    ])
    .run();
  const codexHome = join(subscriptionDir(server.dataDir, chatgpt), "codex");
  await mkdir(codexHome, { recursive: true });
  return codexHome;
}

/**
 * An API-key agent with a computer, allowed to delegate to its own provider
 * and to ChatGPT (the fake app-server). The parent and an API-key sub-agent
 * answer with the next step of one script.
 */
async function setUp(steps: ScriptedStep[], access?: "ask") {
  root = await mkdtemp(join(tmpdir(), "chagent-delegation-"));
  let script = sequenceModel([{ text: "Salut." }]);
  const computers = folderComputers(root);
  server = await createSignedInApp({
    modelFactory: () => script.model,
    computers,
    codexCommand: [process.execPath, fake],
  });
  const workspaceId = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  ).id;
  const codexHome = await addProviders(workspaceId);
  const created = createAgentResponseSchema.parse(
    await (
      await server.browser.post(`/api/workspaces/${workspaceId}/agents`, {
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
  const row = server.db
    .select({ id: agent.id, path: agent.filePath, memberId: member.id })
    .from(agent)
    .innerJoin(member, eq(member.agentId, agent.id))
    .where(eq(agent.handle, "moka"))
    .get();
  const path = row?.path ?? "";
  const file = await readAgentFile(path);
  await writeAgentFile(path, {
    ...file,
    header: { ...file.header, computer: true, ...(access && { access }) },
  });
  const allow = (delegates: { provider: string; model: string }[]) =>
    server.browser.get(`/api/agents/${row?.id}/delegates`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ delegates }),
    });
  script = sequenceModel(steps);
  return {
    threadId: created.threadId ?? "",
    home: join(root, row?.memberId ?? ""),
    path,
    codexHome,
    computers,
    allow,
    script: () => script,
  };
}

async function state(threadId: string) {
  const response = await server.browser.get(
    `/api/threads/${threadId}/messages`,
  );
  return threadStateSchema.parse(await response.json());
}

const post = (threadId: string, bodyMd: string) =>
  server.browser.post(`/api/threads/${threadId}/messages`, { bodyMd });

async function until<T>(read: () => Promise<T>, ok: (value: T) => boolean) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const value = await read();
    if (ok(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Nothing happened in time.");
}

const delegate = (to: string) => ({
  tool: {
    name: "delegate_task",
    input: { provider: to, task: "Écris fait.txt." },
  },
});
const bash = (command: string) => ({
  tool: { name: "bash", input: { command } },
});
const onItsKey = [{ provider: "deepseek", model: "deepseek-chat" }];

test("a sub-agent works on the same computer and reports back", async () => {
  const { threadId, home, allow, script } = await setUp([
    delegate("deepseek"),
    bash("echo oui > fait.txt"),
    { text: "Fichier écrit." },
    { text: "C’est fait." },
  ]);
  expect((await allow(onItsKey)).status).toBe(200);
  await post(threadId, "Délègue.");
  await server.runs.idle();
  const thread = await state(threadId);
  const [parent, child] = thread.toolCalls;
  expect(parent).toMatchObject({
    toolName: "delegate_task",
    status: "done",
    output: "Fichier écrit.",
    source: { server: "deepseek" },
  });
  expect(child).toMatchObject({
    toolName: "bash",
    status: "done",
    parentId: parent?.id,
  });
  expect(await readFile(join(home, "fait.txt"), "utf8")).toBe("oui\n");
  expect(thread.messages.at(-1)?.bodyMd).toBe("C’est fait.");
  // The sub-agent sees its task, not the conversation, and cannot delegate.
  expect(script().prompts[1]).toContain("sous-agent temporaire");
  expect(script().prompts[1]).not.toContain("Délègue.");
  expect(script().prompts[3]).toContain("Fichier écrit.");
});

test("its actions wait for the same approval as the agent's", async () => {
  const { threadId, home, allow } = await setUp(
    [
      delegate("deepseek"),
      bash("touch fait.txt"),
      { text: "Rapport." },
      { text: "Fini." },
    ],
    "ask",
  );
  await allow(onItsKey);
  await post(threadId, "Délègue.");
  const waiting = await until(
    () => state(threadId),
    (s) => s.runs.at(-1)?.status === "waiting",
  );
  const child = waiting.toolCalls[1];
  expect(child?.status).toBe("pending");
  await expect(readFile(join(home, "fait.txt"))).rejects.toThrow();
  await server.browser.post(`/api/tool-calls/${child?.id}/decision`, {
    decision: "allow",
  });
  await server.runs.idle();
  const after = await state(threadId);
  expect(after.toolCalls.map((call) => call.status)).toEqual(["done", "done"]);
  expect(after.messages.at(-1)?.bodyMd).toBe("Fini.");
  await readFile(join(home, "fait.txt"));
});

test("only a provider a human ticked can be delegated to", async () => {
  const { threadId, computers, allow } = await setUp([
    delegate("chatgpt"),
    { text: "Tant pis." },
  ]);
  expect((await allow([{ provider: "inconnu", model: "m" }])).status).not.toBe(
    200,
  );
  await allow(onItsKey);
  await post(threadId, "Délègue à ChatGPT.");
  await server.runs.idle();
  expect((await state(threadId)).toolCalls[0]?.status).not.toBe("done");
  expect(computers.calls).toEqual([]);
});

test("a ChatGPT sub-agent gets the computer tools only", async () => {
  const { threadId, codexHome, allow } = await setUp([
    delegate("chatgpt"),
    { text: "Reçu." },
  ]);
  await writeFile(
    join(codexHome, "fake-script.json"),
    JSON.stringify([
      { say: "Je regarde." },
      { tool: "bash", arguments: { command: "echo codex" } },
      { say: "Rapport de Codex." },
    ]),
  );
  await allow([{ provider: "chatgpt", model: "gpt-test" }]);
  await post(threadId, "Délègue.");
  await server.runs.idle();
  const thread = await state(threadId);
  expect(thread.toolCalls).toMatchObject([
    { output: "Rapport de Codex.", status: "done" },
    { toolName: "bash", output: "codex\n" },
  ]);
  const log = await readFile(join(codexHome, "fake-log.jsonl"), "utf8");
  const started = log.split("\n").find((line) => line.includes("thread/start"));
  expect(started).toContain('"ephemeral":true');
  expect(started).toContain('"name":"edit_file"');
  expect(started).not.toContain("delegate_task");
  expect(started).not.toContain("ask_user");
});

test("a restart drops what the lost sub-agent asked for", async () => {
  const { threadId, computers, allow } = await setUp(
    [delegate("deepseek"), bash("touch jamais.txt")],
    "ask",
  );
  await allow(onItsKey);
  await post(threadId, "Délègue.");
  const waiting = await until(
    () => state(threadId),
    (s) => s.runs.at(-1)?.status === "waiting",
  );
  const next = sequenceModel([{ text: "La délégation a été coupée." }]);
  const restarted = createRunService({
    db: server.db,
    vault: server.vault,
    registry: createSecretRegistry(),
    modelFactory: () => next.model,
    computers,
  });
  restarted.recover();
  await restarted.idle();
  const after = await state(threadId);
  expect(after.toolCalls.map((call) => call.status)).toEqual([
    "error",
    "denied",
  ]);
  expect(after.runs.at(-1)?.status).toBe("done");
  expect(next.prompts[0]).toContain("redémarrage");
  expect(computers.calls).toEqual([]);
  // The first service still holds the lost turn: a real restart killed it.
  await server.runs.cancel(waiting.runs.at(-1)?.id ?? "");
});
