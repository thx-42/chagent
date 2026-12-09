// Agents know each other and talk through message_agent (D-082).
import {
  agentTalksSchema,
  createAgentResponseSchema,
  dmResponseSchema,
} from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { createSignedInApp } from "../api/testing.ts";
import { channel, message, thread } from "../db/schema.ts";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { type ScriptedStep, sequenceModel } from "../runs/testing.ts";
import { exchangesInRow, maxExchanges } from "./message-agent.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

async function withArchi(steps: ScriptedStep[]) {
  let script = sequenceModel([{ text: "Salut." }]);
  server = await createSignedInApp({ modelFactory: () => script.model });
  const { ws, agentId } = await workspaceWithMoka(server);
  createAgentResponseSchema.parse(
    await (
      await server.browser.post(`/api/workspaces/${ws}/agents`, {
        handle: "archi",
        name: "Archiviste",
        description: "Range les papiers.",
        appearance: { hue: 30, pattern: "solid" },
        provider: "deepseek",
        model: "deepseek-chat",
        body: "Tu es Archiviste.",
      })
    ).json(),
  );
  await server.runs.idle();
  script = sequenceModel(steps);
  const dm = dmResponseSchema.parse(
    await (await server.browser.post(`/api/agents/${agentId}/dm`, {})).json(),
  );
  await server.browser.post(`/api/threads/${dm.threadId}/messages`, {
    bodyMd: "Demande à Archi où en est le disque.",
  });
  await server.runs.idle();
  return { ws, script, dm };
}

function bodies(threadId: string) {
  return server.db
    .select({ body: message.bodyMd })
    .from(message)
    .where(and(eq(message.threadId, threadId), eq(message.hidden, false)))
    .all()
    .map((row) => row.body);
}

test("Moka asks Archi, who knows its place, and gets the answer", async () => {
  const { script, dm } = await withArchi([
    {
      tool: { name: "message_agent", input: { to: "archi", text: "Disque ?" } },
    },
    { text: "Le disque est à 91 %." },
    { text: "Archi dit 91 %." },
  ]);
  expect(bodies(dm.threadId)).toContain("Archi dit 91 %.");
  const pair = server.db
    .select({ id: thread.id })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .where(eq(channel.kind, "dm"))
    .all()
    .map((row) => row.id)
    .find((id) => id !== dm.threadId);
  expect(bodies(pair ?? "")).toEqual(["Disque ?", "Le disque est à 91 %."]);
  // Archi was told who the others are; Moka got Archi's words back.
  expect(script.prompts[1]).toContain("@moka");
  expect(script.prompts[2]).toContain("Le disque est à 91 %.");
  expect(exchangesInRow(server.db, pair ?? "")).toBe(2);
});

test("an agent cannot write to itself", async () => {
  const { script } = await withArchi([
    { tool: { name: "message_agent", input: { to: "moka", text: "Moi ?" } } },
    { text: "D'accord." },
  ]);
  expect(script.prompts[1]).toContain("toi-même");
  expect(maxExchanges).toBe(10);
});

test("a human reads the agents' exchange and steps in", async () => {
  const { ws } = await withArchi([
    {
      tool: { name: "message_agent", input: { to: "archi", text: "Disque ?" } },
    },
    { text: "91 %." },
    { text: "Archi dit 91 %." },
    { text: "Bien reçu, Teo." },
  ]);
  const { talks } = agentTalksSchema.parse(
    await (
      await server.browser.get(`/api/workspaces/${ws}/agent-talks`)
    ).json(),
  );
  expect(talks).toHaveLength(1);
  const [talk] = talks;
  expect(talk?.agents.map((entry) => entry.handle).sort()).toEqual([
    "archi",
    "moka",
  ]);
  expect(talk?.exchanges).toBe(2);
  const path = `/api/threads/${talk?.threadId}/messages`;
  expect((await server.browser.get(path)).status).toBe(200);
  await server.browser.post(path, { bodyMd: "Archi, garde un œil dessus." });
  await server.runs.idle();
  // Archi answered the human; the count starts again after them.
  expect(bodies(talk?.threadId ?? "").at(-1)).toBe("Bien reçu, Teo.");
  expect(exchangesInRow(server.db, talk?.threadId ?? "")).toBe(1);
});
