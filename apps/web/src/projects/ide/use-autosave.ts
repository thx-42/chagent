import type { editor } from "monaco-editor";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveProjectFile } from "../ide-queries.ts";

const delayMs = 300;

export type SaveState = {
  conflict: boolean;
  error: Error | null;
};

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
    const content = target.getValue();
    try {
      const { file, outcome } = await saveProjectFile(
        workspaceId,
        projectId,
        path,
        { content, baseVersion: version.current },
      );
      version.current = file.version;
      if (outcome !== "saved" && file.content !== target.getValue()) {
        const position = target.getPosition();
        applying.current = true;
        target.setValue(file.content);
        applying.current = false;
        if (position !== null) target.setPosition(position);
      }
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
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), delayMs);
  }, [onDirty, save]);

  useEffect(() => () => clearTimeout(timer.current), []);
  return { editorRef, state, onChange };
}
