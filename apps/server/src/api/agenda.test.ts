// The agenda gathers what is planned and what ran, in time order.
import { agendaSchema, workflowGraphSchema } from "@chagent/shared";
import { afterEach, expect, test } from "vitest";
import { addWakeup } from "../proactive/scheduler.ts";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

const graph = workflowGraphSchema.parse({
  nodes: [
    { id: "hourly", type: "schedule", config: { cron: "0 * * * *" } },
    { id: "now", type: "manual", config: {} },
    {
      id: "tell",
      type: "message",
      config: {
        agent: "moka",
        destination: { kind: "dm", human: "teo" },
        text: "Rapport.",
      },
    },
  ],
  edges: [
    { from: "hourly", to: "tell" },
    { from: "now", to: "tell" },
  ],
});

test("routines, a heartbeat, a reminder and a run, between two instants", async () => {
  server = await createSignedInApp();
  const { ws, humanId, agentId } = await workspaceWithMoka(server);
  const saved = server.workflows.save(
    { workspaceId: ws, memberId: humanId },
    { name: "Rapport", description: "", graph, active: true },
  );
  await server.browser.get(`/api/agents/${agentId}/hierarchy`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      reportsTo: null,
      directLine: null,
      heartbeat: { everyMinutes: 60 },
      manageReports: null,
    }),
  });
  const now = new Date();
  addWakeup(server.db, {
    workspaceId: ws,
    agentMemberId: humanId,
    at: new Date(now.getTime() + 30 * 60_000),
    timezone: "Europe/Paris",
    payload: { threadId: "t", note: "boire de l'eau", by: humanId },
    now,
  });
  await server.workflows.launch({
    workspaceId: ws,
    workflowId: saved.id,
    nodeId: "now",
    output: { by: "teo" },
  });
  const from = new Date(now.getTime() - 60_000).toISOString();
  const to = new Date(now.getTime() + 3 * 3_600_000 + 60_000).toISOString();
  const response = await server.browser.get(
    `/api/workspaces/${ws}/agenda?from=${from}&to=${to}`,
  );
  const { items } = agendaSchema.parse(await response.json());
  const count = (kind: string) =>
    items.filter((entry) => entry.kind === kind).length;
  expect(count("routine")).toBe(3);
  expect(count("heartbeat")).toBe(3);
  expect(items.find((entry) => entry.kind === "reminder")?.title).toBe(
    "boire de l'eau",
  );
  expect(items.find((entry) => entry.kind === "run")).toMatchObject({
    title: "Rapport",
    status: "done",
  });
  expect(items.map((entry) => entry.start)).toEqual(
    [...items.map((entry) => entry.start)].sort(),
  );
  const wrong = await server.browser.get(
    `/api/workspaces/${ws}/agenda?from=${to}&to=${from}`,
  );
  expect(wrong.status).toBe(400);
});
