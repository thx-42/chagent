import type { AgentSummary, MemberStatus } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useAgents } from "../agents/queries.ts";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { useAgentStatuses } from "../presence/queries.ts";
import { useStatusLabel, WithStatus } from "../presence/status-dot.tsx";
import { type DmEntry, dmEntries } from "./dm-list.ts";
import { DmThreadLinks } from "./dm-threads.tsx";
import { useDms } from "./queries.ts";
import { UnreadBadge } from "./unread-badge.tsx";
import { useDmSender } from "./use-dm-sender.ts";

const rowClass =
  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

function Face({
  agent,
  status,
}: {
  agent: AgentSummary;
  status: MemberStatus | undefined;
}) {
  const label = useStatusLabel();
  return (
    <>
      <WithStatus status={status}>
        <CatAvatar
          seed={agent.handle}
          kind="agent"
          appearance={agent.appearance}
          size={32}
        />
      </WithStatus>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate text-sm font-semibold">{agent.name}</span>
        <span className="truncate text-xs text-muted">
          {status === undefined ? `@${agent.handle}` : label(status)}
        </span>
      </span>
    </>
  );
}

/** One agent: its conversation, opened at the first click if never written. */
function Row({
  entry,
  status,
  threadId,
}: {
  entry: DmEntry;
  status: MemberStatus | undefined;
  threadId: string | undefined;
}) {
  const { agent, dm } = entry;
  const { error, sendDm } = useDmSender(agent.workspaceId, () => undefined);
  const main = dm?.threads[0];
  const active = dm?.threads.some((thread) => thread.id === threadId) ?? false;
  const face = <Face agent={agent} status={status} />;
  return (
    <li>
      {dm === undefined || main === undefined ? (
        <button
          type="button"
          className={rowClass}
          onClick={() => void sendDm(agent.id)}
        >
          {face}
        </button>
      ) : (
        <Link
          to="/w/$workspaceId/t/$threadId"
          params={{ workspaceId: dm.workspaceId, threadId: main.id }}
          aria-current={active ? "page" : undefined}
          className={cn(rowClass, active && "bg-accent-soft")}
        >
          {face}
          <UnreadBadge count={dm.unread} />
        </Link>
      )}
      {dm === undefined ? null : <DmThreadLinks dm={dm} />}
      {error === undefined ? null : (
        <p role="alert" className="px-2 text-xs text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

/** The private messages' own column: conversations, no room nor workspace. */
export function DmSidebar({ threadId }: { threadId: string | undefined }) {
  const { t } = useTranslation("dms");
  const agents = useAgents().data?.agents ?? [];
  const dms = useDms().data?.dms ?? [];
  const statuses = useAgentStatuses();
  return (
    <div className="flex flex-col bg-bg">
      <header className="border-b border-line p-4">
        <h2 className="text-xl font-bold">{t("page.title")}</h2>
      </header>
      <nav aria-label={t("page.title")} className="flex flex-col gap-2 p-2">
        <Link
          to="/agents"
          className={cn(rowClass, "text-sm font-semibold")}
          activeProps={{ className: "bg-accent-soft" }}
        >
          {t("space.allAgents")}
        </Link>
        <ul className="flex flex-col gap-0.5 border-t border-line pt-2">
          {dmEntries(agents, dms).map((entry) => (
            <Row
              key={entry.agent.id}
              entry={entry}
              status={statuses?.[entry.agent.id]}
              threadId={threadId}
            />
          ))}
        </ul>
      </nav>
    </div>
  );
}
