import type { ProjectFile } from "@chagent/shared";
import { Editor } from "@monaco-editor/react";
import type { editor } from "monaco-editor";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../../settings/errors.ts";
import { readProjectFile, useProjectFile } from "../ide-queries.ts";
import { lastWriteAt } from "./agent-edits-model.ts";
import type { Reveal } from "./ide-page.tsx";
import { languageOf } from "./language.ts";
import { setupMonaco } from "./monaco-setup.ts";
import { editorFont, themeName } from "./monaco-theme.ts";
import type { AgentActivity } from "./use-agent-activity.tsx";
import { useAgentMarks } from "./use-agent-marks.ts";
import { useAutosave } from "./use-autosave.ts";
import { useProblemMarkers } from "./use-problem-markers.ts";

setupMonaco();

type Ids = { workspaceId: string; projectId: string; path: string };

/**
 * Reads the file back when an agent writes in it: the editor owns its buffer,
 * so a change on disk shows only this way. `revision` counts the reads.
 */
function useReadBack(
  ids: Ids,
  agents: AgentActivity,
  apply: (file: ProjectFile) => void,
): { revision: number; error: Error | null } {
  const last = lastWriteAt(agents.edits, ids.path);
  const seen = useRef(last);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState<Error | null>(null);
  const { workspaceId, projectId, path } = ids;
  useEffect(() => {
    if (last === null || last === seen.current) return;
    seen.current = last;
    let live = true;
    readProjectFile(workspaceId, projectId, path).then(
      (file) => {
        if (!live) return;
        apply(file);
        setError(null);
        setRevision((old) => old + 1);
      },
      // The next write tries again; meanwhile the editor keeps what it has.
      (failure: unknown) => {
        if (live)
          setError(
            failure instanceof Error ? failure : new Error(String(failure)),
          );
      },
    );
    return () => {
      live = false;
    };
  }, [last, workspaceId, projectId, path, apply]);
  return { revision, error };
}

function Loaded(props: {
  workspaceId: string;
  projectId: string;
  path: string;
  content: string;
  version: string;
  truncated: boolean;
  reveal: Reveal | null;
  agents: AgentActivity;
  onDirty: (dirty: boolean) => void;
}) {
  const [instance, setInstance] = useState<editor.IStandaloneCodeEditor | null>(
    null,
  );
  const { reveal } = props;
  useEffect(() => {
    if (instance === null || reveal === null) return;
    instance.revealLineInCenter(reveal.line);
    instance.setPosition({ lineNumber: reveal.line, column: reveal.column });
    instance.focus();
  }, [instance, reveal]);
  const { t } = useTranslation("projects");
  const { editorRef, state, onChange, applyRemote } = useAutosave({
    workspaceId: props.workspaceId,
    projectId: props.projectId,
    path: props.path,
    initialVersion: props.version,
    onDirty: props.onDirty,
  });
  const readBack = useReadBack(props, props.agents, applyRemote);
  useAgentMarks(instance, props.path, props.agents, readBack.revision);
  useProblemMarkers(instance, props);
  const failure = state.error ?? readBack.error;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {state.conflict ? (
        <div className="flex h-9 flex-none items-center px-4">
          <span className="chip text-warn">{t("ide.conflict")}</span>
        </div>
      ) : null}
      {failure === null ? null : (
        <p role="alert" className="px-4 py-2 text-xs text-danger">
          {t(state.error === null ? "ide.readBackFailed" : "ide.saveFailed", {
            reason: errorText(failure),
          })}
        </p>
      )}
      <div className="min-h-0 flex-1">
        <Editor
          path={props.path}
          language={languageOf(props.path)}
          defaultValue={props.content}
          theme={themeName}
          onChange={onChange}
          onMount={(instance) => {
            editorRef.current = instance;
            setInstance(instance);
          }}
          options={{
            ...editorFont,
            automaticLayout: true,
            // A cut file saved back would lose its end.
            readOnly: props.truncated,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            renderLineHighlight: "line",
            padding: { top: 8 },
          }}
        />
      </div>
    </div>
  );
}

/** One open file: read once, then owned by the editor, which saves it by itself. */
export function FileEditor(props: {
  workspaceId: string;
  projectId: string;
  path: string;
  reveal: Reveal | null;
  agents: AgentActivity;
  onDirty: (dirty: boolean) => void;
}) {
  const file = useProjectFile(props.workspaceId, props.projectId, props.path);
  if (file.isError) {
    return (
      <p role="alert" className="p-4 text-sm text-danger">
        {errorText(file.error)}
      </p>
    );
  }
  if (file.data === undefined) return null;
  return (
    <Loaded
      {...props}
      content={file.data.content}
      version={file.data.version}
      truncated={file.data.truncated}
    />
  );
}
