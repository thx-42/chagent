import type { SkillFile } from "@chagent/shared";
import { useTranslation } from "react-i18next";

/** The files beside SKILL.md, each unfolding on its content. */
export function SkillFiles({ files }: { files: SkillFile[] }) {
  const { t } = useTranslation("settings");
  if (files.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold">{t("skillEditor.files")}</h4>
      <p className="text-xs text-muted">{t("skillEditor.filesHint")}</p>
      {files.map((file) => (
        <details key={file.path} className="rounded-sm border border-line">
          <summary className="min-h-[var(--touch)] cursor-pointer px-3 py-2 font-mono text-sm">
            {file.path}
          </summary>
          <pre className="max-h-96 overflow-auto border-t border-line bg-sunken p-3 font-mono text-xs">
            {file.content}
          </pre>
        </details>
      ))}
    </section>
  );
}
