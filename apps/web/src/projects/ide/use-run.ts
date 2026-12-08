import type { RunControl } from "./project-bar.tsx";
import { useRunCommand } from "./run-queries.ts";
import { type Terminals, useTerminals } from "./use-terminals.ts";

/** « Lancer »: the terminals of the bottom panel and the command typed in « dev ». */
export function useRun(
  ids: { workspaceId: string; projectId: string },
  running: boolean,
  onMissing: () => void,
): { terminals: Terminals; control: RunControl } {
  const terminals = useTerminals(running);
  const command = useRunCommand(ids.workspaceId, ids.projectId, running);
  return {
    terminals,
    control: {
      command: command.isError ? null : command.data?.command,
      active: terminals.running,
      onRun: terminals.run,
      onStop: terminals.stop,
      onMissing,
    },
  };
}
