import { afterAll, beforeAll, expect, test } from "vitest";
import { waitFor } from "../harness.ts";
import { ok, say, state } from "../journey-helpers.ts";
import {
  apiKey,
  ask,
  closeLive,
  createLive,
  filesHoldingTheKey,
  type Live,
  model,
  newThread,
  print,
  settled,
} from "./setup.ts";

/** A real model (CHAGENT_TEST_MODEL on OpenCode Go): spends real credits. */
let live: Live;

beforeAll(async () => {
  live = await createLive();
});
afterAll(() => closeLive(live));

test("the key is accepted and the models are listed", () => {
  expect(live.models).toContain(model);
});

test("l’agent se présente dans #général, avec les tokens comptés", async () => {
  const run = await settled(live, live.greetingThreadId);
  const { messages } = await state(live.browser, live.greetingThreadId);
  print(messages.at(-1)?.bodyMd ?? "");
  expect(messages.at(-1)?.bodyMd).toMatch(/minou/i);
  expect(run.usage?.outputTokens).toBeGreaterThan(0);
});

test("un fil garde son contexte, un autre ne le voit pas", async () => {
  const first = await newThread(live, "Mémoire");
  await ask(
    live,
    first,
    "Dans ce fil seulement, le mot du jour est ananas-42 : ne le mets pas en mémoire. Réponds juste OK.",
  );
  expect(await ask(live, first, "Quel est le mot du jour ?")).toContain(
    "ananas-42",
  );
  const second = await newThread(live, "Ailleurs");
  expect(await ask(live, second, "Quel est le mot du jour ?")).not.toContain(
    "ananas-42",
  );
});

test("the answer streams in chunks and stops on request", async () => {
  const thread = await newThread(live, "Long");
  await say(
    live.browser,
    thread,
    "Écris les nombres de 1 à 400 en toutes lettres, un par ligne.",
  );
  const running = await waitFor(
    async () => {
      const run = (await state(live.browser, thread)).runs.at(-1);
      if (run?.status !== "running" || run.text.length < 20) {
        throw new Error(`pas encore de texte partiel (${run?.status})`);
      }
      return run;
    },
    "un texte partiel pendant la réponse",
    60_000,
  );
  await ok(live.browser.post(`/api/runs/${running.id}/cancel`, {}), "arrêt");
  const after = await state(live.browser, thread);
  expect(after.runs.at(-1)?.status).toBe("cancelled");
  const kept = after.messages.at(-1)?.bodyMd ?? "";
  expect(kept.startsWith(running.text)).toBe(true);
  expect(kept).not.toContain("quatre cents");
});

test("editing the agent file changes the next answer", async () => {
  await ok(
    live.browser.get(`/api/agents/${live.agentId}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Minou",
        description: "Assistant",
        appearance: { hue: 24, pattern: "solid" },
        provider: "opencode-go",
        model,
        body: "Tu es Minou. Termine chaque réponse par le mot MIAOU.",
      }),
    }),
    "modification de l’agent",
  );
  const thread = await newThread(live, "Réglage");
  expect(await ask(live, thread, "Dis-moi bonjour.")).toContain("MIAOU");
});

test("the key is neither in the logs nor in clear on disk", async () => {
  expect(live.server.logs()).not.toContain(apiKey);
  expect(await filesHoldingTheKey(live.dataDir)).toEqual([]);
});
