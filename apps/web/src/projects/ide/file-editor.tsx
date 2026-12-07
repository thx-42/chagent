import { Editor } from "@monaco-editor/react";
import type { editor } from "monaco-editor";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../../settings/errors.ts";
import { useProjectFile } from "../ide-queries.ts";
import type { Reveal } from "./ide-page.tsx";
import { languageOf } from "./language.ts";
import { setupMonaco } from "./monaco-setup.ts";
import { editorFont, themeName } from "./monaco-theme.ts";
import { useAutosave } from "./use-autosave.ts";

setupMonaco();

function Loaded(props: {
  workspaceId: string;
  projectId: string;
  path: string;
  content: string;
  version: string;
  truncated: boolean;
  reveal: Reveal | null;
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
  const { editorRef, state, onChange } = useAutosave({
    workspaceId: props.workspaceId,
    projectId: props.projectId,
    path: props.path,
    initialVersion: props.version,
    onDirty: props.onDirty,
  });
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {state.conflict ? (
        <div className="flex h-9 flex-none items-center px-4">
          <span className="chip text-warn">{t("ide.conflict")}</span>
        </div>
      ) : null}
      {state.error === null ? null : (
        <p role="alert" className="px-4 py-2 text-xs text-danger">
          {t("ide.saveFailed", { reason: errorText(state.error) })}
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
