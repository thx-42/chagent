import type { Sidebar, Workspace } from "@felis/shared";
import { Outlet, useParams, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  AgentSettingsSidebar,
  agentSearchSchema,
} from "../agents/agent-tabs.tsx";
import { useAgents } from "../agents/queries.ts";
import { NewAgentProvider } from "../birth/new-agent.tsx";
import { DmSidebar } from "../dms/dm-sidebar.tsx";
import { useDms } from "../dms/queries.ts";
import { totalUnread, unreadByWorkspace } from "../dms/unread.ts";
import { unreadAgentStack } from "../dms/unread-stack.tsx";
import { useMe } from "../onboarding/queries.ts";
import { usePresenceBeat } from "../presence/queries.ts";
import { SessionColumn } from "../sessions/session-column.tsx";
import { rememberPage } from "../settings/return-to.ts";
import { AppShell } from "../shell/app-shell.tsx";
import { DesktopFrame } from "../shell/desktop-frame.tsx";
import { Rail } from "../shell/rail.tsx";
import { TabBar } from "../shell/tab-bar.tsx";
import { UserPanel } from "../shell/user-panel.tsx";
import { useSpace } from "../space/queries.ts";
import { useWorkspaceAccent } from "../theme/workspace-accent.ts";
import { ModeSwitch } from "./mode-switch.tsx";
import { presentIn } from "./present.ts";
import { useRoomUnread, useSidebar } from "./queries.ts";
import { WorkspaceSidebar } from "./workspace-sidebar.tsx";

function param(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function railWorkspace(entry: Workspace) {
  const { id, name, icon, color, cat, avatarUrl } = entry;
  return { id, name, icon, color, cat, avatarUrl };
}

/** Rooms, an agent's settings, or the settings, by the page. */
function LayoutSidebar(props: {
  pathname: string;
  search: unknown;
  workspaceId: string | undefined;
  workspaceName: string;
  workspaceColor: string | undefined;
  sidebar: Parameters<typeof WorkspaceSidebar>[0]["sidebar"];
  /** In the private messages: their column replaces the workspace's. */
  messages: boolean;
  threadId: string | undefined;
}) {
  const { pathname, search, workspaceId } = props;
  const settingsOf = /^\/agents\/([^/]+)/.exec(pathname)?.[1];
  const tab = agentSearchSchema.parse(search).tab ?? "profile";
  if (settingsOf !== undefined) {
    return <AgentSettingsSidebar agentId={settingsOf} tab={tab} />;
  }
  if (props.messages || workspaceId === undefined) {
    return <DmSidebar threadId={props.threadId} />;
  }
  return (
    <WorkspaceSidebar
      workspaceId={workspaceId}
      workspaceName={props.workspaceName}
      workspaceColor={props.workspaceColor}
      sidebar={props.sidebar}
    />
  );
}

export function AppLayout() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const me = useMe();
  usePresenceBeat();
  const href = useRouterState({ select: (state) => state.location.href });
  useEffect(() => {
    if (pathname !== "/settings") rememberPage(href);
  }, [pathname, href]);
  return (
    <NewAgentProvider>
      <DesktopFrame userId={me.data?.user.id}>
        {/* The settings and the device approval take the whole screen. */}
        {pathname === "/settings" || pathname === "/device" ? (
          <Outlet />
        ) : (
          <LayoutShell pathname={pathname} />
        )}
      </DesktopFrame>
    </NewAgentProvider>
  );
}

/** Private and room unread added up, per workspace. */
function withRooms(
  dms: Readonly<Record<string, number>>,
  rooms: Readonly<Record<string, number>>,
): Record<string, number> {
  const total: Record<string, number> = { ...dms };
  for (const [id, count] of Object.entries(rooms)) {
    total[id] = (total[id] ?? 0) + count;
  }
  return total;
}

/** Where one is: in a workspace, or in the private messages, outside any. */
function useWhere(pathname: string) {
  const params = useParams({ strict: false });
  const dms = useDms().data?.dms ?? [];
  const threadId = param(params.threadId);
  const dm = dms.find((entry) =>
    entry.threads.some((thread) => thread.id === threadId),
  );
  const urlWorkspace = param(params.workspaceId);
  // One's own space lives beside the private messages, outside the workspaces.
  const own = useSpace()?.id;
  const messages =
    dm !== undefined ||
    pathname === "/messages" ||
    pathname === "/agents" ||
    (urlWorkspace !== undefined && urlWorkspace === own);
  return {
    dms,
    dm,
    threadId,
    messages,
    urlWorkspace,
    workspaceId: messages ? undefined : urlWorkspace,
  };
}

/** The column at the right: the sessions of the room or agent one is with. */
function rightColumn(
  where: ReturnType<typeof useWhere>,
  sidebar: Sidebar | undefined,
) {
  const { dm, threadId, workspaceId } = where;
  if (threadId === undefined) return undefined;
  const room = sidebar?.rooms.find(
    (entry) =>
      entry.mainThreadId === threadId ||
      entry.threads.some((candidate) => candidate.id === threadId),
  );
  const channelId = dm?.channelId ?? room?.id;
  const home = dm?.workspaceId ?? workspaceId;
  if (channelId === undefined || home === undefined) return undefined;
  return (
    <SessionColumn
      workspaceId={home}
      channelId={channelId}
      threadId={threadId}
      agentId={dm?.agentId}
      members={presentIn(room, sidebar?.members ?? [])}
    />
  );
}

/** The rail's « Conversation | Code », inside a workspace. */
function railMode(workspaceId: string | undefined, code: boolean) {
  if (workspaceId === undefined) return undefined;
  return (
    <ModeSwitch workspaceId={workspaceId} mode={code ? "code" : "chat"} rail />
  );
}

/** Rail, sidebar, page and members: every page but the settings. */
function LayoutShell({ pathname }: { pathname: string }) {
  const { t } = useTranslation("chat");
  const where = useWhere(pathname);
  const { dms, workspaceId, messages } = where;
  const me = useMe();
  const sidebar = useSidebar(where.urlWorkspace);
  const roomUnread = useRoomUnread();
  const agents = useAgents();
  const search = useRouterState({ select: (state) => state.location.search });
  const workspace = me.data?.workspaces.find(
    (entry) => entry.id === workspaceId,
  );
  const workspaces = (me.data?.workspaces ?? []).map(railWorkspace);
  useWorkspaceAccent(workspace?.color);
  const isThread = /\/t\//.test(pathname);
  const isProjects = /^\/w\/[^/]+\/projects/.test(pathname);
  // The code space takes the sidebar's place; the rail stays.
  const isIde = /^\/w\/[^/]+\/code$/.test(pathname);
  // An open artifact takes the right column's place (D-121).
  const right =
    "artifact" in search && search.artifact
      ? undefined
      : rightColumn(where, sidebar.data);
  return (
    <AppShell
      rail={
        <Rail
          workspaces={workspaces}
          inMessages={messages && pathname !== "/agents"}
          inAgents={pathname === "/agents"}
          account={<UserPanel />}
          mode={railMode(workspaceId, isIde || isProjects)}
          unreadByWorkspace={withRooms(unreadByWorkspace(dms), roomUnread)}
          unreadAgents={unreadAgentStack(dms, agents.data?.agents ?? [])}
          {...(workspaceId === undefined
            ? {}
            : { activeWorkspaceId: workspaceId })}
        />
      }
      sidebar={
        isIde ? undefined : (
          <LayoutSidebar
            pathname={pathname}
            search={search}
            messages={messages}
            threadId={where.threadId}
            workspaceId={workspaceId}
            workspaceName={workspace?.name ?? ""}
            workspaceColor={workspace?.color}
            sidebar={sidebar.data}
          />
        )
      }
      main={
        <div className="flex min-h-0 flex-1 flex-col">
          <Outlet />
        </div>
      }
      {...(right === undefined
        ? {}
        : {
            members: right,
            membersLabel: t("sessions.title"),
          })}
      tabBar={
        isThread ? undefined : <TabBar messagesUnread={totalUnread(dms)} />
      }
    />
  );
}
