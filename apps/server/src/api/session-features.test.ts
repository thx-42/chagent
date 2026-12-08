import { projectSessionSchema, workspaceFeaturesSchema } from "@chagent/shared";
import { isNotNull } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { member } from "../db/schema.ts";
import { type AgentSetup, startWithAgent } from "./project-agent-testing.ts";
import { createSignedInApp } from "./testing.ts";

let started: AgentSetup | undefined;
let plain: Awaited<ReturnType<typeof createSignedInApp>> | undefined;

afterEach(async () => {
  await started?.cleanup();
  await plain?.cleanup();
  started = undefined;
  plain = undefined;
});

test("a workspace has no code mode until it is wanted: an owner turns it on and off", async () => {
  plain = await createSignedInApp();
  const { browser } = plain;
  const made = await browser.post("/api/workspaces", {
    name: "Entreprise",
    icon: "🏢",
    color: "#7b93ff",
    locale: "fr",
    timezone: "Europe/Paris",
  });
  const { id } = (await made.json()) as { id: string };
  const read = async () =>
    workspaceFeaturesSchema.parse(
      await (await browser.get(`/api/workspaces/${id}/features`)).json(),
    );
  expect(await read()).toEqual({ code: false });

  const put = (code: boolean) =>
    browser.get(`/api/workspaces/${id}/features`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
  expect((await put(true)).status).toBe(200);
  expect(await read()).toEqual({ code: true });
  expect((await put(false)).status).toBe(200);
  expect(await read()).toEqual({ code: false });
});

test("creating a project turns the code mode on, and /new opens a session with the same defaults", async () => {
  const { setup, base } = await startWithAgent("edit", [{ text: "Ok." }]);
  started = setup;
  await setup.sh("git add -A && git commit -qm départ --allow-empty");
  const { browser, db } = setup.server;
  const features = workspaceFeaturesSchema.parse(
    await (
      await browser.get(`/api/workspaces/${setup.workspaceId}/features`)
    ).json(),
  );
  expect(features.code).toBe(true);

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
