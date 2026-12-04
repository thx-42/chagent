import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createAgentResponseSchema,
  createdRoomSchema,
  providerModelsSchema,
  providerSchema,
  type Run,
  sidebarSchema,
  workspaceSchema,
  z,
} from "@chagent/shared";
import type { Browser } from "../../auth/testing/passkey-client.ts";
import { type RunningServer, startServer, waitFor } from "../harness.ts";
import { install, ok, say, state } from "../journey-helpers.ts";

const env = z
  .object({
    CHAGENT_TEST_API_KEY: z
      .string({ error: "Donnez CHAGENT_TEST_API_KEY (clé OpenCode Go)." })
      .min(1),
    CHAGENT_TEST_MODEL: z.string().default("deepseek-v4.1-flash"),
  })
  .parse(process.env);

export const apiKey = env.CHAGENT_TEST_API_KEY;
export const model = env.CHAGENT_TEST_MODEL;

export type Live = {
  dataDir: string;
  server: RunningServer;
  browser: Browser;
  workspaceId: string;
  models: string[];
  agentId: string;
  roomId: string;
  greetingThreadId: string;
};

async function json<T>(
  response: Promise<Response>,
  schema: z.ZodType<T>,
  label: string,
): Promise<T> {
  return schema.parse(await (await ok(response, label)).json());
}

async function createWorkspace(browser: Browser): Promise<string> {
  const workspace = await json(
    browser.post("/api/workspaces", {
      name: "Maison",
      icon: "M",
      locale: "fr",
      timezone: "Europe/Paris",
    }),
    workspaceSchema,
    "workspace",
  );
  return workspace.id;
}

async function connectProvider(browser: Browser, workspaceId: string) {
  const provider = await json(
    browser.post(`/api/workspaces/${workspaceId}/providers`, {
      preset: "opencode-go",
      apiKey,
    }),
    providerSchema,
    "fournisseur",
  );
  const { models } = await json(
    browser.get(`/api/providers/${provider.id}/models`),
    providerModelsSchema,
    "modèles",
  );
  return { name: provider.name, models };
}

async function createAgent(
  browser: Browser,
  workspaceId: string,
  provider: string,
) {
  const base = `/api/workspaces/${workspaceId}`;
  const agent = await json(
    browser.post(`${base}/agents`, {
      handle: "minou",
      name: "Minou",
      description: "Assistant",
      appearance: { hue: 24, pattern: "solid" },
      provider,
      model,
      body: "Tu es Minou. Réponds en français, très brièvement.",
    }),
    createAgentResponseSchema,
    "agent",
  );
  const sidebar = await json(
    browser.get(`${base}/sidebar`),
    sidebarSchema,
    "barre latérale",
  );
  const roomId = sidebar.rooms[0]?.id;
  if (!roomId || !agent.threadId) throw new Error("#général est absent.");
  return { agentId: agent.id, roomId, greetingThreadId: agent.threadId };
}

/** A real server with one workspace, the real provider and one agent. */
export async function createLive(): Promise<Live> {
  const dataDir = await mkdtemp(join(tmpdir(), "chagent-live-"));
  const server = await startServer({ dataDir, expectLink: true });
  const browser = await install(server);
  const workspaceId = await createWorkspace(browser);
  const provider = await connectProvider(browser, workspaceId);
  const agent = await createAgent(browser, workspaceId, provider.name);
  return {
    dataDir,
    server,
    browser,
    workspaceId,
    models: provider.models,
    ...agent,
  };
}

/** A conversation of its own: a new room answered by the same agent. */
export async function newThread(live: Live, title: string): Promise<string> {
  const base = `/api/workspaces/${live.workspaceId}`;
  const { members } = await json(
    live.browser.get(`${base}/sidebar`),
    sidebarSchema,
    "barre latérale",
  );
  const agent = members.find((entry) => entry.agentId === live.agentId);
  if (!agent) throw new Error("agent absent");
  const room = await json(
    live.browser.post(`${base}/rooms`, {
      name: title,
      categoryId: null,
      principalAgentMemberId: agent.id,
    }),
    createdRoomSchema,
    "nouveau salon",
  );
  return room.threadId;
}

/** Shows what the model really said, for a human to judge. */
export function print(text: string): void {
  process.stdout.write(`\n${text}\n`);
}

/** Waits for the latest run of the thread to end, and fails loudly if it did. */
export async function settled(live: Live, threadId: string): Promise<Run> {
  const run = await waitFor(
    async () => {
      const last = (await state(live.browser, threadId)).runs.at(-1);
      if (!last || last.status === "running") throw new Error("en cours");
      return last;
    },
    "la fin de la réponse",
    90_000,
  );
  if (run.status === "error") throw new Error(run.error ?? "échec sans détail");
  return run;
}

export async function ask(
  live: Live,
  threadId: string,
  question: string,
): Promise<string> {
  await say(live.browser, threadId, question);
  await settled(live, threadId);
  const answer = (await state(live.browser, threadId)).messages.at(-1)?.bodyMd;
  print(`> ${question}\n${answer}`);
  return answer ?? "";
}

/** Every file of the data directory that contains the key in clear text. */
export async function filesHoldingTheKey(dataDir: string): Promise<string[]> {
  const entries = await readdir(dataDir, {
    recursive: true,
    withFileTypes: true,
  });
  const found: string[] = [];
  for (const entry of entries.filter((item) => item.isFile())) {
    const path = join(entry.parentPath, entry.name);
    if ((await readFile(path)).includes(apiKey)) found.push(path);
  }
  return found;
}

export async function closeLive(live: Live | undefined): Promise<void> {
  if (!live) return;
  await live.server.stop();
  await rm(live.dataDir, { recursive: true, force: true });
}
