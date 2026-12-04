import { type McpServerStatus, toolPermissionSchema } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import {
  type AccessAgent,
  permissionOf,
  withPermission,
} from "./access-grants.ts";
import type { useSetMcpAccess } from "./queries.ts";

/** One server's tools for one agent: on or off, and with which permission. */
export function ToolList({
  agent,
  server,
  save,
}: {
  agent: AccessAgent;
  server: McpServerStatus;
  save: ReturnType<typeof useSetMcpAccess>;
}) {
  const { t } = useTranslation("mcp");
  const title = t("access.toolsTitle", {
    server: server.title,
    agent: agent.name,
  });
  const set = (tool: string, value: unknown) =>
    save.mutate({
      memberId: agent.memberId,
      mcp: withPermission(
        agent.mcp,
        server.name,
        tool,
        toolPermissionSchema.parse(value),
      ),
    });
  if (server.tools.length === 0) {
    return <p className="text-sm text-muted">{t("access.noTools")}</p>;
  }
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <h4 className="text-sm font-semibold">{title}</h4>
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="px-3 py-1">{t("access.tool")}</th>
              <th className="px-3 py-1">{t("access.enabled")}</th>
              <th className="px-3 py-1">{t("access.permission")}</th>
            </tr>
          </thead>
          <tbody>
            {server.tools.map((tool) => {
              const permission = permissionOf(agent, server.name, tool);
              const on = permission !== "deny";
              return (
                <tr key={tool.name} className="border-t border-line">
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    <code className="font-mono text-xs">{tool.name}</code>
                    <p className="line-clamp-1 text-xs text-muted">
                      {tool.description}
                    </p>
                  </th>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={save.isPending}
                      aria-label={t("access.enable", { tool: tool.name })}
                      onChange={() => set(tool.name, on ? "deny" : "ask")}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={permission}
                      disabled={save.isPending}
                      aria-label={t("access.permissionOf", { tool: tool.name })}
                      onChange={(event) => set(tool.name, event.target.value)}
                      className="min-h-[var(--touch)] rounded-sm border border-line bg-sunken px-2"
                    >
                      {toolPermissionSchema.options.map((option) => (
                        <option key={option} value={option}>
                          {t(`access.permissions.${option}`)}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
