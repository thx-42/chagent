import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useProjectEditor } from "../projects/ide/preview-queries.ts";
import { errorText } from "../settings/errors.ts";

/**
 * Where VS Code opens: the folder the session works in, so its files and
 * terminal are the session's own, not the repository's (D-171, D-172).
 */
export function editorAddress(entry: string, folder: string): string {
  const url = new URL(entry);
  url.searchParams.set("to", `/?folder=${encodeURIComponent(folder)}`);
  return url.toString();
}

/** The real VS Code, in a frame: started once the panel is first shown. */
export function SessionEditor({
  workspaceId,
  projectId,
  folder,
}: {
  workspaceId: string;
  projectId: string;
  /** The session's folder, or `/workspace` for the project itself. */
  folder: string;
}) {
  const { t } = useTranslation("projects");
  const editor = useProjectEditor(workspaceId, projectId);
  const [src, setSrc] = useState<string | undefined>(undefined);
  const { mutate } = editor;
  // One entry address per session and folder: it lives a minute and works
  // once, so a refresh of the session's data must not ask for another.
  useEffect(() => {
    mutate(undefined, {
      onSuccess: (opened) => setSrc(editorAddress(opened.url, folder)),
    });
  }, [mutate, folder]);
  if (editor.isError) {
    return (
      <p role="alert" className="p-4 text-sm text-danger">
        {errorText(editor.error)}
      </p>
    );
  }
  if (src === undefined)
    return <p className="t3 p-4 text-sm">{t("code.editor.starting")}</p>;
  return (
    <iframe
      src={src}
      title={t("code.editor.frameTitle")}
      allow="clipboard-read; clipboard-write"
      className="h-full w-full border-0"
    />
  );
}
