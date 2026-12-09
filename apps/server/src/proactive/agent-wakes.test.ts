// The agent wakes on its own: a silent or talking heartbeat, a reminder (D-087).
import { dmResponseSchema } from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import pino from "pino";
import { afterEach, expect, test } from "vitest";
import { readAgentFile, writeAgentFile } from "../agents/agent-store.ts";
import { createSignedInApp } from "../api/testing.ts";
import { agent, member, message, schedule, thread } from "../db/schema.ts";
import { type ScriptedStep, sequenceModel } from "../runs/testing.ts";
import { createWakes } from "./agent-wakes.ts";
import { workspaceWithMoka } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

async function withMoka() {
  const script = { current: sequenceModel([{ text: "Salut." }]) };
  server = await createSignedInApp({
    modelFactory: () => script.current.model,
  });
  const { ws, agentId } = await workspaceWithMoka(server);
  const row = server.db.select().from(agent).where(eq(agent.id, agentId)).get();
  const file = await readAgentFile(row?.filePath ?? "");
  file.header.heartbeat = { everyMinutes: 30 };
  await writeAgentFile(row?.filePath ?? "", file);
  const mokaId =
    server.db
      .select({ id: member.id })
      .from(member)
      .where(eq(member.agentId, agentId))
      .get()?.id ?? "";
  const dm = dmResponseSchema.parse(
    await (await server.browser.post(`/api/agents/${agentId}/dm`, {})).json(),
  );
  const wakes = createWakes({
    db: server.db,
    logger: pino({ level: "silent" }),
    runs: server.runs,
    notify: () => undefined,
  });
  const play = (steps: ScriptedStep[]) => {
    script.current = sequenceModel(steps);
  };
  return { ws, mokaId, dm, wakes, play };
}

const visible = (threadId: string) =>
  server.db
    .select({ body: message.bodyMd })
    .from(message)
    .where(and(eq(message.threadId, threadId), eq(message.hidden, false)))
    .all()
    .map((row) => row.body);

const due = (
  ws: string,
  kind: "heartbeat" | "wakeup",
  refId: string,
  payload = null as Record<string, string> | null,
) => ({
  id: "due",
  workspaceId: ws,
  kind,
  refId,
  nodeId: null,
  payload,
  scheduledAt: new Date(),
});

test("a heartbeat keeps quiet when there is nothing, and speaks when it matters", async () => {
  const { ws, mokaId, dm, wakes, play } = await withMoka();
  play([{ text: "NOTHING" }]);
  await wakes.onDue(due(ws, "heartbeat", mokaId));
  expect(visible(dm.threadId)).toEqual([]);
  const hidden = server.db
    .select()
    .from(thread)
    .where(eq(thread.hidden, true))
    .all();
  expect(hidden).toHaveLength(1);
  play([{ text: "Le disque est plein à 97 %." }]);
  await wakes.onDue(due(ws, "heartbeat", mokaId));
  expect(visible(dm.threadId)).toEqual(["Le disque est plein à 97 %."]);
  // One hidden thread for all its visits, absent from the sidebar.
  expect(
    server.db.select().from(thread).where(eq(thread.hidden, true)).all(),
  ).toHaveLength(1);
  const dms = await (await server.browser.get("/api/dms")).text();
  expect(dms).not.toContain(hidden[0]?.id);
});

test("a reminder brings the agent back in the thread where it was asked", async () => {
  const { ws, mokaId, dm, wakes, play } = await withMoka();
  play([
    {
      tool: {
        name: "schedule_wakeup",
        input: { inMinutes: 2, note: "boire de l'eau" },
      },
    },
    { text: "Je te le rappelle dans 2 minutes." },
  ]);
  await server.browser.post(`/api/threads/${dm.threadId}/messages`, {
    bodyMd: "Rappelle-moi dans 2 minutes de boire de l'eau.",
  });
  await server.runs.idle();
  const entry = server.db
    .select()
    .from(schedule)
    .where(eq(schedule.kind, "wakeup"))
    .get();
  expect(entry?.payload).toMatchObject({
    threadId: dm.threadId,
    note: "boire de l'eau",
  });
  play([{ text: "C'est l'heure : bois un verre d'eau !" }]);
  await wakes.onDue(due(ws, "wakeup", mokaId, entry?.payload ?? null));
  expect(visible(dm.threadId).at(-1)).toBe(
    "C'est l'heure : bois un verre d'eau !",
  );
});
