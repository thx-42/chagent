// A chief creates, changes and retires its reports; a human decides and undoes (D-085).
import { agentChangesSchema, dmResponseSchema } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { createSignedInApp } from "../api/testing.ts";
import { agent, member } from "../db/schema.ts";
import { bossOf } from "../org/org-store.ts";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { type ScriptedStep, sequenceModel } from "../runs/testing.ts";
import { readAgentFile, writeAgentFile } from "./agent-store.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

const asks = (name: string, input: unknown): ScriptedStep[] => [
  { tool: { name, input } },
  { text: "Fait." },
];

async function chiefMoka(steps: ScriptedStep[]) {
  let script = sequenceModel([{ text: "Salut." }]);
  server = await createSignedInApp({ modelFactory: () => script.model });
  const { ws, agentId } = await workspaceWithMoka(server);
  const row = server.db.select().from(agent).where(eq(agent.id, agentId)).get();
  const file = await readAgentFile(row?.filePath ?? "");
  // A human gave Moka its reports: creating asks first, changing does not.
  file.header.manageReports = {
    approve: { create: true, update: false, delete: true },
  };
  await writeAgentFile(row?.filePath ?? "", file);
  script = sequenceModel(steps);
  const dm = dmResponseSchema.parse(
    await (await server.browser.post(`/api/agents/${agentId}/dm`, {})).json(),
  );
  const say = async (bodyMd: string) => {
    await server.browser.post(`/api/threads/${dm.threadId}/messages`, {
      bodyMd,
    });
    await server.runs.idle();
  };
  const changes = async () =>
    agentChangesSchema.parse(
      await (
        await server.browser.get(`/api/workspaces/${ws}/agent-changes`)
      ).json(),
    ).changes;
  const answer = (id: string, what: string) =>
    server.browser.post(
      `/api/workspaces/${ws}/agent-changes/${id}/${what}`,
      {},
    );
  return { ws, script, say, changes, answer };
}

const seatOf = (handle: string) =>
  server.db
    .select({ id: member.id })
    .from(member)
    .innerJoin(agent, eq(agent.id, member.agentId))
    .where(eq(agent.handle, handle))
    .get()?.id ?? "";

const fileOf = async (handle: string) => {
  const row = server.db
    .select()
    .from(agent)
    .where(eq(agent.handle, handle))
    .get();
  return { row, file: row ? await readAgentFile(row.filePath) : undefined };
};

test("a report created by its chief waits for a human, then can be changed and undone", async () => {
  const { script, say, changes, answer } = await chiefMoka([
    ...asks("create_agent", {
      handle: "trad",
      name: "Traducteur",
      description: "Traduit.",
      body: "Tu traduis.",
    }),
    ...asks("update_agent", { handle: "trad", body: "Tu traduis en anglais." }),
    ...asks("update_agent", { handle: "moka", name: "Chef suprême" }),
  ]);
  await say("Crée un traducteur sous toi.");
  const [pending] = await changes();
  expect(pending).toMatchObject({
    kind: "create",
    status: "pending",
    handle: "trad",
  });
  expect((await fileOf("trad")).row).toBeUndefined();
  expect((await answer(pending?.id ?? "", "accept")).status).toBe(204);
  const created = await fileOf("trad");
  expect(created.file?.header).toMatchObject({ name: "Traducteur" });
  // It answers to its chief in the org chart, not in its file (D-129).
  expect(created.file?.header.reportsTo).toBeUndefined();
  expect(bossOf(server.db, seatOf("trad"))).toBe(seatOf("moka"));
  expect(created.file?.header.computer).toBeUndefined();

  await say("Qu'il traduise en anglais.");
  expect((await fileOf("trad")).file?.body.trim()).toBe(
    "Tu traduis en anglais.",
  );
  const [update] = await changes();
  expect(update).toMatchObject({ kind: "update", status: "applied" });
  await answer(update?.id ?? "", "undo");
  expect((await fileOf("trad")).file?.body.trim()).toBe("Tu traduis.");

  await say("Renomme-toi.");
  expect(script.prompts.at(-1)).toContain("jamais toi");
  expect((await fileOf("moka")).file?.header.name).toBe("Moka");

  // Undoing the creation retires the report: it answers no more.
  await answer(pending?.id ?? "", "undo");
  expect((await fileOf("trad")).row?.retiredAt).toBeInstanceOf(Date);
});
