import type { AgentSummary, Dm } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { UnreadBadge } from "./unread-badge.tsx";

export function DmRow({
  dm,
  agent,
  workspaceName,
}: {
  dm: Dm;
  agent: AgentSummary | undefined;
  workspaceName?: string;
}) {
  const { t } = useTranslation("dms");
  const thread = dm.threads[0];
  if (thread === undefined) return null;
  const name = agent?.name ?? t("agentFallback");
  return (
    <Link
      to="/w/$workspaceId/t/$threadId"
      params={{ workspaceId: dm.workspaceId, threadId: thread.id }}
      className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <CatAvatar
        seed={agent?.handle ?? name}
        kind="agent"
        {...(agent === undefined ? {} : { appearance: agent.appearance })}
        size={36}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{name}</span>
        <span className="block truncate font-mono text-xs text-muted">
          {workspaceName === undefined
            ? `@${agent?.handle ?? "agent"}`
            : `${workspaceName} · @${agent?.handle ?? "agent"}`}
        </span>
      </span>
      <UnreadBadge count={dm.unread} />
    </Link>
  );
}
