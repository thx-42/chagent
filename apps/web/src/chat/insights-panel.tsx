import {
  type AgentUsage,
  agentUsageSchema,
  type SidebarMember,
  type ThreadState,
  type TokenTotals,
  threadStatsSchema,
} from "@chagent/shared";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { currentLocale, i18n } from "../i18n/i18n.ts";
import { api } from "../lib/api.ts";
import { QuotaBar } from "../settings/quota-bar.tsx";
import { useSubscriptionStatus } from "../settings/subscription-queries.ts";

export type Insight = "usage" | "stats";

function formatNumber(value: number): string {
  return new Intl.NumberFormat(currentLocale()).format(value);
}

function tokens(totals: TokenTotals): string {
  return i18n.t("chat:insights.tokens", {
    input: formatNumber(totals.inputTokens),
    output: formatNumber(totals.outputTokens),
    runs: formatNumber(totals.runs),
  });
}

function duration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) {
    return i18n.t("chat:insights.durationSeconds", {
      value: formatNumber(Math.round(ms / 1000)),
    });
  }
  if (minutes < 60) {
    return i18n.t("chat:insights.durationMinutes", {
      value: formatNumber(minutes),
    });
  }
  return i18n.t("chat:insights.durationHours", {
    hours: formatNumber(Math.floor(minutes / 60)),
    minutes: formatNumber(minutes % 60),
  });
}

/** The agents of the thread: those who wrote or worked in it. */
export function threadAgents(
  state: ThreadState,
  members: readonly SidebarMember[],
): SidebarMember[] {
  const ids = new Set([
    ...state.runs.map((run) => run.agentMemberId),
    ...state.messages.map((message) => message.authorMemberId),
  ]);
  return members.filter(
    (member) => member.kind === "agent" && ids.has(member.id),
  );
}

function Stats({ threadId }: { threadId: string }) {
  const { t } = useTranslation("chat");
  const stats = useQuery({
    queryKey: ["stats", threadId],
    queryFn: () =>
      api(
        `/api/threads/${encodeURIComponent(threadId)}/stats`,
        threadStatsSchema,
      ),
  });
  if (stats.error) return <p className="text-danger">{stats.error.message}</p>;
  if (!stats.data)
    return <p className="text-muted">{t("insights.calculating")}</p>;
  const data = stats.data;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
      <dt className="text-muted">{t("insights.stats.messages")}</dt>
      <dd>
        {t("insights.stats.messageCount", {
          messages: formatNumber(data.messages),
          humans: formatNumber(data.humanMessages),
          agents: formatNumber(data.agentMessages),
        })}
      </dd>
      <dt className="text-muted">{t("insights.stats.models")}</dt>
      <dd>{tokens(data.totals)}</dd>
      <dt className="text-muted">{t("insights.stats.tools")}</dt>
      <dd>
        {t("insights.stats.toolCalls", {
          calls: formatNumber(data.toolCalls),
        })}
      </dd>
      <dt className="text-muted">{t("insights.stats.work")}</dt>
      <dd>{duration(data.workMs)}</dd>
    </dl>
  );
}

function Quotas({ usage }: { usage: AgentUsage }) {
  const { t } = useTranslation("chat");
  const providerId =
    usage.subscription && usage.providerId !== null
      ? usage.providerId
      : undefined;
  const status = useSubscriptionStatus(providerId);
  if (providerId === undefined) return null;
  const data = status.data;
  if (data?.state !== "connected" || data.quotas === null) {
    return <p className="text-xs text-muted">{t("insights.quotasMissing")}</p>;
  }
  const { primary, secondary } = data.quotas;
  return (
    <div className="flex flex-col gap-2">
      {primary ? <QuotaBar window={primary} /> : null}
      {secondary ? <QuotaBar window={secondary} /> : null}
    </div>
  );
}

function Usage({ agent }: { agent: SidebarMember }) {
  const { t } = useTranslation("chat");
  const agentId = agent.agentId ?? "";
  const usage = useQuery({
    queryKey: ["usage", agentId],
    enabled: agentId !== "",
    queryFn: () =>
      api(`/api/agents/${encodeURIComponent(agentId)}/usage`, agentUsageSchema),
  });
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">{agent.displayName}</h3>
      {usage.error ? (
        <p className="text-danger">{usage.error.message}</p>
      ) : usage.data ? (
        <>
          <p className="text-muted">
            {usage.data.providerName} · {usage.data.model}
          </p>
          <p>{t("insights.today", { tokens: tokens(usage.data.today) })}</p>
          <p>{t("insights.week", { tokens: tokens(usage.data.week) })}</p>
          <Quotas usage={usage.data} />
        </>
      ) : (
        <p className="text-muted">{t("insights.calculating")}</p>
      )}
    </section>
  );
}

/** `/usage` and `/stats`: answered by chagent, seen by the asker only. */
export function InsightsPanel({
  insight,
  threadId,
  agents,
  onClose,
}: {
  insight: Insight;
  threadId: string;
  agents: SidebarMember[];
  onClose: () => void;
}) {
  const { t } = useTranslation("chat");
  const title =
    insight === "stats" ? t("insights.statsTitle") : t("insights.usageTitle");
  return (
    <section
      aria-label={title}
      className="mx-4 mb-2 flex flex-col gap-3 rounded-sm border border-line bg-surface p-3 text-sm"
    >
      <header className="flex items-baseline gap-2">
        <h2 className="font-semibold">{title}</h2>
        <span className="mr-auto text-xs text-muted">
          {t("insights.seenByYou")}
        </span>
        <button
          type="button"
          aria-label={t("insights.close")}
          className="min-h-[var(--touch)] min-w-[var(--touch)] text-muted hover:text-ink"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      {insight === "stats" ? (
        <Stats threadId={threadId} />
      ) : agents.length === 0 ? (
        <p className="text-muted">{t("insights.noAgent")}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {agents.map((agent) => (
            <Usage key={agent.id} agent={agent} />
          ))}
        </div>
      )}
    </section>
  );
}
