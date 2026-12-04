import type { McpServerStatus } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../../avatar/cat-avatar.tsx";
import { Button } from "../../ui/button.tsx";
import { type AccessAgent, withServer } from "./access-grants.ts";
import type { useSetMcpAccess } from "./queries.ts";

export type Selection = { memberId: string; server: string };

type Props = {
  agents: AccessAgent[];
  servers: McpServerStatus[];
  selected: Selection | undefined;
  onSelect: (selection: Selection | undefined) => void;
  save: ReturnType<typeof useSetMcpAccess>;
};

function Cell({
  agent,
  server,
  selected,
  onSelect,
  save,
}: Omit<Props, "agents" | "servers"> & {
  agent: AccessAgent;
  server: McpServerStatus;
}) {
  const { t } = useTranslation("mcp");
  const given = agent.mcp.some((grant) => grant.server === server.name);
  const names = { agent: agent.name, server: server.title };
  const open =
    selected?.memberId === agent.memberId && selected.server === server.name;
  const here = { memberId: agent.memberId, server: server.name };
  // A local server runs in the agent's computer: without one, no access.
  const impossible = server.config.kind === "local" && !agent.computer;
  return (
    <td className="px-3 py-2">
      <span className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={given}
          disabled={save.isPending || (impossible && !given)}
          title={impossible ? t("access.needsComputer") : undefined}
          aria-label={t("access.give", names)}
          onChange={() => {
            if (given && open) onSelect(undefined);
            save.mutate({
              memberId: agent.memberId,
              mcp: withServer(agent.mcp, server.name, !given),
            });
          }}
        />
        {given ? (
          <Button
            variant={open ? "secondary" : "ghost"}
            aria-expanded={open}
            aria-label={t("access.toolsTitle", names)}
            onClick={() => onSelect(open ? undefined : here)}
          >
            {t("access.tools")}
          </Button>
        ) : null}
      </span>
    </td>
  );
}

/** Agents against servers: tick to give an access. */
export function AccessMatrix(props: Props) {
  const { t } = useTranslation("mcp");
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-muted">
            <th className="px-3 py-1">{t("access.agent")}</th>
            {props.servers.map((server) => (
              <th key={server.id} className="px-3 py-1">
                {server.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {props.agents.map((agent) => (
            <tr key={agent.memberId} className="border-t border-line">
              <th scope="row" className="px-3 py-2 text-left font-semibold">
                <span className="flex items-center gap-2">
                  <CatAvatar
                    seed={agent.handle}
                    kind="agent"
                    appearance={agent.appearance}
                    size={24}
                    still
                  />
                  {agent.name}
                </span>
              </th>
              {props.servers.map((server) => (
                <Cell
                  key={server.id}
                  {...props}
                  agent={agent}
                  server={server}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
