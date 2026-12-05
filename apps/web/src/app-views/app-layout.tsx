import { Outlet, useParams, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  AgentSettingsSidebar,
  agentSearchSchema,
} from "../agents/agent-tabs.tsx";
import { useAgents } from "../agents/queries.ts";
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
import { CreateMenu } from "./create-menu.tsx";
import { MembersList } from "./members-list.tsx";
import { presentIn, roomOf } from "./present.ts";
import { useSidebar } from "./queries.ts";
import { WorkspaceSidebar } from "./workspace-sidebar.tsx";

function param(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function SimpleSidebar() {
  return (
    <div className="flex flex-col bg-bg">
      <header className="border-b border-line p-4">
        <h2 className="text-xl font-bold">chagent</h2>
      </header>
    </div>
  );
}

function railWorkspace(entry: { id: string; name: string; icon: string }) {
  return { id: entry.id, name: entry.name, icon: entry.icon };
}

/** Oneself, with the "+" when a workspace is open. */
function AccountPanel({ workspaceId }: { workspaceId: string | undefined }) {
  return (
    <UserPanel
      createMenu={
        workspaceId === undefined ? undefined : (
          <CreateMenu workspaceId={workspaceId} />
        )
      }
    />
  );
}

/** Rooms, an agent's settings, or the settings, by the page. */
function LayoutSidebar(props: {
  pathname: string;
  search: unknown;
  workspaceId: string | undefined;
  workspaceName: string;
  sidebar: Parameters<typeof WorkspaceSidebar>[0]["sidebar"];
}) {
  const { pathname, search, workspaceId } = props;
  const settingsOf = /^\/agents\/([^/]+)/.exec(pathname)?.[1];
  const tab = agentSearchSchema.parse(search).tab ?? "profile";
  if (settingsOf !== undefined) {
    return <AgentSettingsSidebar agentId={settingsOf} tab={tab} />;
  }
  if (workspaceId === undefined) return <SimpleSidebar />;
  return (
    <WorkspaceSidebar
      workspaceId={workspaceId}
      workspaceName={props.workspaceName}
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
    <DesktopFrame userId={me.data?.user.id}>
      {/* The settings take the whole screen under the tabs, as in the mockup. */}
      {pathname === "/settings" ? (
        <Outlet />
      ) : (
        <LayoutShell pathname={pathname} />
      )}
    </DesktopFrame>
  );
}

/** The workspace's spaces take the whole width: no member list beside them. */
const isSpacePage = (pathname: string) =>
  /^\/w\/[^/]+\/(workflows|org|agenda|agent-talks|library)$/.test(pathname);

/** Rail, sidebar, page and members: every page but the settings. */
function LayoutShell({ pathname }: { pathname: string }) {
  const params = useParams({ strict: false });
  const workspaceId = param(params.workspaceId);
  const me = useMe();
  const sidebar = useSidebar(workspaceId);
  const dmList = useDms().data?.dms ?? [];
  const agents = useAgents();
  const search = useRouterState({ select: (state) => state.location.search });
  const workspace = me.data?.workspaces.find(
    (entry) => entry.id === workspaceId,
  );
  const workspaces = (me.data?.workspaces ?? []).map(railWorkspace);
  const isThread = /\/t\//.test(pathname);
  return (
    <AppShell
      rail={
        <Rail
          workspaces={workspaces}
          unreadByWorkspace={unreadByWorkspace(dmList)}
          unreadAgents={unreadAgentStack(dmList, agents.data?.agents ?? [])}
          {...(workspaceId === undefined
            ? {}
            : { activeWorkspaceId: workspaceId })}
        />
      }
      account={<AccountPanel workspaceId={workspaceId} />}
      sidebar={
        <LayoutSidebar
          pathname={pathname}
          search={search}
          workspaceId={workspaceId}
          workspaceName={workspace?.name ?? ""}
          sidebar={sidebar.data}
        />
      }
      main={
        <div className="flex min-h-0 flex-1 flex-col">
          <Outlet />
        </div>
      }
      {...(workspaceId === undefined || isSpacePage(pathname)
        ? {}
        : {
            members: (
              <MembersList
                members={presentIn(
                  roomOf(sidebar.data, param(params.threadId)),
                  sidebar.data?.members ?? [],
                )}
                workspaceId={workspaceId}
              />
            ),
          })}
      tabBar={
        isThread ? undefined : <TabBar messagesUnread={totalUnread(dmList)} />
      }
    />
  );
}
