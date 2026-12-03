import type { RunUsage } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { postMessage } from "../chat/post-message.ts";
import type { Database } from "../db/database.ts";
import { run } from "../db/schema.ts";
import type { Job } from "./execute.ts";
import { appendEvent, runText } from "./journal.ts";

export type Outcome =
  | { status: "done"; usage: RunUsage | undefined }
  | { status: "cancelled" }
  | { status: "error" | "interrupted"; error: string };

const emptyAnswer =
  "Le modèle a rendu une réponse vide. Relancez un tour ou changez de modèle.";

/**
 * Ends a run: whatever text arrived becomes the agent's message, then the run
 * and its closing event are recorded, all at once.
 */
export function finishRun(db: Database, job: Job, requested: Outcome): void {
  const { runId, threadId, workspaceId } = job;
  const text = runText(db, runId);
  const outcome: Outcome =
    requested.status === "done" && !text.trim()
      ? { status: "error", error: emptyAnswer }
      : requested;
  db.transaction(() => {
    const messageId = text.trim()
      ? postMessage(db, {
          threadId,
          authorMemberId: job.agentMemberId,
          bodyMd: text,
          runId,
        }).id
      : null;
    db.update(run)
      .set({
        status: outcome.status,
        endedAt: new Date(),
        ...("error" in outcome && { error: outcome.error }),
        ...("usage" in outcome &&
          outcome.usage && { usageJson: outcome.usage }),
      })
      .where(eq(run.id, runId))
      .run();
    const ref = { runId, threadId, messageId };
    if (outcome.status === "done" || outcome.status === "cancelled") {
      appendEvent(db, workspaceId, "run.finished", {
        ...ref,
        status: outcome.status,
      });
    } else {
      appendEvent(db, workspaceId, "run.failed", {
        ...ref,
        status: outcome.status,
        error: outcome.error,
      });
    }
  });
}
