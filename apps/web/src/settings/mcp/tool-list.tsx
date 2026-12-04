import { type McpServerStatus, toolPermissionSchema } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import {
  type AccessAgent,
  permissionOf,
  withPermission,
} from "./access-grants.ts";
import type { useSetMcpAccess } from "./queries.ts";

/** One server's tools for one agent, each with what happens when it is used. */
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
  const set = (tool: string, value: string) =>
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
      <ul className="max-h-96 overflow-auto text-sm">
        {server.tools.map((tool) => (
          <li
            key={tool.name}
            className="flex items-center justify-between gap-3 border-t border-line py-2"
          >
            <span className="min-w-0">
              <code className="font-mono text-xs break-all">{tool.name}</code>
              <span className="line-clamp-1 text-xs text-muted">
                {tool.description}
              </span>
            </span>
            <select
              value={permissionOf(agent, server.name, tool)}
              disabled={save.isPending}
              aria-label={t("access.permissionOf", { tool: tool.name })}
              onChange={(event) => set(tool.name, event.target.value)}
              className="min-h-[var(--touch)] flex-none rounded-sm border border-line bg-sunken px-2"
            >
              {toolPermissionSchema.options.map((option) => (
                <option key={option} value={option}>
                  {t(`access.permissions.${option}`)}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </section>
  );
}
