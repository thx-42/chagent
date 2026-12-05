// A restart during a delegation (T13, tranche 8).
import { and, eq } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";
import { run, toolCall } from "../db/schema.ts";
import { createRunService } from "../runs/service.ts";
import { sequenceModel } from "../runs/testing.ts";
import { createSecretRegistry } from "../secret-registry.ts";
import {
  bash,
  cleanUp,
  delegate,
  onItsKey,
  post,
  server,
  setUp,
  state,
  until,
} from "./testing-delegation.ts";

afterEach(cleanUp);

test("a restart drops what the lost sub-agent asked for", async () => {
  const { threadId, computers, allow } = await setUp(
    [delegate("deepseek"), bash("touch jamais.txt")],
    "ask",
  );
  await allow(onItsKey);
  await post(threadId, "Délègue.");
  const waiting = await until(
    () => state(threadId),
    (s) => s.runs.at(-1)?.status === "waiting",
  );
  const next = sequenceModel([{ text: "La délégation a été coupée." }]);
  const restarted = createRunService({
    db: server.db,
    vault: server.vault,
    registry: createSecretRegistry(),
    modelFactory: () => next.model,
    computers,
  });
  restarted.recover();
  await restarted.idle();
  const after = await state(threadId);
  expect(after.toolCalls.map((call) => call.status)).toEqual([
    "error",
    "denied",
  ]);
  expect(after.runs.at(-1)?.status).toBe("done");
  expect(next.prompts[0]).toContain("redémarrage");
  expect(computers.calls).toEqual([]);
  // The first service still holds the lost turn: a real restart killed it.
  await server.runs.cancel(waiting.runs.at(-1)?.id ?? "");
});

test("a run cut while it delegated goes on after a restart", async () => {
  const { threadId, computers, allow } = await setUp(
    [delegate("deepseek"), bash("touch jamais.txt")],
    "ask",
  );
  await allow(onItsKey);
  await post(threadId, "Délègue.");
  const waiting = await until(
    () => state(threadId),
    (s) => s.runs.at(-1)?.status === "waiting",
  );
  const runId = waiting.runs.at(-1)?.id ?? "";
  // What a server stopped mid-delegation leaves: the run and its call running.
  await server.runs.cancel(runId);
  server.db
    .update(run)
    .set({ status: "running", endedAt: null })
    .where(eq(run.id, runId))
    .run();
  server.db
    .update(toolCall)
    .set({ status: "running", resultText: null })
    .where(
      and(eq(toolCall.runId, runId), eq(toolCall.toolName, "delegate_task")),
    )
    .run();
  const next = sequenceModel([{ text: "Je reprends la délégation." }]);
  const restarted = createRunService({
    db: server.db,
    vault: server.vault,
    registry: createSecretRegistry(),
    modelFactory: () => next.model,
    computers,
  });
  restarted.recover();
  await restarted.idle();
  const after = await state(threadId);
  expect(after.runs.at(-1)?.status).toBe("done");
  expect(after.messages.at(-1)?.bodyMd).toBe("Je reprends la délégation.");
  expect(next.prompts[0]).toContain("redémarrage");
});
