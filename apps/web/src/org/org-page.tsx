import type { AgentHierarchy, SidebarMember } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../app-views/queries.ts";
import { errorText } from "../settings/errors.ts";
import { AgentPanel, ChangeHistory } from "./agent-panel.tsx";
import { OrgChart } from "./org-chart.tsx";
import { orgForest } from "./org-tree.ts";
import { useAgentChanges, useHierarchies, useMoveAgent } from "./queries.ts";

/** The move a drop asks for; none when it changes nothing. */
function useDrops(
  members: readonly SidebarMember[],
  hierarchies: ReadonlyMap<string, AgentHierarchy>,
) {
  const move = useMoveAgent();
  return {
    error: move.error,
    onMove(memberId: string, bossHandle: string | null) {
      const agentId = members.find((entry) => entry.id === memberId)?.agentId;
      const hierarchy = agentId ? hierarchies.get(agentId) : undefined;
      if (!agentId || !hierarchy || hierarchy.reportsTo === bossHandle) return;
      move.mutate({
        agentId,
        hierarchy: { ...hierarchy, reportsTo: bossHandle },
      });
    },
  };
}

/** Who answers to whom; a click on an agent opens its place and its history (D-082, D-085). */
export function OrgPage({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation(["rooms", "common"]);
  const sidebar = useSidebar(workspaceId);
  const members = sidebar.data?.members ?? [];
  const hierarchies = useHierarchies(
    members.flatMap((member) => (member.agentId ? [member.agentId] : [])),
  );
  const changes = useAgentChanges(workspaceId).data?.changes ?? [];
  const pending = changes.filter(
    (change) => change.kind === "create" && change.status === "pending",
  );
  const [selected, setSelected] = useState<string>();
  const drops = useDrops(members, hierarchies);
  if (!sidebar.data)
    return <p className="p-6 text-sm text-muted">{t("common:loading")}</p>;
  // A visiting personal agent has no place in this workspace's chain.
  const staff = members.filter((member) => !member.away);
  const forest = orgForest(staff, hierarchies, pending);
  const open = members.find((member) => member.id === selected);
  const openHierarchy = open?.agentId
    ? hierarchies.get(open.agentId)
    : undefined;
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-auto p-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-xl font-bold">{t("org.title")}</h1>
          <p className="text-sm">{t("org.how")}</p>
          <p className="text-sm text-muted">{t("org.effect")}</p>
        </header>
        {drops.error ? (
          <p role="alert" className="text-sm text-danger">
            {errorText(drops.error)}
          </p>
        ) : null}
        <OrgChart
          workspaceId={workspaceId}
          forest={forest}
          selected={selected}
          onSelect={setSelected}
          onMove={drops.onMove}
        />
        {open ? null : (
          <ChangeHistory workspaceId={workspaceId} changes={changes} />
        )}
      </div>
      {open && openHierarchy ? (
        <AgentPanel
          // A drop changes the chief: the panel starts again from it.
          key={`${open.id} ${openHierarchy.reportsTo}`}
          workspaceId={workspaceId}
          member={open}
          hierarchy={openHierarchy}
          members={members}
          changes={changes.filter(
            (change) =>
              change.chiefMemberId === open.id ||
              change.agentId === open.agentId,
          )}
        />
      ) : null}
    </div>
  );
}
