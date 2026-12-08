import type { Project } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { ModeSwitch } from "../../app-views/mode-switch.tsx";
import { cn } from "../../lib/cn.ts";
import { errorText } from "../../settings/errors.ts";
import { Button } from "../../ui/button.tsx";
import { dotClass } from "../project-card.tsx";
import { useStartProject, useStopProject } from "../queries.ts";
import { ProjectBranch } from "./git/branch-button.tsx";
import { Icon, paths } from "./icons.tsx";

function PowerButton({
  project,
  workspaceId,
}: {
  project: Project;
  workspaceId: string;
}) {
  const { t } = useTranslation("projects");
  const start = useStartProject(workspaceId);
  const stop = useStopProject(workspaceId);
  const running = project.state === "running";
  const transient =
    project.state === "starting" || project.state === "stopping";
  if (project.state === "archived") return null;
  const mutation = running ? stop : start;
  const failure = mutation.isError ? errorText(mutation.error) : null;
  return (
    <span className="flex min-w-0 items-center gap-2">
      {failure === null ? null : (
        <span
          role="alert"
          title={failure}
          className="max-w-[360px] truncate text-xs text-danger"
        >
          {failure}
        </span>
      )}
      <Button
        size="sm"
        className="gap-1.5 pr-3 pl-2.5"
        disabled={transient || mutation.isPending}
        onClick={() => mutation.mutate(project.id)}
      >
        <Icon d={running ? paths.stop : paths.play} />
        {running ? t("power.stop") : t("power.start")}
      </Button>
    </span>
  );
}

/** What « Lancer » needs: the command (undefined while it loads) and the « dev » terminal. */
export type RunControl = {
  command: string | null | undefined;
  active: boolean;
  onRun: (command: string) => void;
  onStop: () => void;
  /** No command: the settings open on the field. */
  onMissing: () => void;
};

function RunButton({ project, run }: { project: Project; run: RunControl }) {
  const { t } = useTranslation("projects");
  if (project.state === "archived") return null;
  const ready = project.state === "running" && run.command !== undefined;
  const onClick = () => {
    if (run.active) run.onStop();
    else if (run.command) run.onRun(run.command);
    else run.onMissing();
  };
  return (
    <Button
      size="sm"
      className="gap-1.5 pr-3 pl-2.5"
      disabled={!ready}
      onClick={onClick}
    >
      <Icon d={run.active ? paths.stop : paths.play} size={13} />
      {run.active ? t("run.stop") : t("run.start")}
    </Button>
  );
}

/** Shows or hides the project's browser column (D-142). */
export type BrowserToggle = { open: boolean; onToggle: () => void };

/** The 44 px bar of the project: back, name, branch, machine, state, browser, run, power. */
export function ProjectBar({
  project,
  machine,
  workspaceId,
  color,
  run,
  browser,
  conversation,
}: {
  project: Project;
  machine: string;
  workspaceId: string;
  color: string | undefined;
  run: RunControl;
  browser: BrowserToggle;
  /** Shows or hides the project's conversation (D-141). */
  conversation: BrowserToggle;
}) {
  const { t } = useTranslation("projects");
  return (
    <header className="flex h-11 flex-none items-center gap-2.5 border-b border-line bg-panel pr-3 pl-2">
      <ModeSwitch workspaceId={workspaceId} mode="code" />
      <Link
        to="/w/$workspaceId/projects"
        params={{ workspaceId }}
        className="btn btn-ghost btn-sm gap-0.5 pr-2 pl-1"
      >
        <Icon d={paths.back} />
        {t("title")}
      </Link>
      <span
        className="relative flex h-[30px] items-center overflow-hidden rounded-sm pr-[22px] pl-3"
        style={{ "--fade": color ?? "var(--accent)" } as CSSProperties}
      >
        <span className="fade fade-right o-25" />
        <span className="relative font-semibold">{project.name}</span>
      </span>
      <ProjectBranch
        workspaceId={workspaceId}
        projectId={project.id}
        running={project.state === "running"}
      />
      <span className="chip h-[26px]">
        <Icon d={paths.machine} size={13} />
        {machine}
      </span>
      <span className="flex-1" />
      <span className="flex items-center gap-2 text-xs">
        <span className={cn("dot", dotClass[project.state])} />
        <span className="t2">{t(`state.${project.state}`)}</span>
      </span>
      <Button
        size="sm"
        variant="ghost"
        className={cn("gap-1.5 pr-3 pl-2.5", conversation.open && "bg-hover")}
        aria-pressed={conversation.open}
        onClick={conversation.onToggle}
      >
        <Icon d={paths.chat} size={14} />
        {t("ide.side.conversation")}
      </Button>
      {project.state === "running" ? (
        <Button
          size="sm"
          variant="ghost"
          className={cn("gap-1.5 pr-3 pl-2.5", browser.open && "bg-hover")}
          aria-pressed={browser.open}
          onClick={browser.onToggle}
        >
          <Icon d={paths.browser} size={14} />
          {t("ide.browser.open")}
        </Button>
      ) : null}
      <RunButton project={project} run={run} />
      <PowerButton project={project} workspaceId={workspaceId} />
    </header>
  );
}
