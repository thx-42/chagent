// An agent turns finished scripts into a skill; another one runs them (D-083).
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createAgentResponseSchema,
  skillDetailSchema,
  threadStateSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import { z } from "zod";
import { readAgentFile, writeAgentFile } from "../agents/agent-store.ts";
import { folderComputers } from "../computers/testing.ts";
import { newId } from "../db/id.ts";
import { agent, member, provider } from "../db/schema.ts";
import { sequenceModel } from "../runs/testing.ts";
import { createSignedInApp } from "./testing.ts";

type Server = Awaited<ReturnType<typeof createSignedInApp>>;
let server: Server;
let root: string;
let computers: ReturnType<typeof folderComputers>;
let script = sequenceModel([{ text: "Salut." }]);
let ws: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "chagent-publish-"));
  computers = folderComputers(root);
  script = sequenceModel([{ text: "Salut." }]);
  server = await createSignedInApp({
    modelFactory: () => script.model,
    computers,
  });
  ws = workspaceSchema.parse(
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
});

afterEach(async () => {
  await server.cleanup();
  await rm(root, { recursive: true, force: true });
});

/** An agent with a computer, and the home folder of that computer. */
async function newAgent(handle: string) {
  script = sequenceModel([{ text: "Salut." }]);
  const created = createAgentResponseSchema.parse(
    await (
      await server.browser.post(`/api/workspaces/${ws}/agents`, {
        handle,
        name: handle,
        description: "",
        appearance: { hue: 240, pattern: "solid" },
        provider: "deepseek",
        model: "deepseek-chat",
        body: "Tu aides.",
      })
    ).json(),
  );
  await server.runs.idle();
  const row = server.db
    .select({ id: agent.id, path: agent.filePath, memberId: member.id })
    .from(agent)
    .innerJoin(member, eq(member.agentId, agent.id))
    .where(eq(agent.handle, handle))
    .get();
  const file = await readAgentFile(row?.path ?? "");
  await writeAgentFile(row?.path ?? "", {
    ...file,
    header: { ...file.header, computer: true },
  });
  // Only the first agent is born with a conversation: the others open one.
  const dm = created.threadId
    ? { threadId: created.threadId }
    : z
        .object({ threadId: z.string() })
        .parse(
          await (
            await server.browser.post(`/api/agents/${row?.id}/dm`, {})
          ).json(),
        );
  return {
    threadId: dm.threadId,
    home: join(root, row?.memberId ?? ""),
    memberId: row?.memberId ?? "",
  };
}

async function ask(
  threadId: string,
  steps: Parameters<typeof sequenceModel>[0],
) {
  script = sequenceModel(steps);
  await server.browser.post(`/api/threads/${threadId}/messages`, {
    bodyMd: "Vas-y.",
  });
  await server.runs.idle();
}

const good = "#!/usr/bin/env bash\nset -euo pipefail\necho sauvegarde faite\n";

const publish = (extra: object = {}) => ({
  tool: {
    name: "publish_skill",
    input: {
      name: "sauvegarde",
      description: "Sauvegarder les notes",
      body: "## Fichiers\n- `scripts/save.sh` : fait la sauvegarde ; `./scripts/save.sh`.",
      files: [{ source: "save.sh", path: "scripts/save.sh" }],
      ...extra,
    },
  },
});

async function published() {
  const response = await server.browser.get(
    `/api/workspaces/${ws}/skills/sauvegarde`,
  );
  return response.ok
    ? skillDetailSchema.parse(await response.json())
    : undefined;
}

test("a published script reaches another agent, ready to run", async () => {
  const author = await newAgent("moka");
  await computers.writeFile(author.memberId, {
    path: "save.sh",
    content: good,
  });
  await ask(author.threadId, [publish(), { text: "Publié." }]);
  expect((await published())?.files).toEqual([
    { path: "scripts/save.sh", content: good },
  ]);

  const other = await newAgent("pixel");
  await ask(other.threadId, [
    { tool: { name: "use_skill", input: { name: "sauvegarde" } } },
    {
      tool: {
        name: "bash",
        input: { command: "./skills/sauvegarde/scripts/save.sh" },
      },
    },
    { text: "Fait." },
  ]);
  expect(script.prompts[1]).toContain("skills/sauvegarde/");
  expect(script.prompts[2]).toContain("sauvegarde faite");
  // Each step is a line of the conversation; copying the files is not one.
  const thread = threadStateSchema.parse(
    await (
      await server.browser.get(`/api/threads/${other.threadId}/messages`)
    ).json(),
  );
  expect(thread.toolCalls.map((call) => call.toolName)).toEqual([
    "use_skill",
    "bash",
  ]);
  const copy = join(other.home, "skills/sauvegarde/scripts/save.sh");
  expect(await readFile(copy, "utf8")).toBe(good);
});

test.each([
  ["a script that goes on after a failure", "#!/bin/bash\necho ok\n", {}],
  ["a script that does not parse", `${good}if then\n`, {}],
  ["a file the Markdown says nothing of", good, { body: "Sauvegarde." }],
])("refuses %s, and nothing is shared", async (_, content, extra) => {
  const author = await newAgent("moka");
  await computers.writeFile(author.memberId, { path: "save.sh", content });
  await ask(author.threadId, [publish(extra), { text: "Raté." }]);
  expect(script.prompts[1]).toContain("save.sh");
  expect(await published()).toBeUndefined();
});

test("an existing skill is replaced only on request, with its new files", async () => {
  const author = await newAgent("moka");
  await computers.writeFile(author.memberId, {
    path: "save.sh",
    content: good,
  });
  await ask(author.threadId, [publish(), { text: "Publié." }]);
  const textOnly = { body: "Sans script.", files: [] };
  await ask(author.threadId, [publish(textOnly), { text: "Raté." }]);
  expect((await published())?.files).toHaveLength(1);
  await ask(author.threadId, [
    publish({ ...textOnly, replace: true }),
    { text: "Remplacé." },
  ]);
  expect(await published()).toMatchObject({ body: "Sans script.", files: [] });
});
