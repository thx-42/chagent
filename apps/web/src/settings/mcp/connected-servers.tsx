import { useTranslation } from "react-i18next";
import { Card, CardTitle } from "../../ui/card.tsx";
import { errorText } from "../errors.ts";
import { useMcpAccess, useMcpServers } from "./queries.ts";
import { ServerCard } from "./server-card.tsx";

/** "Serveurs connectés": each server with its agents, side by side. */
export function ConnectedServers({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation(["mcp", "common"]);
  const servers = useMcpServers(workspaceId);
  const access = useMcpAccess(workspaceId);
  const error = servers.error ?? access.error;
  return (
    <section className="flex flex-col gap-3">
      <Card className="flex flex-col gap-1">
        <CardTitle>{t("servers.title")}</CardTitle>
        <p className="text-sm text-muted">{t("servers.help")}</p>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {errorText(error)}
          </p>
        ) : null}
        {servers.isPending ? (
          <p className="text-sm text-muted">{t("common:loading")}</p>
        ) : null}
        {servers.data?.length === 0 ? (
          <p className="text-sm text-muted">{t("servers.empty")}</p>
        ) : null}
      </Card>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {servers.data?.map((server) => (
          <ServerCard
            key={server.id}
            workspaceId={workspaceId}
            server={server}
            agents={access.data ?? []}
          />
        ))}
      </div>
    </section>
  );
}
