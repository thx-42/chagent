import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardTitle } from "../../ui/card.tsx";
import { errorText } from "../errors.ts";
import { AccessMatrix, type Selection } from "./access-matrix.tsx";
import { useMcpAccess, useMcpServers, useSetMcpAccess } from "./queries.ts";
import { ToolList } from "./tool-list.tsx";

/** The mockup's "Accès par agent", with the tools allowed to each one. */
export function AccessCard({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("mcp");
  const agents = useMcpAccess(workspaceId);
  const servers = useMcpServers(workspaceId);
  const save = useSetMcpAccess(workspaceId);
  const [selected, setSelected] = useState<Selection>();
  const error = agents.error ?? save.error;
  const agent = agents.data?.find((a) => a.memberId === selected?.memberId);
  const server = servers.data?.find((s) => s.name === selected?.server);
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>{t("access.title")}</CardTitle>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(error)}
        </p>
      ) : null}
      {agents.data?.length && servers.data?.length ? (
        <AccessMatrix
          agents={agents.data}
          servers={servers.data}
          selected={selected}
          onSelect={setSelected}
          save={save}
        />
      ) : (
        <p className="text-sm text-muted">{t("access.empty")}</p>
      )}
      {agent && server ? (
        <ToolList agent={agent} server={server} save={save} />
      ) : null}
    </Card>
  );
}
