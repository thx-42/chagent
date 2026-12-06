import type { AgentSummary } from "@chagent/shared";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type MouseEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { useOpenDm } from "../dms/queries.ts";
import { ApiError } from "../lib/api.ts";
import { ModelLabel } from "../models/model-label.tsx";
import { useMe } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { AgentProfilePanel } from "./agent-profile-panel.tsx";
import { type Availability, filterAgents } from "./filter.ts";
import { useAgents } from "./queries.ts";

const availabilityOptions = [
  { value: "all", label: "list.filters.all" },
  { value: "available", label: "list.filters.available" },
  { value: "busy", label: "list.filters.busy" },
] as const;

function AgentCard({
  agent,
  workspaceName,
  selected,
  onSelect,
  onSendDm,
  pending,
}: {
  agent: AgentSummary;
  workspaceName: string;
  selected: boolean;
  onSelect: (agent: AgentSummary) => void;
  onSendDm: (agent: AgentSummary) => void;
  pending: boolean;
}) {
  const { t } = useTranslation("agents");
  function selectOrFollow(event: MouseEvent<HTMLAnchorElement>) {
    if (!window.matchMedia("(min-width: 768px)").matches) return;
    event.preventDefault();
    onSelect(agent);
  }

  return (
    <li>
      <div
        className={`flex h-full items-center gap-3 rounded-md border bg-surface p-4 ${
          selected ? "border-accent" : "border-line"
        }`}
      >
        <Link
          to="/agents/$agentId"
          params={{ agentId: agent.id }}
          onClick={selectOrFollow}
          aria-current={selected ? "true" : undefined}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-sm hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <CatAvatar
            seed={agent.handle}
            kind="agent"
            appearance={agent.appearance}
            size={48}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{agent.name}</span>
            <span className="block truncate font-mono text-xs text-muted">
              @{agent.handle}
            </span>
            <span className="mt-1 block truncate text-xs text-muted">
              {agent.personal ? t("list.personal") : workspaceName}
            </span>
            <span className="mt-1 flex items-center gap-1 text-xs text-muted">
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${
                  agent.busy ? "bg-warn" : "bg-ok"
                }`}
              />
              {agent.busy ? t("list.busy") : t("list.available")}
            </span>
          </span>
          <ModelLabel
            model={agent.model}
            className="flex-none text-xs text-muted"
          />
        </Link>
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => onSendDm(agent)}
        >
          {t("list.dm")}
        </Button>
      </div>
    </li>
  );
}

function NewAgentLinks({
  workspaces,
}: {
  workspaces: { id: string; name: string }[];
}) {
  const { t } = useTranslation("agents");
  return workspaces.map((workspace) => (
    <Link
      key={workspace.id}
      to="/welcome/$workspaceId/agent"
      params={{ workspaceId: workspace.id }}
      className="inline-flex min-h-[var(--touch)] items-center rounded-md border border-line bg-surface px-3 text-sm font-semibold hover:bg-sunken"
    >
      {workspaces.length > 1
        ? t("list.newIn", { workspace: workspace.name })
        : t("list.new")}
    </Link>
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
      className="flex flex-wrap gap-2"
    >
      {availabilityOptions.map((option) => (
        <Button
          key={option.value}
          variant={value === option.value ? "primary" : "secondary"}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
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

function AgentResults({
  pending,
  failed,
  total,
  visible,
  workspaceName,
  selectedId,
  onSelect,
  onSendDm,
  dmPending,
}: {
  pending: boolean;
  failed: boolean;
  total: number;
  visible: AgentSummary[];
  workspaceName: Map<string, string>;
  selectedId: string | undefined;
  onSelect: (agent: AgentSummary) => void;
  onSendDm: (agent: AgentSummary) => void;
  dmPending: boolean;
}) {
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
    <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2">
      {visible.map((agent) => (
        <AgentCard
          key={agent.id}
          agent={agent}
          workspaceName={
            workspaceName.get(agent.workspaceId) ?? agent.workspaceId
          }
          selected={agent.id === selectedId}
          onSelect={onSelect}
          onSendDm={onSendDm}
          pending={dmPending}
        />
      ))}
    </ul>
  );
}

export function AgentsPage() {
  const { t } = useTranslation(["agents", "common"]);
  const agents = useAgents();
  const me = useMe();
  const [query, setQuery] = useState("");
  const [availability, setAvailability] = useState<Availability>("all");
  const [selectedId, setSelectedId] = useState<string>();
  const { error, pending, sendDm } = useSendAgentDm();
  const workspaceName = new Map(
    (me.data?.workspaces ?? []).map((workspace) => [
      workspace.id,
      workspace.name,
    ]),
  );
  const visible = filterAgents(agents.data?.agents ?? [], query, availability);
  const selectedAgent = agents.data?.agents.find(
    (agent) => agent.id === selectedId,
  );
  const selectedWorkspaceName =
    selectedAgent === undefined
      ? ""
      : (workspaceName.get(selectedAgent.workspaceId) ??
        selectedAgent.workspaceId);
  return (
    <section className="flex flex-1 flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-bold">{t("list.title")}</h1>
        <NewAgentLinks workspaces={me.data?.workspaces ?? []} />
      </header>
      <div className="flex flex-1 flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_18rem] md:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Input
            type="search"
            value={query}
            placeholder={t("list.search")}
            aria-label={t("list.search")}
            onChange={(event) => setQuery(event.target.value)}
          />
          <AvailabilityFilters
            value={availability}
            onChange={setAvailability}
          />
          {error === undefined ? null : (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <AgentResults
            pending={agents.isPending}
            failed={agents.isError}
            total={agents.data?.agents.length ?? 0}
            visible={visible}
            workspaceName={workspaceName}
            selectedId={selectedId}
            onSelect={(selected) => setSelectedId(selected.id)}
            onSendDm={(selected) => void sendDm(selected)}
            dmPending={pending}
          />
        </div>
        <AgentProfilePanel
          agent={selectedAgent}
          workspaceName={selectedWorkspaceName}
          pending={pending}
          onSendDm={(selected) => void sendDm(selected)}
        />
      </div>
    </section>
  );
}
