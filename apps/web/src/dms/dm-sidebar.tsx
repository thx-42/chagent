import type { AgentSummary, MemberStatus } from "@chagent/shared";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useAgents } from "../agents/queries.ts";
import { RightClickMenu } from "../app-views/menu.tsx";
import { setMuted } from "../app-views/room-api.ts";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { useAgentStatuses } from "../presence/queries.ts";
import { useStatusLabel, WithStatus } from "../presence/status-dot.tsx";
import { MySpace } from "../space/my-space.tsx";
import { sideHeadingClass, sideLinkClass, wovenClass } from "../ui/woven.ts";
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
  const { t } = useTranslation("dms");
  const queryClient = useQueryClient();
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
        <RightClickMenu
          entries={[
            {
              label: t(dm.muted ? "unmute" : "mute"),
              onSelect: () =>
                void setMuted(dm.channelId, !dm.muted).then(() =>
                  queryClient.invalidateQueries({ queryKey: ["dms"] }),
                ),
            },
          ]}
        >
          <Link
            to="/w/$workspaceId/t/$threadId"
            params={{ workspaceId: dm.workspaceId, threadId: main.id }}
            aria-current={active ? "page" : undefined}
            className={cn(
              rowClass,
              active && "bg-accent-soft",
              dm.muted && "opacity-60",
            )}
          >
            {face}
            {dm.muted ? (
              <span aria-hidden>🔕</span>
            ) : (
              <UnreadBadge count={dm.unread} />
            )}
          </Link>
        </RightClickMenu>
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
      <header className={`${wovenClass} border-b border-line p-4`}>
        <h2 className="text-lg font-bold leading-tight">{t("page.title")}</h2>
        <p className="text-xs text-muted">{t("space.subtitle")}</p>
      </header>
      <nav aria-label={t("page.title")} className="flex flex-col gap-2 p-2">
        <Link
          to="/agents"
          className={sideLinkClass}
          activeProps={{ className: "!border-accent bg-accent-soft" }}
        >
          {t("space.allAgents")}
        </Link>
        <MySpace />
        <h3 className={`${sideHeadingClass} pt-2`}>{t("page.title")}</h3>
        <ul className="flex flex-col gap-0.5">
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
