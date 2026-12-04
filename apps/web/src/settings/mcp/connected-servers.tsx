import type { McpAccessList, McpServerStatus } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../../avatar/cat-avatar.tsx";
import { cn } from "../../lib/cn.ts";
import { Button } from "../../ui/button.tsx";
import { Card, CardTitle } from "../../ui/card.tsx";
import { errorText } from "../errors.ts";
import {
  useCheckServer,
  useConnectServer,
  useMcpAccess,
  useMcpServers,
  useRemoveServer,
} from "./queries.ts";

type Agent = McpAccessList["agents"][number];

const tones: Record<McpServerStatus["state"], string> = {
  connected: "text-ok",
  connect: "text-warn",
  error: "text-danger",
  unchecked: "text-muted",
};

function usesOauth(server: McpServerStatus): boolean {
  return server.config.kind === "remote" && server.config.oauth !== undefined;
}

function Manage({
  workspaceId,
  server,
}: {
  workspaceId: string;
  server: McpServerStatus;
}) {
  const { t } = useTranslation("mcp");
  const connect = useConnectServer(workspaceId);
  const check = useCheckServer(workspaceId);
  const remove = useRemoveServer(workspaceId);
  const error = connect.error ?? check.error ?? remove.error;
  const question = t("servers.removeConfirm", { server: server.title });
  return (
    <div className="flex flex-col gap-3 bg-sunken p-3">
      <p className="font-mono text-xs break-words">
        {server.tools.map((tool) => tool.name).join(" · ") ||
          t("servers.noTools")}
      </p>
      <div className="flex flex-wrap gap-2">
        {usesOauth(server) ? (
          <Button
            disabled={connect.isPending}
            onClick={() => connect.mutate(server.name)}
          >
            {server.state === "connected"
              ? t("servers.reconnect")
              : t("servers.connect")}
          </Button>
        ) : null}
        <Button
          variant="secondary"
          disabled={check.isPending}
          onClick={() => check.mutate(server.name)}
        >
          {t("servers.check")}
        </Button>
        <Button
          variant="secondary"
          className="text-danger"
          disabled={remove.isPending}
          onClick={() => window.confirm(question) && remove.mutate(server.name)}
        >
          {t("servers.remove")}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(error)}
        </p>
      ) : null}
    </div>
  );
}

function ServerRow({
  workspaceId,
  server,
  agents,
}: {
  workspaceId: string;
  server: McpServerStatus;
  agents: Agent[];
}) {
  const { t } = useTranslation("mcp");
  const [open, setOpen] = useState(false);
  const holders = agents.filter((agent) =>
    agent.mcp.some((grant) => grant.server === server.name),
  );
  const cell = "px-3 py-2 text-left align-middle";
  return (
    <>
      <tr className="border-t border-line">
        <th scope="row" className={cn(cell, "font-semibold")}>
          {server.title}
        </th>
        <td className={cell}>{t(`servers.${server.config.kind}`)}</td>
        <td className={cn(cell, tones[server.state])}>
          {t(`servers.states.${server.state}`)}
        </td>
        <td className={cell}>{server.tools.length || "—"}</td>
        <td className={cell}>
          <span className="flex gap-1">
            {holders.map((agent) => (
              <span key={agent.memberId} title={agent.name}>
                <CatAvatar
                  seed={agent.handle}
                  kind="agent"
                  appearance={agent.appearance}
                  size={24}
                  still
                />
              </span>
            ))}
          </span>
        </td>
        <td className={cell}>
          <Button
            variant="secondary"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {t("servers.manage")}
          </Button>
        </td>
      </tr>
      {open ? (
        <tr>
          <td colSpan={6}>
            <Manage workspaceId={workspaceId} server={server} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

/** The mockup's "Serveurs connectés": one line per server, managed in place. */
export function ConnectedServers({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation(["mcp", "common"]);
  const servers = useMcpServers(workspaceId);
  const access = useMcpAccess(workspaceId);
  const columns = [
    "name",
    "type",
    "state",
    "tools",
    "agents",
    "action",
  ] as const;
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>{t("servers.title")}</CardTitle>
      {servers.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(servers.error)}
        </p>
      ) : null}
      {servers.isPending ? (
        <p className="text-sm text-muted">{t("common:loading")}</p>
      ) : servers.data?.length === 0 ? (
        <p className="text-sm text-muted">{t("servers.empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column} className="px-3 py-1 text-left text-muted">
                    {t(`servers.${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {servers.data?.map((server) => (
                <ServerRow
                  key={server.id}
                  workspaceId={workspaceId}
                  server={server}
                  agents={access.data ?? []}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
