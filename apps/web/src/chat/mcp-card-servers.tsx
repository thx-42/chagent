import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { errorText } from "../settings/errors.ts";
import { useConnectServer, useMcpServers } from "../settings/mcp/queries.ts";
import { stateTones } from "../settings/mcp/server-card.tsx";
import { Button } from "../ui/button.tsx";

/** Where each server of an accepted card stands, and its sign-in if due. */
export function McpCardServers({
  workspaceId,
  messageId,
  names,
}: {
  workspaceId: string;
  messageId: string;
  names: string[];
}) {
  const { t } = useTranslation("mcp");
  const servers = useMcpServers(workspaceId);
  const connect = useConnectServer(workspaceId, messageId);
  const shown = servers.data?.filter((server) => names.includes(server.name));
  return (
    <div className="flex flex-col gap-2">
      <p role="status" className="text-sm font-semibold text-ok">
        {t("card.added")}
      </p>
      {shown?.length === 0 ? (
        <p className="t3 text-sm">{t("card.removed")}</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {shown?.map((server) => (
          <li
            key={server.id}
            className="flex flex-wrap items-center gap-3 text-sm"
          >
            <strong>{server.title}</strong>
            <span className={cn(stateTones[server.state])}>
              {t(`servers.states.${server.state}`)}
            </span>
            {server.tools.length > 0 ? (
              <span className="t3">
                {t("servers.toolCount", { count: server.tools.length })}
              </span>
            ) : null}
            {server.state === "connect" ? (
              <Button
                variant="accent"
                size="sm"
                disabled={connect.isPending}
                onClick={() => connect.mutate(server.name)}
              >
                {t("servers.connect")}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {servers.error || connect.error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(servers.error ?? connect.error)}
        </p>
      ) : null}
    </div>
  );
}
