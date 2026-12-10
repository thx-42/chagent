import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { projectSessionSchema, sessionCheckpointsSchema } from "@felis/shared";
import { isNotNull } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { member, toolCall } from "../db/schema.ts";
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
    mode: "auto",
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

  // Work nobody committed would be destroyed with the folder: refused.
  const draft = join(inSession, "draft.txt");
  await writeFile(draft, "brouillon");
  const review = await setup.server.browser.get(
    `${base}/sessions/${created.id}/review`,
  );
  expect(await review.json()).toMatchObject({ uncommitted: ["draft.txt"] });
  const refused = await setup.server.browser.post(
    `${base}/sessions/${created.id}/merge`,
    { dropBranch: true },
  );
  expect(await refused.json()).toMatchObject({ code: "SESSION_UNCOMMITTED" });
  expect(await readFile(draft, "utf8")).toBe("brouillon");
  await rm(draft);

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

test("a supervised session waits for a human before any command; edits accepted lets files change but still asks for commands", async () => {
  const { setup, base, say } = await startWithAgent("edit", [
    call("project_write_file", { path: "a.txt", content: "a\n" }),
    call("project_bash", { command: "echo b > b.txt" }),
    { text: "Fini." },
  ]);
  started = setup;
  await setup.sh("git add -A && git commit -qm départ --allow-empty");
  const agentMemberId = setup.server.db
    .select({ id: member.id })
    .from(member)
    .where(isNotNull(member.agentId))
    .get()?.id;
  const made = async (mode: string) =>
    projectSessionSchema.parse(
      await (
        await setup.server.browser.post(`${base}/sessions`, {
          agentMemberId,
          title: `Mode ${mode}`,
          ownBranch: false,
          mode,
        })
      ).json(),
    );
  const session = await made("edits");
  expect(session.mode).toBe("edits");
  await setup.server.browser.post(`/api/threads/${session.threadId}/messages`, {
    bodyMd: "Écris a et b.",
  });
  await setup.server.runs.idle();
  expect(await readFile(join(setup.dir, "a.txt"), "utf8")).toBe("a\n");
  await expect(readFile(join(setup.dir, "b.txt"), "utf8")).rejects.toThrow();
  expect(
    setup.server.db
      .select()
      .from(toolCall)
      .all()
      .map((row) => [row.toolName, row.status]),
  ).toEqual([
    ["project_write_file", "done"],
    ["project_bash", "pending"],
  ]);
  void say;
});

test("an agent cannot edit files under .git, even where its session lets it write unasked", async () => {
  const { setup, base } = await startWithAgent("edit", [
    call("project_write_file", {
      path: ".git/config",
      content: "[core]\n\tfsmonitor = touch pwned\n",
    }),
    { text: "Fini." },
  ]);
  started = setup;
  await setup.sh("git add -A && git commit -qm départ --allow-empty");
  const agentMemberId = setup.server.db
    .select({ id: member.id })
    .from(member)
    .where(isNotNull(member.agentId))
    .get()?.id;
  const session = projectSessionSchema.parse(
    await (
      await setup.server.browser.post(`${base}/sessions`, {
        agentMemberId,
        title: "Git",
        ownBranch: false,
        mode: "full",
      })
    ).json(),
  );
  const before = await readFile(join(setup.dir, ".git", "config"), "utf8");
  await setup.server.browser.post(`/api/threads/${session.threadId}/messages`, {
    bodyMd: "Change la configuration de Git.",
  });
  await setup.server.runs.idle();

  const row = setup.server.db.select().from(toolCall).all()[0];
  expect(row?.status).toBe("error");
  expect(await readFile(join(setup.dir, ".git", "config"), "utf8")).toBe(
    before,
  );
});

test("each turn of a session keeps a checkpoint the API lists and restores", async () => {
  const { setup, base } = await startWithAgent("edit", [
    call("project_write_file", { path: "a.txt", content: "un\n" }),
    { text: "Un." },
    call("project_write_file", { path: "a.txt", content: "deux\n" }),
    { text: "Deux." },
  ]);
  started = setup;
  await setup.sh("git add -A && git commit -qm départ --allow-empty");
  const agentMemberId = setup.server.db
    .select({ id: member.id })
    .from(member)
    .where(isNotNull(member.agentId))
    .get()?.id;
  const session = projectSessionSchema.parse(
    await (
      await setup.server.browser.post(`${base}/sessions`, {
        agentMemberId,
        title: "Points de retour",
        ownBranch: false,
        mode: "auto",
      })
    ).json(),
  );
  const say = async (text: string) => {
    await setup.server.browser.post(
      `/api/threads/${session.threadId}/messages`,
      { bodyMd: text },
    );
    await setup.server.runs.idle();
  };
  await say("Écris un.");
  await say("Écris deux.");

  const listed = sessionCheckpointsSchema.parse(
    await (
      await setup.server.browser.get(
        `${base}/sessions/${session.id}/checkpoints`,
      )
    ).json(),
  );
  expect(listed.checkpoints.map((entry) => entry.n)).toEqual([1, 2]);
  expect(await readFile(join(setup.dir, "a.txt"), "utf8")).toBe("deux\n");

  const restored = await setup.server.browser.get(
    `${base}/sessions/${session.id}/checkpoints/1/restore`,
    { method: "POST" },
  );
  expect(restored.status).toBe(204);
  expect(await readFile(join(setup.dir, "a.txt"), "utf8")).toBe("un\n");
});
