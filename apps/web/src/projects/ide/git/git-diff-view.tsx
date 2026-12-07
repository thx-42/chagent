import { DiffEditor } from "@monaco-editor/react";
import { useTranslation } from "react-i18next";
import { errorText } from "../../../settings/errors.ts";
import { languageOf } from "../language.ts";
import { setupMonaco } from "../monaco-setup.ts";
import { editorFont, themeName } from "../monaco-theme.ts";
import { useGitDiff } from "./git-queries.ts";

setupMonaco();

/** One file's change, side by side and read only: HEAD or index on the left. */
export function GitDiffView(props: {
  workspaceId: string;
  projectId: string;
  path: string;
  staged: boolean;
}) {
  const { t } = useTranslation("projects");
  const diff = useGitDiff(
    props.workspaceId,
    props.projectId,
    props.path,
    props.staged,
  );
  if (diff.isError) {
    return (
      <p role="alert" className="p-4 text-sm text-danger">
        {errorText(diff.error)}
      </p>
    );
  }
  if (diff.data === undefined) return null;
  const before = props.staged ? t("ide.git.head") : t("ide.git.index");
  const after = props.staged ? t("ide.git.index") : t("ide.git.worktree");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {diff.data.truncated ? (
        <div className="flex h-9 flex-none items-center px-4">
          <span className="chip text-warn">{t("ide.git.diffTruncated")}</span>
        </div>
      ) : null}
      <div className="t3 mono flex h-[26px] flex-none border-b border-line text-[11.5px]">
        <span className="flex flex-1 items-center border-r border-line px-3">
          {t("ide.git.before", { side: before })}
        </span>
        <span className="flex flex-1 items-center px-3">
          {t("ide.git.after", { side: after })}
        </span>
      </div>
      <div className="min-h-0 flex-1">
        <DiffEditor
          original={diff.data.original}
          modified={diff.data.modified}
          language={languageOf(props.path)}
          theme={themeName}
          options={{
            ...editorFont,
            automaticLayout: true,
            readOnly: true,
            originalEditable: false,
            renderSideBySide: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            padding: { top: 6 },
          }}
        />
      </div>
    </div>
  );
}
