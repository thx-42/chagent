import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { NewWorkspaceDialog } from "../app-views/new-workspace-dialog.tsx";
import { UnreadBadge } from "../dms/unread-badge.tsx";
import { type UnreadAgentEntry, UnreadStack } from "../dms/unread-stack.tsx";
import { cn } from "../lib/cn.ts";

export type RailWorkspace = {
  id: string;
  name: string;
  icon?: string;
};

function AgentsIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="size-6"
      aria-hidden="true"
    >
      <path fill="currentColor" d="M3 4h1v1h1v1h6V5h1V4h1v9H3Z" />
      <path
        fill="currentColor"
        d="M5 8h1v2H5Zm5 0h1v2h-1ZM5 1h6v1h2v1h1v3h1v5h-2v2h-2v1H8v-2h3v-1h2V4h-1V3h-1V2H5v1H4v1H3v7H1V6h1V3h1V2h2Z"
      />
    </svg>
  );
}

/** The bar left of where one is. */
function ActiveMark() {
  return (
    <span
      aria-hidden="true"
      className="absolute -left-3 h-8 w-1 rounded-full bg-accent"
    />
  );
}

export function Rail({
  workspaces,
  activeWorkspaceId,
  inMessages = false,
  unreadByWorkspace = {},
  unreadAgents = [],
}: {
  workspaces: readonly RailWorkspace[];
  activeWorkspaceId?: string;
  /** In the private messages, which are in no workspace. */
  inMessages?: boolean;
  unreadByWorkspace?: Readonly<Record<string, number>>;
  unreadAgents?: readonly UnreadAgentEntry[];
}) {
  const { t } = useTranslation("shell");
  const [creating, setCreating] = useState(false);
  return (
    <nav
      aria-label={t("rail.workspaces")}
      className="flex h-full flex-col items-center gap-3 border-r border-line bg-sunken py-4"
    >
      <Link
        to="/messages"
        aria-label={t("rail.messages")}
        title={t("rail.messages")}
        aria-current={inMessages ? "page" : undefined}
        className={cn(
          "relative grid h-[var(--touch)] w-[var(--touch)] place-items-center rounded-md text-ink hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          inMessages && "bg-accent-soft text-accent",
        )}
      >
        <AgentsIcon />
        {inMessages ? <ActiveMark /> : null}
      </Link>
      <span aria-hidden="true" className="w-8 border-t border-line" />
      <UnreadStack entries={unreadAgents} />
      {unreadAgents.length === 0 ? null : (
        <span aria-hidden="true" className="w-8 border-t border-line" />
      )}
      {workspaces.map((workspace) => {
        const active = workspace.id === activeWorkspaceId;
        const unread = unreadByWorkspace[workspace.id] ?? 0;
        return (
          <Link
            key={workspace.id}
            to="/w/$workspaceId"
            params={{ workspaceId: workspace.id }}
            aria-label={workspace.name}
            title={workspace.name}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative grid h-[var(--touch)] w-[var(--touch)] place-items-center rounded-md border text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              active
                ? "border-accent bg-accent-soft text-accent"
                : "border-line bg-human-soft text-human hover:border-accent",
            )}
          >
            {workspace.icon ?? workspace.name.slice(0, 1).toUpperCase()}
            <span className="absolute -right-1 -top-1">
              <UnreadBadge count={unread} />
            </span>
            {active ? <ActiveMark /> : null}
          </Link>
        );
      })}
      <button
        type="button"
        onClick={() => setCreating(true)}
        aria-label={t("rail.newWorkspace")}
        title={t("rail.newWorkspace")}
        className="grid h-[var(--touch)] w-[var(--touch)] place-items-center rounded-md border border-dashed border-line text-lg font-semibold text-muted hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        +
      </button>
      {creating ? (
        <NewWorkspaceDialog onClose={() => setCreating(false)} />
      ) : null}
    </nav>
  );
}
