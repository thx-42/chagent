import { useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { useMe } from "../../onboarding/queries.ts";
import { errorText } from "../errors.ts";
import { AddServer } from "./add-server.tsx";
import { ConnectedServers } from "./connected-servers.tsx";

/** What the authorization page's return said. */
function Outcome() {
  const { t } = useTranslation("mcp");
  const { result, server = "" } = useSearch({ from: "/app/settings" });
  if (!result) return null;
  return (
    <p
      role="status"
      className={cn(
        "card p-3 text-sm",
        result === "connected" ? "text-ok" : "text-danger",
      )}
    >
      {t(`page.${result}`, { server })}
    </p>
  );
}

/** "MCP": for each workspace, its servers and who may use them. */
export function McpPage() {
  const { t } = useTranslation("mcp");
  const me = useMe();
  const workspaces = me.data?.workspaces ?? [];
  return (
    <div className="flex flex-col gap-7">
      <Outcome />
      {me.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(me.error)}
        </p>
      ) : null}
      {workspaces.map((workspace) => (
        <div key={workspace.id} className="flex flex-col gap-7">
          <h2 className="h1 px-1">
            {workspaces.length > 1
              ? t("page.titleNamed", { name: workspace.name })
              : t("page.title")}
          </h2>
          <ConnectedServers workspaceId={workspace.id} />
          <AddServer workspaceId={workspace.id} />
        </div>
      ))}
    </div>
  );
}
