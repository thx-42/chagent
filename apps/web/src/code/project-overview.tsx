import type { Project } from "@felis/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { machineName } from "../projects/machine-name.ts";
import {
  CardMenu,
  dotClass,
  PowerControl,
  SizeLine,
} from "../projects/project-card.tsx";
import { type CardDialog, CardDialogs } from "../projects/project-dialogs.tsx";
import { ProjectFigures } from "../projects/project-figures.tsx";
import { useMachines, useProjectStats } from "../projects/queries.ts";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { SessionRow } from "./session-inbox.tsx";
import { useProjectSessions } from "./sessions-queries.ts";
import type { CodeNav } from "./target.ts";

/** Name, state and everything one does to the project itself. */
function Header({
  workspaceId,
  project,
}: {
  workspaceId: string;
  project: Project;
}) {
  const { t } = useTranslation("projects");
  const machines = useMachines().data ?? [];
  const [error, setError] = useState<Error | null>(null);
  const [dialog, setDialog] = useState<CardDialog | null>(null);
  return (
    <header className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="h1 min-w-0 truncate">{project.name}</h1>
        <span className={cn("dot", dotClass[project.state])} />
        <span className="t2 text-sm">{t(`state.${project.state}`)}</span>
        <span className="flex-1" />
        <PowerControl
          project={project}
          workspaceId={workspaceId}
          onError={setError}
        />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setDialog({ kind: "settings", project })}
        >
          {t("menu.settings")}
        </Button>
        <CardMenu
          project={project}
          workspaceId={workspaceId}
          onError={setError}
          onSettings={() => setDialog({ kind: "settings", project })}
          onArchive={() => setDialog({ kind: "archive", project })}
          onDelete={() => setDialog({ kind: "delete", project })}
        />
      </div>
      <div className="t3 flex flex-wrap items-center gap-2 text-xs">
        <span>
          {machineName(machines, project.machineId, t("machine.local"))}
        </span>
        <span aria-hidden="true">·</span>
        <span>{t(`source.${project.source.kind}`)}</span>
        <span aria-hidden="true">·</span>
        <SizeLine project={project} />
      </div>
      {error === null ? null : (
        <p role="alert" className="text-danger text-xs">
          {errorText(error)}
        </p>
      )}
      {dialog === null ? null : (
        <CardDialogs
          workspaceId={workspaceId}
          dialog={dialog}
          onClose={() => setDialog(null)}
        />
      )}
    </header>
  );
}

/** A project opened from the list: its figures, then where to work in it. */
export function ProjectOverview({
  workspaceId,
  project,
  nav,
}: {
  workspaceId: string;
  project: Project;
  nav: CodeNav;
}) {
  const { t } = useTranslation("projects");
  const sessions = useProjectSessions(workspaceId, project.id).data ?? [];
  const stats = useProjectStats(workspaceId, project.id);
  return (
    <main className="flex h-full min-w-0 flex-col gap-6 overflow-auto px-6 py-6">
      <Header workspaceId={workspaceId} project={project} />
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" size="sm" onClick={() => nav.onNew(project)}>
          {t("code.newSession")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => nav.onChat(project)}
        >
          {t("code.projectChat")}
        </Button>
      </div>
      {stats.isError ? (
        <p role="alert" className="text-danger text-sm">
          {errorText(stats.error)}
        </p>
      ) : null}
      <ProjectFigures
        project={project}
        sessions={sessions}
        stats={stats.data}
      />
      <section className="flex flex-col gap-1">
        <h2 className="eyebrow pb-1">{t("code.inbox")}</h2>
        {sessions.length === 0 ? (
          <p className="t3 text-sm">{t("code.noSession")}</p>
        ) : (
          sessions.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              active={false}
              onOpen={() => nav.onOpen(session)}
            />
          ))
        )}
      </section>
    </main>
  );
}
