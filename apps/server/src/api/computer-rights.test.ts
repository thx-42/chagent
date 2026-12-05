// A human gives and takes an agent's computers (D-107).
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { computerStatusSchema } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { readAgentFile } from "../agents/agent-store.ts";
import { addComputer } from "../computers/rows.ts";
import { folderComputers } from "../computers/testing.ts";
import { agent } from "../db/schema.ts";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
let root: string;
afterEach(async () => {
  await server.cleanup();
  await rm(root, { recursive: true, force: true });
});

test("a human gives and takes a computer, written in the agent file", async () => {
  root = await mkdtemp(join(tmpdir(), "chagent-rights-"));
  server = await createSignedInApp({ computers: folderComputers(root) });
  const { ws } = await workspaceWithMoka(server);
  const moka = server.db
    .select({ id: agent.id, path: agent.filePath })
    .from(agent)
    .where(eq(agent.handle, "moka"))
    .get();
  const id = addComputer(server.db, ws);
  const ticked = async () =>
    computerStatusSchema
      .parse(
        await (
          await server.browser.get(`/api/agents/${moka?.id}/computer`)
        ).json(),
      )
      .computers.map((entry) => [entry.id, entry.allowed]);
  const allow = async (allowed: boolean) => {
    const response = await server.browser.get(
      `/api/computers/${id}/agents/${moka?.id}`,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ allowed }),
      },
    );
    expect(response.status).toBe(200);
  };
  const header = async () => (await readAgentFile(moka?.path ?? "")).header;

  await allow(true);
  expect((await header()).computers).toEqual([id]);
  expect(await ticked()).toEqual([[id, true]]);
  await allow(false);
  expect((await header()).computer).toBeUndefined();
  expect(await ticked()).toEqual([[id, false]]);
});
