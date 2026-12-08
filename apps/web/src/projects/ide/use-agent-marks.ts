import type { AgentEdit } from "@chagent/shared";
import { type editor, Range } from "monaco-editor";
import { useEffect, useRef } from "react";
import { agentClass, recentEdits } from "./agent-edits-model.ts";
import type { AgentActivity } from "./use-agent-activity.tsx";
import { useNow } from "./use-agent-activity.tsx";

/** The marks of the writes still recent: lines, margin, and each agent's name on its last line. */
function marksOf(
  model: editor.ITextModel,
  edits: AgentEdit[],
  nameOf: (agentMemberId: string) => string,
): editor.IModelDeltaDecoration[] {
  const lines = model.getLineCount();
  const clamp = (line: number) => Math.min(Math.max(line, 1), lines);
  const labelled = new Set<string>();
  return edits.flatMap((edit) => {
    const name = agentClass(edit.agentMemberId);
    const end = clamp(edit.endLine);
    const marks: editor.IModelDeltaDecoration[] = [
      {
        range: new Range(clamp(edit.startLine), 1, end, 1),
        options: {
          isWholeLine: true,
          className: `${name} agent-line`,
          linesDecorationsClassName: `${name} agent-gutter`,
        },
      },
    ];
    // Edits come newest first: the label goes where the agent wrote last.
    if (!labelled.has(edit.agentMemberId)) {
      labelled.add(edit.agentMemberId);
      const column = model.getLineMaxColumn(end);
      marks.push({
        range: new Range(end, column, end, column),
        options: {
          after: {
            content: nameOf(edit.agentMemberId),
            inlineClassName: `${name} agent-label`,
          },
        },
      });
    }
    return marks;
  });
}

/**
 * Marks in the editor the lines an agent wrote in the last two minutes.
 * `revision` changes when the file is read back, to place the marks again.
 */
export function useAgentMarks(
  instance: editor.IStandaloneCodeEditor | null,
  path: string,
  agents: AgentActivity,
  revision: number,
): void {
  const now = useNow(agents.busy);
  const collection = useRef<editor.IEditorDecorationsCollection | null>(null);
  const recent = recentEdits(agents.edits, path, now);
  const key = recent.map((edit) => `${edit.at}${edit.endLine}`).join();
  const { members } = agents;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for `recent`, rebuilt on every render.
  useEffect(() => {
    const model = instance?.getModel();
    if (instance === null || model === null || model === undefined) return;
    collection.current ??= instance.createDecorationsCollection();
    collection.current.set(
      marksOf(model, recent, (id) => members.get(id)?.displayName ?? ""),
    );
  }, [instance, key, members, revision]);
}
