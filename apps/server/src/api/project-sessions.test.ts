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
