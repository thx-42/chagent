import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type AgentHeader, agentAppearanceSchema } from "@chagent/shared";
import { afterEach, expect, test } from "vitest";
import { agentFilePath, writeAgentFile } from "../../agents/agent-store.ts";
import { folderComputers } from "../../computers/testing.ts";
import { newId } from "../../db/id.ts";
import { agent, handle, member, workspace } from "../../db/schema.ts";
import { createTestDatabase } from "../../db/testing.ts";
import { fillTemplate } from "../workflow-graph.ts";
import { runBashNode, runReadFileNode } from "./computer-nodes.ts";

let cleanup: () => Promise<void> = async () => undefined;
afterEach(() => cleanup());

type Powers = Pick<AgentHeader, "computer" | "access">;

/** Three agents: one with its computer, one that asks first, one without. */
async function setUp() {
  const base = await createTestDatabase();
  const root = await mkdtemp(join(tmpdir(), "chagent-nodes-"));
  cleanup = async () => {
    await base.cleanup();
    await rm(root, { recursive: true, force: true });
  };
  const { db } = base;
  const workspaceId = newId();
  db.insert(workspace)
    .values({
      id: workspaceId,
      name: "M",
      icon: "M",
      locale: "fr",
      timezone: "Europe/Paris",
      createdAt: new Date(),
    })
    .run();
  const ids: Record<string, string> = {};
  const add = async (name: string, powers: Powers) => {
    const agentId = newId();
    const memberId = newId();
    const filePath = agentFilePath(root, workspaceId, name);
    db.insert(handle).values({ handle: name, agentId }).run();
    db.insert(agent)
      .values({ id: agentId, workspaceId, handle: name, filePath })
      .run();
    db.insert(member)
      .values({ id: memberId, workspaceId, agentId, role: "agent" })
      .run();
    await writeAgentFile(filePath, {
      header: {
        handle: name,
        provider: "p",
        model: "m",
        name,
        description: "",
        appearance: agentAppearanceSchema.parse({ hue: 1, pattern: "solid" }),
        ...powers,
      },
      body: "",
    });
    ids[name] = memberId;
  };
  await add("moka", { computer: true });
  await add("lili", { computer: true, access: "ask" });
  await add("nemo", {});
  const computers = folderComputers(join(root, "computers"));
  return { deps: { db, computers }, workspaceId, ids, computers };
}

const run = <N>(workspaceId: string, node: N) => ({
  node,
  workspaceId,
  workflowRunId: "r",
  values: new Map([["start", { by: "teo" }]]),
  fill: (text: string) =>
    fillTemplate(text, new Map([["start", { by: "teo" }]])),
  parents: [],
  signal: new AbortController().signal,
});

const bash = (computer: string, script: string) => ({
  id: "stats",
  type: "bash" as const,
  config: { computer, script, timeoutSeconds: 10 },
});

test("runs the script in the agent's computer and keeps a failing exit code", async () => {
  const { deps, workspaceId, ids, computers } = await setUp();
  await computers.writeFile(ids.moka ?? "", {
    path: "disk.txt",
    content: "91%",
  });
  const ok = await runBashNode(
    deps,
    run(workspaceId, bash("moka", "echo {{ start.by }}; cat disk.txt")),
  );
  expect(ok).toEqual({
    status: "done",
    output: { output: "teo\n91%", exit_code: "0" },
  });
  const failing = await runBashNode(
    deps,
    run(workspaceId, bash("moka", "exit 3")),
  );
  expect(failing.output.exit_code).toBe("3");
  const read = await runReadFileNode(
    deps,
    run(workspaceId, {
      id: "f",
      type: "read_file" as const,
      config: { computer: "moka", path: "disk.txt" },
    }),
  );
  expect(read.output).toEqual({ content: "91%" });
});

test("refuses an agent that asks first, has no computer or does not exist", async () => {
  const { deps, workspaceId } = await setUp();
  await expect(
    runBashNode(deps, run(workspaceId, bash("lili", "ls"))),
  ).rejects.toMatchObject({ code: "NODE_NEEDS_APPROVAL" });
  await expect(
    runBashNode(deps, run(workspaceId, bash("nemo", "ls"))),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(
    runBashNode(deps, run(workspaceId, bash("ghost", "ls"))),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(
    runBashNode({ db: deps.db }, run(workspaceId, bash("moka", "ls"))),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});
