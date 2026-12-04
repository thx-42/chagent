import { Outlet, useParams, useRouterState } from "@tanstack/react-router";
import {
  AgentSettingsSidebar,
  agentSearchSchema,
} from "../agents/agent-tabs.tsx";
import { useAgents } from "../agents/queries.ts";
import { useDms } from "../dms/queries.ts";
import { totalUnread, unreadByWorkspace } from "../dms/unread.ts";
import { unreadAgentStack } from "../dms/unread-stack.tsx";
import { useMe } from "../onboarding/queries.ts";
import { AppShell } from "../shell/app-shell.tsx";
import { Rail } from "../shell/rail.tsx";
import { TabBar } from "../shell/tab-bar.tsx";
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
  const workspaces = (me.data?.workspaces ?? []).map((entry) => ({
    id: entry.id,
    name: entry.name,
    icon: entry.icon,
  }));
  const isThread = /\/t\//.test(pathname);
  const settingsOf = /^\/agents\/([^/]+)/.exec(pathname)?.[1];
  const search = useRouterState({ select: (state) => state.location.search });
  const tab = agentSearchSchema.parse(search).onglet ?? "profil";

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
      sidebar={
        settingsOf !== undefined ? (
          <AgentSettingsSidebar agentId={settingsOf} tab={tab} />
        ) : workspaceId === undefined ? (
          <SimpleSidebar />
        ) : (
          <WorkspaceSidebar
            workspaceId={workspaceId}
            workspaceName={workspace?.name ?? ""}
            sidebar={sidebar.data}
            dms={dmList}
            agents={agents.data?.agents ?? []}
          />
        )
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
