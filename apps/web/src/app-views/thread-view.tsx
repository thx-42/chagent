import {
  type DmThread,
  type SidebarMember,
  type SidebarRoom,
  z,
} from "@felis/shared";
import { Link, Navigate, useNavigate, useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useAgents } from "../agents/queries.ts";
import { ArtifactPanel } from "../artifacts/artifact-panel.tsx";
import { Conversation } from "../chat/conversation.tsx";
import { ScreenPanel } from "../computer/screen-panel.tsx";
import { useDms } from "../dms/queries.ts";
import { i18n } from "../i18n/i18n.ts";
import { useSessions } from "../sessions/queries.ts";
import { SessionActions, SessionRecap } from "../sessions/session-actions.tsx";
import { MemberStack } from "./member-stack.tsx";
import { presentIn } from "./present.ts";
import { useSidebar, useThreadProject } from "./queries.ts";
import { useTemporaryThread } from "./temporary.ts";

type ScreenAgent = { id: string; name: string };

/**
 * `screen`: the agent whose screen opens with the thread; `artifact`: the
 * artifact open beside it.
 */
export const threadSearchSchema = z.object({
  screen: z.string().optional().catch(undefined),
  artifact: z.string().optional().catch(undefined),
  /** The artifact over the whole screen, at an address of its own. */
  full: z.boolean().optional().catch(undefined),
});

/** In a private thread, its agent; in a room, every agent of the workspace. */
function screenAgents(
  dmAgent: ScreenAgent | undefined,
  members: readonly SidebarMember[],
): ScreenAgent[] {
  if (dmAgent !== undefined) return [{ id: dmAgent.id, name: dmAgent.name }];
  return members.flatMap((member) =>
    member.kind === "agent" && member.agentId
      ? [{ id: member.agentId, name: member.displayName }]
      : [],
  );
}

/** A conversation, with the screen asked for from an agent's menu beside it. */
function AgentConversation({
  agents,
  screen,
  artifact,
  full,
  ...props
}: {
  agents: ScreenAgent[];
  screen: string | undefined;
  artifact: string | undefined;
  full: boolean;
  workspaceId: string;
  threadId: string;
  title: string;
  subtitle: string;
  members: SidebarMember[];
  present: SidebarMember[];
  temporary: boolean;
  lead?: ReactNode;
  actions?: ReactNode;
}) {
  const navigate = useNavigate();
  const open = agents.find((agent) => agent.id === screen);
  const close = () =>
    void navigate({
      to: "/w/$workspaceId/t/$threadId",
      params: { workspaceId: props.workspaceId, threadId: props.threadId },
      search: {},
    });
  if (artifact !== undefined) {
    return (
      <>
        <div className="flex-1 bg-bg" />
        <Conversation
          {...props}
          around={(column) => (
            <ArtifactPanel
              key={artifact}
              artifactId={artifact}
              conversation={column}
              full={full}
              onFull={() =>
                void navigate({
                  to: "/w/$workspaceId/t/$threadId",
                  params: {
                    workspaceId: props.workspaceId,
                    threadId: props.threadId,
                  },
                  search: { artifact, ...(full ? {} : { full: true }) },
                })
              }
              onClose={close}
            />
          )}
        />
      </>
    );
  }
  return (
    <Conversation
      {...props}
      {...(open === undefined
        ? {}
        : {
            aside: () => (
              <ScreenPanel
                agentId={open.id}
                agentName={open.name}
                onClose={close}
              />
            ),
          })}
    />
  );
}

/** The name at the top, and what says where one is under it. */
function heading(
  room: SidebarRoom | undefined,
  thread: { title: string } | undefined,
  dmName = i18n.t("rooms:heading.dm"),
  dmThread: DmThread | undefined,
): { title: string; subtitle: string } {
  if (room !== undefined) {
    const name = `# ${room.name ?? i18n.t("rooms:unnamed")}`;
    return thread === undefined
      ? { title: name, subtitle: room.description }
      : {
          title: thread.title,
          subtitle: i18n.t("rooms:heading.threadOf", { name }),
        };
  }
  return dmThread === undefined || dmThread.main
    ? { title: dmName, subtitle: "" }
    : {
        title: dmThread.title,
        subtitle: i18n.t("rooms:heading.threadWith", { name: dmName }),
      };
}

/** Back from a conversation, on a phone. */
function BackLink({ workspaceId, dm }: { workspaceId: string; dm: boolean }) {
  const { t } = useTranslation("rooms");
  const className = "text-sm font-semibold text-accent";
  return dm ? (
    <Link to="/messages" className={className}>
      {t("thread.messages")}
    </Link>
  ) : (
    <Link to="/w/$workspaceId" params={{ workspaceId }} className={className}>
      {t("thread.rooms")}
    </Link>
  );
}

/**
 * A thread outside the sidebar: a project's conversation opens in the code
 * space (D-160, D-185); any other is not found.
 */
function ThreadElsewhere({
  workspaceId,
  threadId,
}: {
  workspaceId: string;
  threadId: string;
}) {
  const { t } = useTranslation("rooms");
  const owner = useThreadProject(threadId);
  const projectId = owner.data?.projectId;
  if (projectId) {
    return (
      <Navigate
        to="/w/$workspaceId/code"
        params={{ workspaceId }}
        search={{ project: projectId }}
        replace
      />
    );
  }
  if (owner.isPending) {
    return (
      <p className="px-4 py-8 text-center text-sm text-ink-2">
        {t("thread.loading")}
      </p>
    );
  }
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-sm text-ink-2">{t("thread.notFound")}</p>
      <Link
        to="/w/$workspaceId"
        params={{ workspaceId }}
        className="text-sm font-semibold text-accent"
      >
        {t("thread.backToRooms")}
      </Link>
    </div>
  );
}

export function ThreadView({
  workspaceId,
  threadId,
}: {
  workspaceId: string;
  threadId: string;
}) {
  const { t } = useTranslation("rooms");
  const sidebar = useSidebar(workspaceId);
  const dms = useDms();
  const agents = useAgents();
  const data = sidebar.data;
  const room = data?.rooms.find(
    (entry) =>
      entry.mainThreadId === threadId ||
      entry.threads.some((candidate) => candidate.id === threadId),
  );
  const thread = room?.threads.find((entry) => entry.id === threadId);
  const dm = dms.data?.dms.find((entry) =>
    entry.threads.some((candidate) => candidate.id === threadId),
  );
  const dmAgent = agents.data?.agents.find(
    (candidate) => candidate.id === dm?.agentId,
  );
  const dmThread = dm?.threads.find((entry) => entry.id === threadId);
  const { title, subtitle } = heading(room, thread, dmAgent?.name, dmThread);
  const { screen, artifact, full } = useSearch({ strict: false });
  const temporary =
    (thread?.temporary ?? false) || (dmThread?.temporary ?? false);
  useTemporaryThread(workspaceId, threadId, temporary);
  const present = presentIn(room, data?.members ?? []);
  const loaded = data !== undefined && dms.data !== undefined;
  const channelId = dm?.channelId ?? room?.id;
  const summary = useSessions(workspaceId, {
    channelId,
    query: "",
    at: threadId,
  }).data?.sessions.find((entry) => entry.threadId === threadId)?.summary;

  if (loaded && room === undefined && dm === undefined) {
    return <ThreadElsewhere workspaceId={workspaceId} threadId={threadId} />;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-line px-4 py-2 md:hidden">
        <BackLink workspaceId={workspaceId} dm={dm !== undefined} />
      </div>
      {loaded === false || (room === undefined && dm === undefined) ? (
        <p className="px-4 py-8 text-center text-sm text-ink-2">
          {t("thread.loading")}
        </p>
      ) : (
        <AgentConversation
          key={threadId}
          screen={screen}
          artifact={artifact}
          full={full === true}
          subtitle={subtitle}
          agents={screenAgents(dmAgent, present)}
          present={present}
          temporary={temporary}
          workspaceId={workspaceId}
          threadId={threadId}
          title={title}
          {...(summary ? { lead: <SessionRecap summary={summary} /> } : {})}
          members={data?.members ?? []}
          actions={
            <>
              {room === undefined ? null : (
                <MemberStack members={present} workspaceId={workspaceId} />
              )}
              {temporary ? null : (
                <SessionActions workspaceId={workspaceId} threadId={threadId} />
              )}
            </>
          }
        />
      )}
    </div>
  );
}
