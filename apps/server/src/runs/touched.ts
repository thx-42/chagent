import type { ExecuteDeps, Job } from "./execute.ts";
import { appendEvent } from "./journal.ts";

/** Tells the browsers a tool line changed. */
export function toolTouched(deps: ExecuteDeps, job: Job, toolCallId: string) {
  appendEvent(deps.db, job.workspaceId, "tool.updated", {
    runId: job.runId,
    threadId: job.threadId,
    toolCallId,
  });
  deps.notify(job.workspaceId);
}
