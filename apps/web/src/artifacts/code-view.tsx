import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { useArtifactFiles } from "./queries.ts";

/** A version's files, one at a time, as text. */
export function CodeView({ id, version }: { id: string; version: number }) {
  const { t } = useTranslation("artifacts");
  const files = useArtifactFiles(id, version);
  const [chosen, setChosen] = useState("index.html");
  const list = files.data?.files ?? [];
  const shown = list.find((file) => file.path === chosen) ?? list[0];
  if (!files.data) {
    return <p className="t3 p-4 text-sm">{t("panel.loading")}</p>;
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      <div className="flex flex-wrap gap-1" role="tablist">
        {list.map((file) => (
          <button
            key={file.path}
            type="button"
            role="tab"
            aria-selected={file.path === shown?.path}
            onClick={() => setChosen(file.path)}
            className={cn(
              "mono rounded-xs px-2 py-1 text-xs",
              file.path === shown?.path ? "bg-hover text-ink" : "t3",
            )}
          >
            {file.path}
          </button>
        ))}
      </div>
      <pre className="min-h-0 flex-1 overflow-auto rounded-sm bg-bg p-3 font-mono text-xs leading-relaxed">
        {shown?.content}
      </pre>
    </div>
  );
}
