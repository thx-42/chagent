import { useTranslation } from "react-i18next";
import { CatAvatar } from "../../avatar/cat-avatar.tsx";
import { cn } from "../../lib/cn.ts";
import type { AccessAgent } from "./access-grants.ts";

type Props = {
  /** The server these ticks give, named in each box's label. */
  server: string;
  agents: AccessAgent[];
  /** A local server runs in a computer: an agent without one cannot hold it. */
  local: boolean;
  given: (agent: AccessAgent) => boolean;
  onToggle: (agent: AccessAgent) => void;
  disabled?: boolean;
};

/** Who may use a server: one chip per agent, ticked in one click. */
export function AgentChips(props: Props) {
  const { t } = useTranslation("mcp");
  const { server, agents, local, given, onToggle, disabled } = props;
  const blocked = agents.some((agent) => local && !agent.computer);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        {agents.map((agent) => {
          const on = given(agent);
          const impossible = local && !agent.computer && !on;
          return (
            <label
              key={agent.memberId}
              className={cn(
                "flex min-h-[var(--touch)] items-center gap-2 rounded-full border px-3 text-sm",
                on ? "border-accent bg-accent-soft" : "border-line",
                impossible && "opacity-50",
              )}
            >
              <input
                type="checkbox"
                checked={on}
                disabled={disabled || impossible}
                aria-label={t("access.give", { agent: agent.name, server })}
                onChange={() => onToggle(agent)}
              />
              <CatAvatar
                seed={agent.handle}
                kind="agent"
                appearance={agent.appearance}
                size={20}
                still
              />
              {agent.name}
            </label>
          );
        })}
      </div>
      {blocked ? (
        <p className="text-xs text-muted">{t("access.needsComputer")}</p>
      ) : null}
    </div>
  );
}
