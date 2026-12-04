import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runStartedSchema } from "@chagent/shared";
import { expect, test } from "vitest";
import { type RunningServer, startServer } from "./harness.ts";
import {
  dmJourney,
  install,
  ok,
  recoverPasskey,
  say,
  setUpWorkspace,
  state,
  waitForAnswer,
  waitPartial,
} from "./journey-helpers.ts";
import { createFakeProvider } from "./provider.ts";

test("parcours complet sur un vrai serveur, redémarrage compris", {
  timeout: 30_000,
}, async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "chagent-e2e-"));
  const fake = await createFakeProvider();
  const apiKey = "sk-e2e-never-logged";
  let server: RunningServer | undefined;
  try {
    fake.queue(
      { chunks: ["Bonjour, ", "je suis Minou."] },
      { chunks: ["Il fait ", "beau."] },
      { chunks: ["Ici, ", "en privé."] },
      { chunks: ["Je réfléchis ", "encore."], blockAfter: 1 },
      { chunks: ["C’est ", "fini."] },
    );
    server = await startServer({ dataDir, expectLink: true });
    const browser = await install(server);
    const { agentId, threadId } = await setUpWorkspace(browser, fake, apiKey);
    await dmJourney(browser, agentId);

    await say(browser, threadId, "Raconte-moi quelque chose.");
    const partial = await waitPartial(browser, threadId);
    await fake.waitBlocked();
    const logsBeforeRestart = server.logs();
    const port = server.port;
    await server.stop();
    fake.release();

    server = await startServer({ dataDir, port, expectLink: false });
    const restarted = await state(browser, threadId);
    expect(restarted.messages.at(-1)?.bodyMd).toBe("Je réfléchis ");
    expect(
      restarted.runs.find((entry) => entry.id === partial.id)?.status,
    ).toBe("interrupted");

    const retried = runStartedSchema.parse(
      await (
        await ok(browser.post(`/api/runs/${partial.id}/retry`, {}), "relance")
      ).json(),
    );
    await waitForAnswer(browser, threadId, "C’est fini.");
    expect(
      (await state(browser, threadId)).runs.find(
        (entry) => entry.id === retried.runId,
      )?.status,
    ).toBe("done");

    await recoverPasskey(server, dataDir);
    expect(logsBeforeRestart).not.toContain(apiKey);
    expect(server.logs()).not.toContain(apiKey);
    expect(fake.calls.length).toBeGreaterThan(0);
    for (const call of fake.calls) {
      expect(call.authorization).toBe(`Bearer ${apiKey}`);
      expect(call.userAgent?.startsWith("chagent")).toBe(true);
    }
  } finally {
    await fake.close().catch(() => undefined);
    await server?.stop();
    await rm(dataDir, { recursive: true, force: true });
  }
});
