import { editor, MarkerSeverity } from "monaco-editor";
import { useEffect } from "react";
import { useProjectProblems } from "./run-queries.ts";

const owner = "chagent-check";

/** Underlines in the open file the problems of the last check (D-140). */
export function useProblemMarkers(
  instance: editor.IStandaloneCodeEditor | null,
  ids: { workspaceId: string; projectId: string; path: string },
): void {
  const problems = useProjectProblems(ids.workspaceId, ids.projectId).data;
  const { path } = ids;
  useEffect(() => {
    const model = instance?.getModel();
    if (model === null || model === undefined) return;
    const here = (problems?.problems ?? []).filter((p) => p.path === path);
    editor.setModelMarkers(
      model,
      owner,
      here.map((problem) => ({
        severity:
          problem.severity === "error"
            ? MarkerSeverity.Error
            : MarkerSeverity.Warning,
        message: problem.message,
        source: problem.source,
        startLineNumber: problem.line,
        startColumn: problem.column,
        endLineNumber: problem.line,
        // To the end of the word: Monaco widens an empty range to it.
        endColumn: problem.column,
      })),
    );
  }, [instance, problems, path]);
}
