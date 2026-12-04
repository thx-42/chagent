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
import { rememberPage } from "../settings/return-to.ts";
import { AppShell } from "../shell/app-shell.tsx";
import { Rail } from "../shell/rail.tsx";
import { TabBar } from "../shell/tab-bar.tsx";
import { UserPanel } from "../shell/user-panel.tsx";
import { CreateMenu } from "./create-menu.tsx";
import { MembersList } from "./members-list.tsx";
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

/** Oneself, with the « + » when a workspace is open. */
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
  dms: Parameters<typeof WorkspaceSidebar>[0]["dms"];
  agents: Parameters<typeof WorkspaceSidebar>[0]["agents"];
}) {
  const { pathname, search, workspaceId } = props;
  const settingsOf = /^\/agents\/([^/]+)/.exec(pathname)?.[1];
  const tab = agentSearchSchema.parse(search).onglet ?? "profil";
  if (settingsOf !== undefined) {
    return <AgentSettingsSidebar agentId={settingsOf} tab={tab} />;
  }
  if (workspaceId === undefined) return <SimpleSidebar />;
  return (
    <WorkspaceSidebar
      workspaceId={workspaceId}
      workspaceName={props.workspaceName}
      sidebar={props.sidebar}
      dms={props.dms}
      agents={props.agents}
    />
  );
}

export function AppLayout() {
  const params = useParams({ strict: false });
  const workspaceId = param(params.workspaceId);
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const me = useMe();
  const sidebar = useSidebar(workspaceId);
  const dms = useDms();
  const agents = useAgents();
  const dmList = dms.data?.dms ?? [];
  const workspace = me.data?.workspaces.find(
    (entry) => entry.id === workspaceId,
  );
  const workspaces = (me.data?.workspaces ?? []).map(railWorkspace);
  const isThread = /\/t\//.test(pathname);
  const search = useRouterState({ select: (state) => state.location.search });

  const href = useRouterState({ select: (state) => state.location.href });
  useEffect(() => {
    if (pathname !== "/moi") rememberPage(href);
  }, [pathname, href]);
  // The settings take the whole screen, as in the mockup.
  if (pathname === "/moi") return <Outlet />;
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
          dms={dmList}
          agents={agents.data?.agents ?? []}
        />
      }
      main={
        <div className="flex min-h-0 flex-1 flex-col">
          <Outlet />
        </div>
      }
      {...(workspaceId === undefined
        ? {}
        : {
            members: (
              <MembersList
                members={sidebar.data?.members ?? []}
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
