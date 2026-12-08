import type { CardDetail, Project } from "@chagent/shared";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { useProjects } from "../projects/queries.ts";
import { NewSessionDialog } from "./new-session-dialog.tsx";

const dot = {
  active: "bg-accent",
  merged: "bg-ok",
  closed: "bg-ink-3",
} as const;

/**
 * The sessions opened for a card (D-179), each a link into the code space,
 * and a way to start one: pick a project, then the usual dialog (D-185).
 */
export function CardSessions({
  workspaceId,
  card,
}: {
  workspaceId: string;
  card: Pick<CardDetail, "id" | "title" | "sessions">;
}) {
  const { t } = useTranslation("projects");
  const navigate = useNavigate();
  const projects = (useProjects(workspaceId).data?.projects ?? []).filter(
    (project) => project.state !== "archived",
  );
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const [creating, setCreating] = useState<Project | null>(null);
  const project = projects.find(
    (entry) => entry.id === (chosen ?? projects[0]?.id),
  );
  if (projects.length === 0 && card.sessions.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="eyebrow">{t("code.card.title")}</h3>
      {card.sessions.map((session) => (
        <Link
          key={session.id}
          to="/w/$workspaceId/code"
          params={{ workspaceId }}
          search={{ project: session.projectId, session: session.id }}
          className="flex h-8 items-center gap-2 rounded-md px-2 text-sm hover:bg-hover"
        >
          <span
            aria-hidden="true"
            className={cn("size-[7px] rounded-full", dot[session.state])}
          />
          <span className="min-w-0 flex-1 truncate">{session.title}</span>
          <span className="t3 text-xs">{session.projectName}</span>
        </Link>
      ))}
      {project === undefined ? null : (
        <div className="flex items-center gap-2">
          <select
            aria-label={t("code.card.project")}
            className="input h-8 min-w-0 flex-1 text-[13px]"
            value={project.id}
            onChange={(event) => setChosen(event.target.value)}
          >
            {projects.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setCreating(project)}
          >
            {t("code.card.launch")}
          </button>
        </div>
      )}
      {creating === null ? null : (
        <NewSessionDialog
          workspaceId={workspaceId}
          project={creating}
          card={card}
          onClose={() => setCreating(null)}
          onCreated={(created) => {
            setCreating(null);
            void navigate({
              to: "/w/$workspaceId/code",
              params: { workspaceId },
              search: { project: created.projectId, session: created.id },
            });
          }}
        />
      )}
    </section>
  );
}
