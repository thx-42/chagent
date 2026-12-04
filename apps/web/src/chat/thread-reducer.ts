import type { Run, ThreadState, WorkspaceEvent } from "@chagent/shared";

export type ApplyEventResult = { state: ThreadState; stale: boolean };

function replaceRun(
  state: ThreadState,
  runId: string,
  update: (run: Run) => Run,
): ThreadState {
  return {
    ...state,
    runs: state.runs.map((run) => (run.id === runId ? update(run) : run)),
  };
}

function applyRunEvent(
  state: ThreadState,
  event: WorkspaceEvent,
): ApplyEventResult {
  switch (event.type) {
    case "run.started":
      return {
        state: {
          ...state,
          runs: [
            ...state.runs,
            {
              id: event.payload.runId,
              agentMemberId: event.payload.agentMemberId,
              status: "running",
              model: event.payload.model,
              error: null,
              usage: null,
              startedAt: "",
              text: "",
            },
          ],
        },
        stale: false,
      };
    case "run.text":
      return {
        state: replaceRun(state, event.payload.runId, (run) => ({
          ...run,
          text: run.text + event.payload.delta,
        })),
        stale: false,
      };
    case "run.finished":
      return {
        state: replaceRun(state, event.payload.runId, (run) => ({
          ...run,
          status: event.payload.status,
        })),
        stale: true,
      };
    case "run.failed":
      return {
        state: replaceRun(state, event.payload.runId, (run) => ({
          ...run,
          status: event.payload.status,
          error: event.payload.error,
        })),
        stale: true,
      };
    default:
      return { state, stale: false };
  }
}

/**
 * Folds one workspace event into the loaded thread state.
 * Events from other threads and events already covered by the cursor are ignored.
 * `stale` asks the caller to reload the authoritative state from the server.
 */
export function applyEvent(
  state: ThreadState,
  threadId: string,
  event: WorkspaceEvent,
): ApplyEventResult {
  if (event.payload.threadId !== threadId || event.seq <= state.cursor) {
    return { state, stale: false };
  }
  const next: ThreadState = { ...state, cursor: event.seq };
  if (event.type === "message.created") return { state: next, stale: true };
  if (event.type === "thread.created") return { state: next, stale: false };
  return applyRunEvent(next, event);
}
