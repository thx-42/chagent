import type { AgentSummary } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { useAgents } from "../agents/queries.ts";
import { useMe } from "../onboarding/queries.ts";
import { DmRow } from "./dm-row.tsx";
import { DmThreadLinks } from "./dm-threads.tsx";
import { useDms } from "./queries.ts";

function agentMap(agents: readonly AgentSummary[]): Map<string, AgentSummary> {
  return new Map(agents.map((agent) => [agent.id, agent]));
}

export function MessagesPage() {
  const { t } = useTranslation(["dms", "common"]);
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
      {/* On a computer the column already lists them. */}
      <p className="m-auto hidden text-sm text-muted md:block">
        {t("space.pick")}
      </p>
      <div className="flex flex-col gap-4 md:hidden">
        <h1 className="text-xl font-bold">{t("page.title")}</h1>
        {dms.isPending ? (
          <p className="text-sm text-muted">{t("common:loading")}</p>
        ) : dms.isError ? (
          <p role="alert" className="text-sm text-danger">
            {t("page.loadError")}
          </p>
        ) : dms.data.dms.length === 0 ? (
          <p className="text-sm text-muted">{t("page.empty")}</p>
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
      </div>
    </section>
  );
}
