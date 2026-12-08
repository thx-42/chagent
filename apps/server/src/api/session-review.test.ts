import {
  gitDiffLinesSchema,
  projectSessionSchema,
  sessionDiffSchema,
  sessionPullRequestSchema,
} from "@chagent/shared";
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

async function activeSession() {
  const { setup, base } = await startWithAgent("edit", [
    call("project_write_file", { path: "slots.txt", content: "9 h\n10 h\n" }),
    { text: "Fait." },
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
        title: "Créneaux",
        mode: "auto",
      })
    ).json(),
  );
  await setup.server.browser.post(`/api/threads/${session.threadId}/messages`, {
    bodyMd: "Écris les créneaux.",
  });
  await setup.server.runs.idle();
  return { setup, at: `${base}/sessions/${session.id}` };
}

test("a session's diff is read by scope, committed under the person's words, and its pull request named", async () => {
  const { setup, at } = await activeSession();
  const files = async (scope: string) =>
    sessionDiffSchema.parse(
      await (
        await setup.server.browser.get(`${at}/diff?scope=${scope}`)
      ).json(),
    ).files;
  expect(await files("uncommitted")).toEqual([
    { path: "slots.txt", added: 2, removed: 0 },
  ]);
  expect(await files("turn")).toEqual([
    { path: "slots.txt", added: 2, removed: 0 },
  ]);
  expect(await files("commits")).toEqual([]);

  const lines = gitDiffLinesSchema.parse(
    await (
      await setup.server.browser.get(
        `${at}/diff/lines?scope=uncommitted&path=slots.txt&start=0`,
      )
    ).json(),
  );
  expect(
    lines.lines.filter((line) => line.kind === "add").map((line) => line.text),
  ).toEqual(["9 h", "10 h"]);

  const committed = await setup.server.browser.post(`${at}/commit`, {
    message: "feat: ajoute les créneaux",
  });
  expect(committed.status).toBe(201);
  expect(await files("commits")).toEqual([
    { path: "slots.txt", added: 2, removed: 0 },
  ]);
  expect(await files("uncommitted")).toEqual([]);

  const again = await setup.server.browser.post(`${at}/commit`, {
    message: "rien",
  });
  expect(again.status).toBe(409);
  const unknown = await setup.server.browser.get(`${at}/diff?scope=nope`);
  expect(unknown.status).toBe(400);

  const pr = sessionPullRequestSchema.parse(
    await (await setup.server.browser.get(`${at}/pull-request`)).json(),
  );
  expect(pr.url).toBeNull();
});
