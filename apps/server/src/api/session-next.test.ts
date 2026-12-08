import { projectSessionSchema } from "@chagent/shared";
import { isNotNull } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { member } from "../db/schema.ts";
import { type AgentSetup, startWithAgent } from "./project-agent-testing.ts";

let started: AgentSetup | undefined;

afterEach(async () => {
  await started?.cleanup();
  started = undefined;
});

test("/new opens a session with the same defaults", async () => {
  const { setup, base } = await startWithAgent("edit", [{ text: "Ok." }]);
  started = setup;
  await setup.sh("git add -A && git commit -qm départ --allow-empty");
  const { browser, db } = setup.server;

  const agentMemberId = db
    .select({ id: member.id })
    .from(member)
    .where(isNotNull(member.agentId))
    .get()?.id;
  const first = projectSessionSchema.parse(
    await (
      await browser.post(`${base}/sessions`, {
        agentMemberId,
        title: "Choix du créneau",
        mode: "auto",
        responder: {
          kind: "model",
          provider: "deepseek",
          model: "deepseek-reasoner",
          effort: "high",
        },
      })
    ).json(),
  );
  const made = await browser.post(`${base}/sessions/${first.id}/next`, {});
  expect(made.status).toBe(201);
  const next = projectSessionSchema.parse(await made.json());
  expect(next.id).not.toBe(first.id);
  expect(next.title).toBe("Nouvelle session");
  expect(next.mode).toBe("auto");
  expect(next.responder).toEqual(first.responder);
  expect(next.agentMemberId).toBe(first.agentMemberId);
  expect(next.branch).not.toBeNull();
  expect(next.branch).not.toBe(first.branch);
});
