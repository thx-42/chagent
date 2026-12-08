import type { ProjectFile } from "@chagent/shared";
import type { editor } from "monaco-editor";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveProjectFile } from "../ide-queries.ts";

const delayMs = 300;

export type SaveState = {
  conflict: boolean;
  error: Error | null;
};

/** Puts the file's text in the editor, keeping the cursor, without counting it as typing. */
function replaceBuffer(
  target: editor.IStandaloneCodeEditor,
  content: string,
  applying: { current: boolean },
): void {
  if (content === target.getValue()) return;
  const position = target.getPosition();
  applying.current = true;
  target.setValue(content);
  applying.current = false;
  if (position !== null) target.setPosition(position);
}

/**
 * Saves the buffer 300 ms after the last keystroke (D-140). The server answers with the
 * file as it is now: merged with another writer's changes, or holding conflict markers.
 */
export function useAutosave(args: {
  workspaceId: string;
  projectId: string;
  path: string;
  initialVersion: string;
  onDirty: (dirty: boolean) => void;
}) {
  const { workspaceId, projectId, path, onDirty } = args;
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const version = useRef(args.initialVersion);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saving = useRef(false);
  const again = useRef(false);
  const applying = useRef(false);
  /** Keystrokes not yet sent: the next save merges them with any other writer. */
  const scheduled = useRef(false);
  const [state, setState] = useState<SaveState>({
    conflict: false,
    error: null,
  });

  const save = useCallback(async () => {
    const target = editorRef.current;
    if (target === null) return;
    if (saving.current) {
      again.current = true;
      return;
    }
    saving.current = true;
    scheduled.current = false;
    const content = target.getValue();
    try {
      const { file, outcome } = await saveProjectFile(
        workspaceId,
        projectId,
        path,
        { content, baseVersion: version.current },
      );
      version.current = file.version;
      if (outcome !== "saved") replaceBuffer(target, file.content, applying);
      setState({ conflict: outcome === "conflict", error: null });
      onDirty(outcome === "saved" && target.getValue() !== content);
    } catch (error) {
      setState((old) => ({
        ...old,
        error: error instanceof Error ? error : new Error(String(error)),
      }));
    } finally {
      saving.current = false;
      if (again.current) {
        again.current = false;
        void save();
      }
    }
  }, [workspaceId, projectId, path, onDirty]);

  const onChange = useCallback(() => {
    if (applying.current) return;
    onDirty(true);
    scheduled.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), delayMs);
  }, [onDirty, save]);

  /**
   * Shows the file as another writer (an agent) left it on disk. With edits of
   * our own in flight, nothing is replaced: their save merges both.
   */
  const applyRemote = useCallback((file: ProjectFile) => {
    const target = editorRef.current;
    if (target === null || saving.current || scheduled.current) return;
    version.current = file.version;
    replaceBuffer(target, file.content, applying);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);
  return { editorRef, state, onChange, applyRemote };
}
