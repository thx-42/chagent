import type { ArtifactSummary, Sidebar } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../app-views/queries.ts";
import { currentLocale } from "../i18n/i18n.ts";
import { cn } from "../lib/cn.ts";
import { useArtifacts } from "./queries.ts";

const filters = ["all", "apps", "designs"] as const;
type Filter = (typeof filters)[number];

const visibilityTone = {
  private: "text-muted",
  workspace: "text-human",
  public: "text-ok",
} as const;

function placeOf(sidebar: Sidebar | undefined, threadId: string | null) {
  if (threadId === null) return undefined;
  const room = sidebar?.rooms.find(
    (entry) =>
      entry.mainThreadId === threadId ||
      entry.threads.some((thread) => thread.id === threadId),
  );
  return room ? `# ${room.name}` : undefined;
}

/** A drawing of a page, or of boards for a design: no live page in a list. */
function Thumb({ kind }: { kind: ArtifactSummary["kind"] }) {
  const sheet = "absolute rounded-sm border border-line bg-surface";
  return (
    <div className="relative h-28 overflow-hidden border-b border-line bg-sunken">
      {kind === "design" ? (
        <>
          <b className={cn(sheet, "inset-y-4 right-1/2 left-3")} />
          <b className={cn(sheet, "inset-y-7 right-3 left-[58%]")} />
        </>
      ) : (
        <b className={cn(sheet, "inset-x-4 inset-y-3")} />
      )}
    </div>
  );
}

function Tile({
  artifact,
  sidebar,
}: {
  artifact: ArtifactSummary;
  sidebar: Sidebar | undefined;
}) {
  const { t } = useTranslation("artifacts");
  const author = sidebar?.members.find(
    (member) => member.id === artifact.authorMemberId,
  );
  const date = new Intl.DateTimeFormat(currentLocale(), {
    dateStyle: "medium",
  }).format(artifact.updatedAt);
  return (
    <article className="relative grid overflow-hidden rounded-sm border border-line bg-surface">
      <Thumb kind={artifact.kind} />
      <div className="grid gap-0.5 px-3 py-2 text-sm">
        <Link
          to="/a/$slug"
          params={{ slug: artifact.slug }}
          className="truncate font-semibold text-ink no-underline after:absolute after:inset-0"
        >
          {artifact.title}
        </Link>
        <small className="truncate text-muted">
          {t("list.meta", {
            author: author?.displayName ?? "—",
            place: placeOf(sidebar, artifact.threadId) ?? t("list.private"),
            version: artifact.version,
            date,
          })}
        </small>
        <span className="flex items-center justify-between gap-2 text-xs">
          <span className={visibilityTone[artifact.visibility]}>
            ● {t(`visibility.${artifact.visibility}`)}
          </span>
          {artifact.threadId ? (
            <Link
              to="/w/$workspaceId/t/$threadId"
              params={{
                workspaceId: artifact.workspaceId,
                threadId: artifact.threadId,
              }}
              search={{ artifact: artifact.id }}
              className="relative z-10 text-muted"
            >
              {t("panel.conversation")}
            </Link>
          ) : null}
        </span>
      </div>
    </article>
  );
}

/** Every artifact one can manage in the workspace, newest first (D-118). */
export function ArtifactsPage({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("artifacts");
  const [filter, setFilter] = useState<Filter>("all");
  const artifacts = useArtifacts(workspaceId).data?.artifacts;
  const sidebar = useSidebar(workspaceId).data;
  const shown = (artifacts ?? []).filter(
    (artifact) =>
      filter === "all" || (filter === "apps") === (artifact.kind === "app"),
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-bg">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <h1 className="mr-2 text-xl font-bold">{t("list.title")}</h1>
        {filters.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={filter === name}
            onClick={() => setFilter(name)}
            className={cn(
              "min-h-8 rounded-sm border px-3 text-sm font-semibold",
              filter === name
                ? "border-ink bg-ink text-bg"
                : "border-line bg-surface",
            )}
          >
            {t(`list.${name}`)}
          </button>
        ))}
      </header>
      {artifacts !== undefined && shown.length === 0 ? (
        <p className="p-4 text-sm text-muted">{t("list.empty")}</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] content-start items-start gap-3 p-4">
          {shown.map((artifact) => (
            <Tile key={artifact.id} artifact={artifact} sidebar={sidebar} />
          ))}
        </div>
      )}
    </div>
  );
}
