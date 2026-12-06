// Chiefs written in the agents' files move to their seats, once (D-129).
import { eq } from "drizzle-orm";
import pino from "pino";
import { afterEach, expect, test } from "vitest";
import { readAgentFile, writeAgentFile } from "../agents/agent-store.ts";
import { createSignedInApp } from "../api/testing.ts";
import { agent, member } from "../db/schema.ts";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { bossOf } from "./org-store.ts";
import { moveReportsToSeats } from "./seat-places.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

test("a reports_to in a file becomes the seat's chief and leaves the file", async () => {
  server = await createSignedInApp();
  const { humanId, agentId } = await workspaceWithMoka(server);
  const row = server.db.select().from(agent).where(eq(agent.id, agentId)).get();
  if (!row) throw new Error("Moka was not created");
  const file = await readAgentFile(row.filePath);
  await writeAgentFile(row.filePath, {
    ...file,
    header: { ...file.header, reportsTo: "teo" },
  });
  await moveReportsToSeats(server.db, pino({ enabled: false }));
  expect((await readAgentFile(row.filePath)).header.reportsTo).toBeUndefined();
  const seat = server.db
    .select({ id: member.id })
    .from(member)
    .where(eq(member.agentId, agentId))
    .get()?.id;
  expect(bossOf(server.db, seat ?? "")).toBe(humanId);
});
