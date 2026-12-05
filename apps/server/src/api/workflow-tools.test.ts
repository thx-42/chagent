// An agent drafts a workflow, is told what to fix, then proposes it (D-081).
import { createAgentResponseSchema, workspaceSchema } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { newId } from "../db/id.ts";
import { message, provider, workflowProposal } from "../db/schema.ts";
import { sequenceModel } from "../runs/testing.ts";
import { createSignedInApp } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

const node = (id: string, type: string, config: object) => ({
  id,
  type,
  config,
});

/** Disk check: a script collects, Moka judges, and writes to Teo only if needed. */
const diskWatch = (to: string) => ({
  name: "Surveillance du disque",
  description: "Chaque heure, df -h ; Moka n'écrit que si un disque déborde.",
  graph: {
    nodes: [
      node("hourly", "schedule", { cron: "0 * * * *" }),
      node("stats", "bash", { computer: "moka", script: "df -h" }),
      node("review", "agent", {
        agent: "moka",
        input: "{{ stats.output }}",
        instructions: "Préviens seulement au-delà de 85 %.",
      }),
      node("tell", "message", {
        agent: "moka",
        destination: { kind: "dm", human: to },
        text: "{{ review.reply }}",
      }),
    ],
    edges: [
      { from: "hourly", to: "stats" },
      { from: "stats", to: "review" },
      { from: "review", to: "tell" },
    ],
    comments: [{ id: "seuil", text: "Seuil choisi avec Teo : 85 %." }],
    groups: [{ id: "collecte", label: "Collecte", nodes: ["hourly", "stats"] }],
  },
});

async function agentThread() {
  const ws = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  ).id;
  server.db
    .insert(provider)
    .values({
      id: newId(),
      workspaceId: ws,
      preset: "deepseek",
      name: "deepseek",
      baseUrl: "https://example.test/v1",
      apiKeyRef: server.vault.set(ws, "key", "sk-secret"),
    })
    .run();
  const created = createAgentResponseSchema.parse(
    await (
      await server.browser.post(`/api/workspaces/${ws}/agents`, {
        handle: "moka",
        name: "Moka",
        description: "",
        appearance: { hue: 240, pattern: "solid" },
        provider: "deepseek",
        model: "deepseek-chat",
        body: "Tu es Moka.",
      })
    ).json(),
  );
  await server.runs.idle();
  if (created.threadId === undefined) throw new Error("no thread");
  return created.threadId;
}

test("the agent fixes its draft, then proposes it as a card", async () => {
  let script = sequenceModel([{ text: "Salut." }]);
  server = await createSignedInApp({ modelFactory: () => script.model });
  const threadId = await agentThread();
  script = sequenceModel([
    { tool: { name: "draft_workflow", input: diskWatch("personne") } },
    { tool: { name: "draft_workflow", input: diskWatch("teo") } },
    // A scripted model cannot know the id: the card only points to it.
    { tool: { name: "propose_workflow", input: { proposalId: "d1" } } },
    { text: "Voici le workflow." },
  ]);
  await server.browser.post(`/api/threads/${threadId}/messages`, {
    bodyMd: "Surveille le disque du serveur chaque heure.",
  });
  await server.runs.idle();
  expect(script.prompts[0]).toContain("bash.output/exit_code");
  expect(script.prompts[1]).toContain("tell : aucun humain @personne");
  const [draft] = server.db.select().from(workflowProposal).all();
  expect(draft).toMatchObject({
    name: "Surveillance du disque",
    status: "pending",
  });
  // Placed left to right along the links, with the comment under the nodes.
  const x = (id: string) =>
    draft?.graph.nodes.find((n) => n.id === id)?.position?.x ?? -1;
  expect(x("hourly")).toBeLessThan(x("stats"));
  expect(x("stats")).toBeLessThan(x("review"));
  expect(draft?.graph.comments[0]?.position).toBeDefined();
  expect(script.prompts[2]).toContain(`Brouillon ${draft?.id} enregistré`);
  const cards = server.db
    .select({ card: message.card })
    .from(message)
    .where(eq(message.threadId, threadId))
    .all()
    .flatMap((row) => (row.card ? [row.card] : []));
  expect(cards).toContainEqual({ kind: "workflow", proposalId: "d1" });
});
