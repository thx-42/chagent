import { useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { useMe } from "../../onboarding/queries.ts";
import { errorText } from "../errors.ts";
import { AccessCard } from "./access-card.tsx";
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
        "rounded-sm border border-line p-3 text-sm",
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
    <div className="flex flex-col gap-8">
      <Outcome />
      {me.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(me.error)}
        </p>
      ) : null}
      {workspaces.map((workspace) => (
        <section key={workspace.id} className="flex flex-col gap-4">
          <h2 className="text-xl font-semibold">
            {workspaces.length > 1
              ? t("page.titleNamed", { name: workspace.name })
              : t("page.title")}
          </h2>
          <ConnectedServers workspaceId={workspace.id} />
          <AddServer workspaceId={workspace.id} />
          <AccessCard workspaceId={workspace.id} />
        </section>
      ))}
      <p className="text-sm text-muted">{t("page.notice")}</p>
    </div>
  );
}
