import type { AgentSummary } from "@chagent/shared";
import { useAgents } from "../agents/queries.ts";
import { useMe } from "../onboarding/queries.ts";
import { DmRow } from "./dm-row.tsx";
import { DmThreadLinks } from "./dm-threads.tsx";
import { useDms } from "./queries.ts";

function agentMap(agents: readonly AgentSummary[]): Map<string, AgentSummary> {
  return new Map(agents.map((agent) => [agent.id, agent]));
}

export function MessagesPage() {
  const dms = useDms();
  const agents = useAgents();
  const me = useMe();
  const byId = agentMap(agents.data?.agents ?? []);
  const workspaceName = new Map(
    (me.data?.workspaces ?? []).map((workspace) => [
      workspace.id,
      workspace.name,
    ]),
  );

  return (
    <section className="flex flex-1 flex-col gap-4 p-4">
      <h1 className="text-xl font-bold">Messages privés</h1>
      {dms.isPending ? (
        <p className="text-sm text-muted">Chargement…</p>
      ) : dms.isError ? (
        <p role="alert" className="text-sm text-danger">
          Les messages privés n’ont pas pu être chargés.
        </p>
      ) : dms.data.dms.length === 0 ? (
        <p className="text-sm text-muted">
          Aucun message privé pour l’instant. Ouvrez la fiche d’un agent pour
          lui écrire.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {dms.data.dms.map((dm) => {
            const workspaceLabel = workspaceName.get(dm.workspaceId);
            return (
              <li key={dm.channelId}>
                <DmRow
                  dm={dm}
                  agent={byId.get(dm.agentId)}
                  {...(workspaceLabel === undefined
                    ? {}
                    : { workspaceName: workspaceLabel })}
                />
                <DmThreadLinks dm={dm} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
