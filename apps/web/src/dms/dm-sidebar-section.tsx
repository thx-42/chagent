import type { AgentSummary, Dm } from "@chagent/shared";
import { DmRow } from "./dm-row.tsx";
import { DmThreadLinks } from "./dm-threads.tsx";

/** Private conversations of the active workspace, shown in its sidebar. */
export function DmSidebarSection({
  dms,
  agents,
  workspaceId,
}: {
  dms: readonly Dm[];
  agents: readonly AgentSummary[];
  workspaceId: string;
}) {
  const owned = dms.filter((dm) => dm.workspaceId === workspaceId);
  const byId = new Map(agents.map((agent) => [agent.id, agent]));
  return (
    <section className="mt-4">
      <h3 className="px-2 text-xs font-semibold uppercase tracking-wide text-muted">
        Messages privés
      </h3>
      {owned.length === 0 ? (
        <p className="mt-1 px-2 text-xs text-muted">
          Aucune conversation privée.
        </p>
      ) : (
        <ul className="mt-1 flex flex-col gap-0.5">
          {owned.map((dm) => (
            <li key={dm.channelId}>
              <DmRow dm={dm} agent={byId.get(dm.agentId)} />
              <DmThreadLinks dm={dm} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
