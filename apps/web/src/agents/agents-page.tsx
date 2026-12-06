import type { AgentSummary } from "@chagent/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { useNewAgent } from "../birth/new-agent.tsx";
import { useDms, useOpenDm } from "../dms/queries.ts";
import { ApiError } from "../lib/api.ts";
import { useMe } from "../onboarding/queries.ts";
import { useAgentStatuses } from "../presence/queries.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { sideHeadingClass, wovenClass } from "../ui/woven.ts";
import { ActivityPanel } from "./activity-panel.tsx";
import { AgentCard, type CardProps } from "./agent-card.tsx";
import { AgentProfilePanel } from "./agent-profile-panel.tsx";
import { type Availability, filterAgents } from "./filter.ts";
import { useAgents } from "./queries.ts";

const availabilityOptions = [
  { value: "all", label: "list.filters.all" },
  { value: "available", label: "list.filters.available" },
  { value: "busy", label: "list.filters.busy" },
] as const;

function NewAgentLinks({
  workspaces,
}: {
  workspaces: { id: string; name: string }[];
}) {
  const { t } = useTranslation("agents");
  const newAgent = useNewAgent();
  return workspaces.map((workspace) => (
    <Button key={workspace.id} onClick={() => newAgent(workspace.id)}>
      {workspaces.length > 1
        ? t("list.newIn", { workspace: workspace.name })
        : t("list.new")}
    </Button>
  ));
}

function AvailabilityFilters({
  value,
  onChange,
}: {
  value: Availability;
  onChange: (value: Availability) => void;
}) {
  const { t } = useTranslation("agents");
  return (
    // biome-ignore lint/a11y/useSemanticElements: these filter buttons are not a form fieldset.
    <div
      role="group"
      aria-label={t("list.filterLabel")}
      className="flex flex-wrap gap-1"
    >
      {availabilityOptions.map((option) => (
        <Button
          key={option.value}
          variant={value === option.value ? "secondary" : "ghost"}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={
            value === option.value ? "border-accent bg-accent-soft" : ""
          }
        >
          {t(option.label)}
        </Button>
      ))}
    </div>
  );
}

function useSendAgentDm() {
  const { t } = useTranslation("agents");
  const [error, setError] = useState<string>();
  const openDm = useOpenDm();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function sendDm(agent: AgentSummary) {
    setError(undefined);
    try {
      const result = await openDm.mutateAsync(agent.id);
      await queryClient.invalidateQueries({ queryKey: ["dms"] });
      await navigate({
        to: "/w/$workspaceId/t/$threadId",
        params: { workspaceId: agent.workspaceId, threadId: result.threadId },
      });
    } catch (failure) {
      setError(
        failure instanceof ApiError ? failure.message : t("list.dmError"),
      );
    }
  }

  return { error, pending: openDm.isPending, sendDm };
}

type Results = {
  pending: boolean;
  failed: boolean;
  total: number;
  visible: AgentSummary[];
  card: (agent: AgentSummary) => Omit<CardProps, "agent">;
};

function AgentResults({ pending, failed, total, visible, card }: Results) {
  const { t } = useTranslation(["agents", "common"]);
  if (pending) {
    return <p className="text-sm text-muted">{t("common:loading")}</p>;
  }
  if (failed) {
    return (
      <p role="alert" className="text-sm text-danger">
        {t("list.loadError")}
      </p>
    );
  }
  if (total === 0) {
    return <p className="text-sm text-muted">{t("list.empty")}</p>;
  }
  if (visible.length === 0) {
    return <p className="text-sm text-muted">{t("list.noMatch")}</p>;
  }
  return (
    <section className="flex flex-col gap-3">
      <h2 className={sideHeadingClass}>
        {t("list.count", { count: visible.length })}
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
        {visible.map((agent) => (
          <AgentCard key={agent.id} agent={agent} {...card(agent)} />
        ))}
      </ul>
    </section>
  );
}

/** The woven top of the home: how many are here, and how to add one. */
function Banner({ online }: { online: number }) {
  const { t } = useTranslation("agents");
  const workspaces = useMe().data?.workspaces ?? [];
  return (
    <header
      className={`${wovenClass} flex flex-none flex-wrap items-center gap-4 border-b border-line px-6 py-5`}
    >
      <CatAvatar seed="chagent" kind="human" size={56} />
      <div className="mr-auto">
        <h1 className="text-2xl font-bold">{t("list.title")}</h1>
        <p className="text-sm">{t("list.online", { count: online })}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <NewAgentLinks workspaces={workspaces} />
      </div>
    </header>
  );
}

/** The home behind the logo: every agent, and what is going on among them. */
export function AgentsPage() {
  const { t } = useTranslation("agents");
  const agents = useAgents();
  const dms = useDms().data?.dms ?? [];
  const statuses = useAgentStatuses();
  const workspaces = useMe().data?.workspaces ?? [];
  const [query, setQuery] = useState("");
  const [availability, setAvailability] = useState<Availability>("all");
  const [selectedId, setSelectedId] = useState<string>();
  const { error, pending, sendDm } = useSendAgentDm();
  const nameOf = (id: string) =>
    workspaces.find((workspace) => workspace.id === id)?.name ?? "";
  const all = agents.data?.agents ?? [];
  const selected = all.find((agent) => agent.id === selectedId);
  const send = (agent: AgentSummary) => void sendDm(agent);
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <Banner
        online={all.filter((a) => statuses?.[a.id] !== "offline").length}
      />
      <div className="min-h-0 flex-1 overflow-auto md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:overflow-hidden">
        <div className="flex min-w-0 flex-col gap-4 p-4 md:overflow-auto md:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <AvailabilityFilters
              value={availability}
              onChange={setAvailability}
            />
            <Input
              type="search"
              value={query}
              placeholder={t("list.search")}
              aria-label={t("list.search")}
              onChange={(event) => setQuery(event.target.value)}
              className="min-w-48 flex-1"
            />
          </div>
          {error === undefined ? null : (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <AgentResults
            pending={agents.isPending}
            failed={agents.isError}
            total={all.length}
            visible={filterAgents(all, query, availability)}
            card={(agent) => ({
              status: statuses?.[agent.id],
              workspaceName: nameOf(agent.workspaceId),
              selected: agent.id === selectedId,
              onSelect: (chosen) => setSelectedId(chosen.id),
              onSendDm: send,
              pending,
            })}
          />
        </div>
        <aside className="hidden min-h-0 flex-col gap-4 overflow-auto border-l border-line bg-bg p-4 md:flex">
          {selected === undefined ? (
            <ActivityPanel
              agents={all}
              dms={dms}
              statuses={statuses}
              onSendDm={send}
            />
          ) : (
            <AgentProfilePanel
              agent={selected}
              workspaceName={nameOf(selected.workspaceId)}
              pending={pending}
              onSendDm={send}
              onClose={() => setSelectedId(undefined)}
            />
          )}
        </aside>
      </div>
    </section>
  );
}
