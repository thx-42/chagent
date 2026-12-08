import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { projectSessionSchema } from "@chagent/shared";
import { isNotNull } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { member } from "../db/schema.ts";
import {
  type AgentSetup,
  call,
  startWithAgent,
} from "./project-agent-testing.ts";

let started: AgentSetup | undefined;

afterEach(async () => {
  await started?.cleanup();
  started = undefined;
});

test("a session's agent works in its own worktree; the repository waits for the merge", async () => {
  const { setup, base, script } = await startWithAgent("edit", [
    call("project_bash", {
      command:
        "echo 'créneaux' > slots.txt && git add slots.txt && git commit -qm slots",
    }),
    { text: "Fait." },
  ]);
  started = setup;
  await setup.sh("git add -A && git commit -qm départ --allow-empty");
  const members = setup.server.db
    .select({ id: member.id })
    .from(member)
    .where(isNotNull(member.agentId))
    .all();
  const response = await setup.server.browser.post(`${base}/sessions`, {
    agentMemberId: members[0]?.id,
    title: "Choix du créneau",
  });
  const body = await response.json();
  expect(body).toMatchObject({ state: "active" });
  const created = projectSessionSchema.parse(body);
  expect(created.branch).toMatch(/^session\/choix-du-creneau-/);
  await setup.server.browser.post(`/api/threads/${created.threadId}/messages`, {
    bodyMd: "Ajoute les créneaux.",
  });
  await setup.server.runs.idle();

  expect(script().prompts[0]).toContain(created.path);
  const inSession = join(setup.dir, created.path.slice("/workspace".length));
  expect(await readFile(join(inSession, "slots.txt"), "utf8")).toBe(
    "créneaux\n",
  );
  await expect(
    readFile(join(setup.dir, "slots.txt"), "utf8"),
  ).rejects.toThrow();

  const merged = await setup.server.browser.post(
    `${base}/sessions/${created.id}/merge`,
    { dropBranch: true },
  );
  expect(merged.status).toBe(204);
  expect(await readFile(join(setup.dir, "slots.txt"), "utf8")).toBe(
    "créneaux\n",
  );
});

test("a session answered by a bare model runs that model without the agent's persona, and switches back", async () => {
  const { setup, base, script, requested } = await startWithAgent("edit", [
    { text: "Un." },
    { text: "Deux." },
  ]);
  started = setup;
  await setup.sh("git add -A && git commit -qm départ --allow-empty");
  const agentMemberId = setup.server.db
    .select({ id: member.id })
    .from(member)
    .where(isNotNull(member.agentId))
    .get()?.id;
  const created = projectSessionSchema.parse(
    await (
      await setup.server.browser.post(`${base}/sessions`, {
        agentMemberId,
        title: "Modèle seul",
        ownBranch: false,
        responder: {
          kind: "model",
          provider: "deepseek",
          model: "deepseek-reasoner",
          effort: "high",
        },
      })
    ).json(),
  );
  expect(created.responder).toMatchObject({
    kind: "model",
    model: "deepseek-reasoner",
  });

  const say = async (text: string) => {
    await setup.server.browser.post(
      `/api/threads/${created.threadId}/messages`,
      { bodyMd: text },
    );
    await setup.server.runs.idle();
  };
  await say("Bonjour.");
  expect(requested.at(-1)).toBe("deepseek-reasoner");
  expect(script().prompts[0]).not.toContain("Tu es Moka.");

  const back = await setup.server.browser.get(
    `${base}/sessions/${created.id}/responder`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "agent" }),
    },
  );
  expect(projectSessionSchema.parse(await back.json()).responder).toEqual({
    kind: "agent",
  });
  await say("Encore.");
  expect(requested.at(-1)).toBe("deepseek-chat");
  expect(script().prompts[1]).toContain("Tu es Moka.");

  const unknown = await setup.server.browser.get(
    `${base}/sessions/${created.id}/responder`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "model", provider: "nope", model: "x" }),
    },
  );
  expect(unknown.status).toBe(409);
});
