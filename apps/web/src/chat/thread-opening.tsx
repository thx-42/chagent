import {
  newThread,
  temporaryThread,
  useEnterThread,
} from "../app-views/branch-api.ts";

export function TemporaryNote() {
  return (
    <p
      role="note"
      className="flex-none border-b border-dashed border-line bg-sunken px-4 py-2 text-sm text-muted"
    >
      Fil temporaire : effacé dès que tu le quittes. Ce que l’agent fait sur son
      ordinateur reste.
    </p>
  );
}

export const noOpening = { onNewThread: undefined, onTemporary: undefined };

/** What `/new` and `/temp` do from this conversation. */
export function useOpening(workspaceId: string, threadId: string) {
  const enter = useEnterThread(workspaceId);
  return {
    onNewThread: async (name: string | undefined) =>
      enter((await newThread(threadId, name)).id),
    onTemporary: async () => enter((await temporaryThread(threadId)).id),
  };
}
