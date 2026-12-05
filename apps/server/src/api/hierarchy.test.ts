// A human places an agent in the org chart and sets its heartbeat.
import {
  agentHierarchySchema,
  createAgentResponseSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { schedule } from "../db/schema.ts";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

const none = {
  reportsTo: null,
  directLine: null,
  heartbeat: null,
  manageReports: null,
};

test("an agent answers to a chief, never in a loop, and wakes on its rhythm", async () => {
  server = await createSignedInApp();
  const { ws, agentId: moka } = await workspaceWithMoka(server);
  const pixel = createAgentResponseSchema.parse(
    await (
      await server.browser.post(`/api/workspaces/${ws}/agents`, {
        handle: "pixel",
        name: "Pixel",
        description: "",
        appearance: { hue: 30, pattern: "solid" },
        provider: "deepseek",
        model: "deepseek-chat",
        body: "Tu es Pixel.",
      })
    ).json(),
  ).id;
  const put = (id: string, body: unknown) =>
    server.browser.get(`/api/agents/${id}/hierarchy`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const placed = await put(pixel, {
    ...none,
    reportsTo: "moka",
    directLine: "teo",
    heartbeat: { everyMinutes: 30, from: "08:00", to: "22:00" },
  });
  expect(agentHierarchySchema.parse(await placed.json())).toMatchObject({
    reportsTo: "moka",
    directLine: "teo",
  });
  expect(
    server.db
      .select()
      .from(schedule)
      .where(eq(schedule.kind, "heartbeat"))
      .all(),
  ).toHaveLength(1);
  // Moka under Pixel would close a loop; a direct line to an agent is refused.
  expect((await put(moka, { ...none, reportsTo: "pixel" })).status).toBe(400);
  expect((await put(moka, { ...none, directLine: "pixel" })).status).toBe(400);
  expect((await put(moka, { ...none, reportsTo: "nobody" })).status).toBe(400);
  // Taking the heartbeat away takes it off the schedule.
  await put(pixel, { ...none, reportsTo: "moka" });
  expect(
    server.db
      .select()
      .from(schedule)
      .where(eq(schedule.kind, "heartbeat"))
      .all(),
  ).toHaveLength(0);
});
