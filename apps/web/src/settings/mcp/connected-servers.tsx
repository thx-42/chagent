import { useTranslation } from "react-i18next";
import { errorText } from "../errors.ts";
import { Section } from "../section.tsx";
import { useMcpAccess, useMcpServers } from "./queries.ts";
import { ServerCard } from "./server-card.tsx";

/** "Serveurs connectés": each server with its agents, side by side. */
export function ConnectedServers({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation(["mcp", "common"]);
  const servers = useMcpServers(workspaceId);
  const access = useMcpAccess(workspaceId);
  const error = servers.error ?? access.error;
  return (
    <Section title={t("servers.title")}>
      <div className="flex flex-col gap-1">
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {errorText(error)}
          </p>
        ) : null}
        {servers.isPending ? (
          <p className="text-sm text-ink-3">{t("common:loading")}</p>
        ) : null}
        {servers.data?.length === 0 ? (
          <p className="text-sm text-ink-3">{t("servers.empty")}</p>
        ) : null}
      </div>
      <div className="flex flex-col gap-3">
        {servers.data?.map((server) => (
          <ServerCard
            key={server.id}
            workspaceId={workspaceId}
            server={server}
            agents={access.data ?? []}
          />
        ))}
      </div>
    </Section>
  );
}
