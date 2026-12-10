import type { Project, ProjectSession } from "@felis/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { NewProjectCard } from "../projects/new-project-card.tsx";
import { useProjects } from "../projects/queries.ts";
import { useProjectSessions } from "./sessions-queries.ts";

/** Merged and closed say so by their colour; an open one by what its agent does. */
function dotOf(session: ProjectSession): string {
  if (session.state === "merged") return "bg-ok";
  if (session.state === "closed") return "bg-ink-3";
  if (session.activity === "working") return "animate-pulse bg-accent";
  if (session.activity === "waiting") return "bg-warn";
  return "bg-ink-3/60";
}

function SessionRow({
  session,
  active,
  onOpen,
}: {
  session: ProjectSession;
  active: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm text-ink-2 hover:bg-hover",
        active && "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--line-2)]",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-[7px] flex-none rounded-full", dotOf(session))}
      />
      <span className="min-w-0 flex-1 truncate">{session.title}</span>
      {session.state === "active" ? (
        session.activity === "waiting" ? (
          <span className="text-warn text-xs">{t("code.state.waiting")}</span>
        ) : null
      ) : (
        <span className="t3 text-xs">{t(`code.state.${session.state}`)}</span>
      )}
    </button>
  );
}

function ProjectGroup({
  workspaceId,
  project,
  activeId,
  active,
  onOpen,
  onProject,
  onNew,
}: {
  workspaceId: string;
  project: Project;
  activeId: string | undefined;
  /** The project's own conversation is the open one. */
  active: boolean;
  onOpen: (session: ProjectSession) => void;
  onProject: (project: Project) => void;
  onNew: (project: Project) => void;
}) {
  const { t } = useTranslation("projects");
  const [open, setOpen] = useState(true);
  const sessions = useProjectSessions(workspaceId, project.id).data ?? [];
  return (
    <section className="flex flex-col gap-0.5">
      <div className="flex h-7 items-center gap-1 px-1">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-semibold text-ink-3"
        >
          <span aria-hidden="true">{open ? "▾" : "▸"}</span>
          <span className="truncate">{project.name}</span>
          <span className="font-normal">{sessions.length}</span>
        </button>
        <button
          type="button"
          className="icon-btn size-6"
          aria-label={t("code.newIn", { name: project.name })}
          onClick={() => onNew(project)}
        >
          +
        </button>
      </div>
      {open ? (
        <button
          type="button"
          onClick={() => onProject(project)}
          aria-current={active ? "true" : undefined}
          className={cn(
            "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm text-ink-2 hover:bg-hover",
            active &&
              "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--line-2)]",
          )}
        >
          <span
            aria-hidden="true"
            className="size-[7px] flex-none rounded-full bg-ink-3/30"
          />
          <span className="min-w-0 flex-1 truncate">
            {t("code.projectChat")}
          </span>
        </button>
      ) : null}
      {open
        ? sessions.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              active={session.id === activeId}
              onOpen={() => onOpen(session)}
            />
          ))
        : null}
    </section>
  );
}

/** Every project and its sessions, as an inbox (R1): one click opens one. */
export function SessionInbox({
  workspaceId,
  activeId,
  activeProjectId,
  onOpen,
  onProject,
  onNew,
}: {
  workspaceId: string;
  activeId: string | undefined;
  /** Set when a project's own conversation is the open one. */
  activeProjectId: string | undefined;
  onOpen: (session: ProjectSession) => void;
  onProject: (project: Project) => void;
  onNew: (project: Project) => void;
}) {
  const { t } = useTranslation("projects");
  const projects = (useProjects(workspaceId).data?.projects ?? []).filter(
    (project) => project.state !== "archived",
  );
  return (
    <nav
      aria-label={t("code.inbox")}
      className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto bg-panel p-2"
    >
      <h2 className="eyebrow px-1 pt-1">{t("code.inbox")}</h2>
      {projects.map((project) => (
        <ProjectGroup
          key={project.id}
          workspaceId={workspaceId}
          project={project}
          activeId={activeId}
          active={project.id === activeProjectId}
          onOpen={onOpen}
          onProject={onProject}
          onNew={onNew}
        />
      ))}
      <NewProjectCard workspaceId={workspaceId} className="flex-none" />
    </nav>
  );
}
