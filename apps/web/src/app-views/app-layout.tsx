import { Outlet, useParams, useRouterState } from "@tanstack/react-router";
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
  const workspace = me.data?.workspaces.find(
    (entry) => entry.id === workspaceId,
  );
  const workspaces = (me.data?.workspaces ?? []).map((entry) => ({
    id: entry.id,
    name: entry.name,
    icon: entry.icon,
  }));
  const isThread = /\/t\//.test(pathname);

  return (
    <AppShell
      rail={
        <Rail
          workspaces={workspaces}
          {...(workspaceId === undefined
            ? {}
            : { activeWorkspaceId: workspaceId })}
        />
      }
      sidebar={
        workspaceId === undefined ? (
          <SimpleSidebar />
        ) : (
          <WorkspaceSidebar
            workspaceId={workspaceId}
            workspaceName={workspace?.name ?? ""}
            sidebar={sidebar.data}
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
            members: <MembersList members={sidebar.data?.members ?? []} />,
          })}
      tabBar={isThread ? undefined : <TabBar />}
    />
  );
}
