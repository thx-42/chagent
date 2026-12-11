import { projectStatsSchema, projectThreadSchema } from "@felis/shared";
import { afterEach, expect, test } from "vitest";
import { newId } from "../db/id.ts";
import { member, run } from "../db/schema.ts";
import { gitServer } from "./project-git-testing.ts";

let setup: Awaited<ReturnType<typeof gitServer>>;

afterEach(async () => {
  await setup.cleanup();
});

test("a project is counted from its conversation, and starts at zero", async () => {
  setup = await gitServer();
  const { server, workspaceId, project } = setup;
  const base = `/api/workspaces/${workspaceId}/projects/${project.id}`;
  const read = async () =>
    projectStatsSchema.parse(
      await (await server.browser.get(`${base}/stats`)).json(),
    );
  expect(await read()).toEqual({
    messages: 0,
    totals: { runs: 0, inputTokens: 0, outputTokens: 0 },
    toolCalls: 0,
    workMs: 0,
  });
  const { threadId } = projectThreadSchema.parse(
    await (await server.browser.post(`${base}/thread`, {})).json(),
  );
  await server.browser.post(`/api/threads/${threadId}/messages`, {
    bodyMd: "Bonjour",
    mentions: { members: [] },
  });
  const author = server.db.select({ id: member.id }).from(member).get();
  server.db
    .insert(run)
    .values({
      id: newId(),
      threadId,
      agentMemberId: author?.id ?? "",
      status: "done",
      providerId: "p",
      model: "m",
      usageJson: { inputTokens: 120, outputTokens: 30 },
      startedAt: new Date("2026-12-01T10:00:00Z"),
      endedAt: new Date("2026-12-01T10:00:05Z"),
    })
    .run();
  expect(await read()).toEqual({
    messages: 1,
    totals: { runs: 1, inputTokens: 120, outputTokens: 30 },
    toolCalls: 0,
    workMs: 5000,
  });
});
