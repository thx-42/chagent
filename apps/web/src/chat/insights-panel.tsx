import {
  type AgentUsage,
  agentUsageSchema,
  type SidebarMember,
  type ThreadState,
  type TokenTotals,
  threadStatsSchema,
} from "@chagent/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { QuotaBar } from "../settings/quota-bar.tsx";
import { useSubscriptionStatus } from "../settings/subscription-queries.ts";

export type Insight = "usage" | "stats";

const count = new Intl.NumberFormat("fr-FR");

function tokens(totals: TokenTotals): string {
  return `${count.format(totals.inputTokens)} jetons lus, ${count.format(totals.outputTokens)} écrits, ${totals.runs} tours`;
}

function duration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return `${Math.round(ms / 1000)} s`;
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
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
  const stats = useQuery({
    queryKey: ["stats", threadId],
    queryFn: () =>
      api(
        `/api/threads/${encodeURIComponent(threadId)}/stats`,
        threadStatsSchema,
      ),
  });
  if (stats.error) return <p className="text-danger">{stats.error.message}</p>;
  if (!stats.data) return <p className="text-muted">Calcul…</p>;
  const data = stats.data;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
      <dt className="text-muted">Messages</dt>
      <dd>
        {data.messages} ({data.humanMessages} humains, {data.agentMessages}{" "}
        d’agents)
      </dd>
      <dt className="text-muted">Modèles</dt>
      <dd>{tokens(data.totals)}</dd>
      <dt className="text-muted">Outils</dt>
      <dd>{data.toolCalls} appels</dd>
      <dt className="text-muted">Travail</dt>
      <dd>{duration(data.workMs)}</dd>
    </dl>
  );
}

function Quotas({ usage }: { usage: AgentUsage }) {
  const providerId =
    usage.subscription && usage.providerId !== null
      ? usage.providerId
      : undefined;
  const status = useSubscriptionStatus(providerId);
  if (providerId === undefined) return null;
  const data = status.data;
  if (data?.state !== "connected" || data.quotas === null) {
    return (
      <p className="text-xs text-muted">
        Cet abonnement n’indique pas ses quotas.
      </p>
    );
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
          <p>Aujourd’hui : {tokens(usage.data.today)}</p>
          <p>7 jours : {tokens(usage.data.week)}</p>
          <Quotas usage={usage.data} />
        </>
      ) : (
        <p className="text-muted">Calcul…</p>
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
  const title = insight === "stats" ? "Chiffres du fil" : "Consommation";
  return (
    <section
      aria-label={title}
      className="mx-4 mb-2 flex flex-col gap-3 rounded-sm border border-line bg-surface p-3 text-sm"
    >
      <header className="flex items-baseline gap-2">
        <h2 className="font-semibold">{title}</h2>
        <span className="mr-auto text-xs text-muted">vu par toi seul</span>
        <button
          type="button"
          aria-label="Fermer"
          className="min-h-[var(--touch)] min-w-[var(--touch)] text-muted hover:text-ink"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      {insight === "stats" ? (
        <Stats threadId={threadId} />
      ) : agents.length === 0 ? (
        <p className="text-muted">Aucun agent n’a encore travaillé ici.</p>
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
