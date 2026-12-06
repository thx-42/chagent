import type { AgentSummary, MemberStatus } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import type { MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { ModelLabel } from "../models/model-label.tsx";
import { useStatusLabel, WithStatus } from "../presence/status-dot.tsx";
import { Button } from "../ui/button.tsx";

/** A band in the colour of the agent's own coat, dithered like the headers. */
export function CoatBand({ hue }: { hue: number }) {
  return (
    <div
      aria-hidden="true"
      className="h-16 flex-none"
      style={{
        background: `linear-gradient(135deg, oklch(0.62 0.14 ${hue}), oklch(0.42 0.1 ${hue + 50}))`,
      }}
    />
  );
}

export type CardProps = {
  agent: AgentSummary;
  status: MemberStatus | undefined;
  workspaceName: string;
  selected: boolean;
  onSelect: (agent: AgentSummary) => void;
  onSendDm: (agent: AgentSummary) => void;
  pending: boolean;
};

function Who({ agent, status, workspaceName }: CardProps) {
  const { t } = useTranslation("agents");
  const label = useStatusLabel();
  const fallback = agent.busy ? t("list.busy") : t("list.available");
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-1 px-4 pb-3">
      <span className="-mt-8 self-start rounded-md border-4 border-surface bg-sunken p-1">
        <WithStatus status={status}>
          <CatAvatar
            seed={agent.handle}
            kind="agent"
            appearance={agent.appearance}
            size={56}
          />
        </WithStatus>
      </span>
      <span className="truncate text-lg font-bold">{agent.name}</span>
      <span className="truncate font-mono text-xs text-muted">
        @{agent.handle} · {status === undefined ? fallback : label(status)}
      </span>
      {agent.title === "" ? null : (
        <span className="truncate text-sm font-medium text-accent">
          {agent.title}
        </span>
      )}
      <span className="line-clamp-2 min-h-10 text-sm text-muted">
        {agent.description}
      </span>
      <span className="flex items-center justify-between gap-2 text-xs text-muted">
        <span className="truncate">
          {agent.personal ? t("list.personal") : workspaceName}
        </span>
        <ModelLabel model={agent.model} className="flex-none" />
      </span>
    </span>
  );
}

/** One agent's card: a click shows who it is, the button writes to it. */
export function AgentCard(props: CardProps) {
  const { t } = useTranslation("agents");
  const { agent, selected, onSelect, onSendDm, pending } = props;
  function selectOrFollow(event: MouseEvent<HTMLAnchorElement>) {
    if (!window.matchMedia("(min-width: 768px)").matches) return;
    event.preventDefault();
    onSelect(agent);
  }
  return (
    <li
      className={cn(
        "flex flex-col overflow-hidden rounded-md border bg-surface transition-transform duration-[var(--dur-fast)] hover:-translate-y-0.5 hover:border-accent motion-reduce:transform-none",
        selected ? "border-accent" : "border-line",
      )}
    >
      <Link
        to="/agents/$agentId"
        params={{ agentId: agent.id }}
        onClick={selectOrFollow}
        aria-current={selected ? "true" : undefined}
        className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <CoatBand hue={agent.appearance.hue} />
        <Who {...props} />
      </Link>
      <div className="flex border-t border-line p-2">
        <Button
          variant="secondary"
          className="flex-1"
          disabled={pending}
          onClick={() => onSendDm(agent)}
        >
          {t("list.dm")}
        </Button>
      </div>
    </li>
  );
}
