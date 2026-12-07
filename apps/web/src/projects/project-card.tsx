import type { Project } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { sizeFigures } from "./project-form.ts";

const dotClass: Record<Project["state"], string> = {
  running: "",
  starting: "busy",
  stopping: "busy",
  stopped: "off",
  archived: "off",
  error: "err",
};

/** « 2 CPU · 4 Go · 10 Go » of a project's size. */
export function SizeLine({ project }: { project: Project }) {
  const { t } = useTranslation("projects");
  const figures =
    project.size === "custom"
      ? {
          cpus: project.cpus,
          memory: project.memoryBytes / 1024 ** 3,
          disk: project.diskBytes / 1024 ** 3,
        }
      : sizeFigures(project.size);
  return <span className="mono t3 text-xs">{t("sizeLine", figures)}</span>;
}

export function ProjectCard({
  project,
  machineName,
}: {
  project: Project;
  machineName: string;
}) {
  const { t } = useTranslation("projects");
  return (
    <article className="card flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 truncate text-[15px] font-semibold">
          {project.name}
        </h2>
        <span className={cn("dot", dotClass[project.state])} />
        <span className="t2 text-xs">{t(`state.${project.state}`)}</span>
      </div>
      <div className="flex items-center gap-3.5 text-[13px]">
        <span className="text-ink-2">{machineName}</span>
        <span className="chip">{t(`source.${project.source.kind}`)}</span>
      </div>
      <SizeLine project={project} />
    </article>
  );
}
