// A human reads, writes and erases memories from the library (D-092).
import {
  memoriesSchema,
  memoryPreviewSchema,
  memorySchema,
} from "@chagent/shared";
import { afterEach, expect, test } from "vitest";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

test("add, see it injected, preview, change, delete; a temporary one needs an end", async () => {
  server = await createSignedInApp();
  const { ws } = await workspaceWithMoka(server);
  const base = `/api/workspaces/${ws}/memories`;
  const input = {
    ownerMemberId: null,
    type: "permanent",
    text: "Teo habite à Lyon.",
  };
  const created = await server.browser.post(base, input);
  expect(created.status).toBe(201);
  const row = memorySchema.parse(await created.json());
  const listed = memoriesSchema.parse(
    await (await server.browser.get(base)).json(),
  );
  expect(listed.memories[0]).toMatchObject({ id: row.id, injected: true });
  expect(listed.usedTokens).toBeGreaterThan(0);
  const preview = await server.browser.get(
    `/api/workspaces/${ws}/memory-preview?agent=x`,
  );
  expect(memoryPreviewSchema.parse(await preview.json()).text).toContain(
    "Lyon",
  );
  const changed = await server.browser.get(`${base}/${row.id}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...input, text: "Teo habite à Paris." }),
  });
  expect(memorySchema.parse(await changed.json()).text).toBe(
    "Teo habite à Paris.",
  );
  const endless = await server.browser.post(base, {
    ...input,
    type: "temporary",
  });
  expect(endless.status).toBe(400);
  await server.browser.get(`${base}/${row.id}`, { method: "DELETE" });
  expect(
    memoriesSchema.parse(await (await server.browser.get(base)).json())
      .memories,
  ).toEqual([]);
});
