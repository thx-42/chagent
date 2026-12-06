// Statuses as others see them: humans by their pages, agents by what they do.
import { myPresenceSchema, statusesSchema } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { member, provider } from "../db/schema.ts";
import { createPresence } from "../presence/presence.ts";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

async function setUp() {
  server = await createSignedInApp();
  const { ws, humanId } = await workspaceWithMoka(server);
  const userId =
    server.db
      .select({ id: member.userId })
      .from(member)
      .where(eq(member.id, humanId))
      .get()?.id ?? "";
  const statuses = async () =>
    statusesSchema.parse(
      await (await server.browser.get(`/api/workspaces/${ws}/statuses`)).json(),
    ).statuses;
  const moka = async () =>
    Object.entries(await statuses()).find(([id]) => id !== humanId)?.[1];
  return { userId, humanId, statuses, moka };
}

test("a human is offline until a page reports, then shows their choice", async () => {
  const { humanId, statuses } = await setUp();
  expect((await statuses())[humanId]).toBe("offline");
  await server.browser.post("/api/me/presence", { active: true });
  expect((await statuses())[humanId]).toBe("online");
  const response = await server.browser.get("/api/me/presence", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ choice: "invisible" }),
  });
  expect(myPresenceSchema.parse(await response.json())).toEqual({
    choice: "invisible",
    status: "offline",
  });
  expect((await statuses())[humanId]).toBe("offline");
});

test("ten minutes without a touch is idle; a closed page is offline", async () => {
  const { userId } = await setUp();
  let now = 0;
  const presence = createPresence(server.db, () => now);
  presence.beat(userId, true);
  for (let minute = 1; minute <= 9; minute += 1) {
    now = minute * 60_000;
    presence.beat(userId, false);
  }
  expect(presence.status(userId)).toBe("online");
  now = 10 * 60_000;
  presence.beat(userId, false);
  expect(presence.status(userId)).toBe("idle");
  presence.beat(userId, true);
  expect(presence.status(userId)).toBe("online");
  now += 4 * 60_000;
  expect(presence.status(userId)).toBe("offline");
});

test("an agent is online while its model is there, offline without it", async () => {
  const { moka } = await setUp();
  expect(await moka()).toBe("online");
  const byAgent = statusesSchema.parse(
    await (await server.browser.get("/api/me/agent-statuses")).json(),
  );
  expect(Object.values(byAgent.statuses)).toEqual(["online"]);
  server.db.delete(provider).run();
  expect(await moka()).toBe("offline");
});
