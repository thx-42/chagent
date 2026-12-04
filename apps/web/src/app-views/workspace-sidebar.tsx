import type { AgentSummary, Dm, Sidebar } from "@chagent/shared";
import { DmSidebarSection } from "../dms/dm-sidebar-section.tsx";
import { RoomGroups } from "./room-groups.tsx";

export function WorkspaceSidebar({
  workspaceId,
  workspaceName,
  sidebar,
  dms,
  agents,
}: {
  workspaceId: string;
  workspaceName: string;
  sidebar: Sidebar | undefined;
  dms: readonly Dm[];
  agents: readonly AgentSummary[];
}) {
  return (
    <div className="flex min-h-full flex-col bg-bg">
      <header className="flex-none border-b border-line p-4">
        <h2 className="truncate text-xl font-bold">{workspaceName}</h2>
      </header>
      <nav aria-label="Salons et fils" className="flex-1 p-3">
        <RoomGroups workspaceId={workspaceId} sidebar={sidebar} />
        <DmSidebarSection dms={dms} agents={agents} workspaceId={workspaceId} />
      </nav>
    </div>
  );
}
