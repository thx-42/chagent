import type { Project } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { dotClass } from "../project-card.tsx";

/** The 24 px bar under the IDE: machine, state, language and encoding of the open file. */
export function StatusBar({
  project,
  machine,
  language,
}: {
  project: Project;
  machine: string;
  language: string | null;
}) {
  const { t } = useTranslation("projects");
  return (
    <footer className="flex h-6 flex-none items-center gap-4 border-t border-line bg-panel px-3 text-xs text-ink-3">
      <span className="flex-1" />
      <span className="inline-flex items-center gap-1.5">
        <span className={cn("dot size-[7px]", dotClass[project.state])} />
        {machine} · {t(`state.${project.state}`)}
      </span>
      {language === null ? null : <span>UTF-8 · {language}</span>}
    </footer>
  );
}
