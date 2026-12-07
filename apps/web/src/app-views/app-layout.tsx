import type { Sidebar } from "@chagent/shared";
import { Outlet, useParams, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  AgentSettingsSidebar,
  agentSearchSchema,
} from "../agents/agent-tabs.tsx";
import { useAgents } from "../agents/queries.ts";
import { NewAgentProvider } from "../birth/new-agent.tsx";
import { DmProfile } from "../dms/dm-profile.tsx";
import { DmSidebar } from "../dms/dm-sidebar.tsx";
import { useDms } from "../dms/queries.ts";
import { totalUnread, unreadByWorkspace } from "../dms/unread.ts";
import { unreadAgentStack } from "../dms/unread-stack.tsx";
import { useMe } from "../onboarding/queries.ts";
import { usePresenceBeat } from "../presence/queries.ts";
import { rememberPage } from "../settings/return-to.ts";
import { AppShell } from "../shell/app-shell.tsx";
import { DesktopFrame } from "../shell/desktop-frame.tsx";
import { Rail } from "../shell/rail.tsx";
import { TabBar } from "../shell/tab-bar.tsx";
import { UserPanel } from "../shell/user-panel.tsx";
import { useSpace } from "../space/queries.ts";
import { MembersList } from "./members-list.tsx";
import { presentIn, roomOf } from "./present.ts";
import { useRoomUnread, useSidebar } from "./queries.ts";
import { WorkspaceSidebar } from "./workspace-sidebar.tsx";

function param(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function railWorkspace(entry: {
  id: string;
  name: string;
  icon: string;
  color?: string;
}) {
  return {
    id: entry.id,
    name: entry.name,
    icon: entry.icon,
    ...(entry.color && { color: entry.color }),
  };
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
        {/* The settings take the whole screen under the tabs, as in the mockup. */}
        {pathname === "/settings" ? (
          <Outlet />
        ) : (
          <LayoutShell pathname={pathname} />
        )}
      </DesktopFrame>
    </NewAgentProvider>
  );
}

/** The workspace's spaces take the whole width: no member list beside them. */
const isSpacePage = (pathname: string) =>
  /^\/w\/[^/]+\/(workflows|org|agenda|agent-talks|library|artifacts)$/.test(
    pathname,
  );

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

/** The column at the right: the agent one writes to, or the members. */
function rightColumn(
  where: ReturnType<typeof useWhere>,
  pathname: string,
  sidebar: Sidebar | undefined,
) {
  const { dm, workspaceId, threadId } = where;
  if (dm !== undefined) return <DmProfile agentId={dm.agentId} />;
  if (workspaceId === undefined || isSpacePage(pathname)) return undefined;
  return (
    <MembersList
      members={presentIn(roomOf(sidebar, threadId), sidebar?.members ?? [])}
      workspaceId={workspaceId}
    />
  );
}

/** Rail, sidebar, page and members: every page but the settings. */
function LayoutShell({ pathname }: { pathname: string }) {
  const { t } = useTranslation("dms");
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
  const isThread = /\/t\//.test(pathname);
  // An open artifact takes the right column's place (D-121).
  const right =
    "artifact" in search && search.artifact
      ? undefined
      : rightColumn(where, pathname, sidebar.data);
  return (
    <AppShell
      rail={
        <Rail
          workspaces={workspaces}
          inMessages={messages && pathname !== "/agents"}
          inAgents={pathname === "/agents"}
          account={<UserPanel />}
          unreadByWorkspace={withRooms(unreadByWorkspace(dms), roomUnread)}
          unreadAgents={unreadAgentStack(dms, agents.data?.agents ?? [])}
          {...(workspaceId === undefined
            ? {}
            : { activeWorkspaceId: workspaceId })}
        />
      }
      sidebar={
        <LayoutSidebar
          pathname={pathname}
          search={search}
          messages={messages}
          threadId={where.threadId}
          workspaceId={workspaceId}
          workspaceName={workspace?.name ?? ""}
          workspaceColor={
            workspace && "color" in workspace
              ? String(workspace.color)
              : undefined
          }
          sidebar={sidebar.data}
        />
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
            ...(where.dm && { membersLabel: t("space.profile") }),
          })}
      tabBar={
        isThread ? undefined : <TabBar messagesUnread={totalUnread(dms)} />
      }
    />
  );
}
