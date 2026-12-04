import type { AgentSummary } from "@chagent/shared";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { useOpenDm } from "../dms/queries.ts";
import { ApiError } from "../lib/api.ts";
import { ModelLabel } from "../models/model-label.tsx";
import { useMe } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { filterAgents } from "./filter.ts";
import { useAgents } from "./queries.ts";

function AgentCard({
  agent,
  workspaceName,
  onSendDm,
  pending,
}: {
  agent: AgentSummary;
  workspaceName: string;
  onSendDm: (agent: AgentSummary) => void;
  pending: boolean;
}) {
  return (
    <li>
      <div className="flex h-full items-center gap-3 rounded-md border border-line bg-surface p-4">
        <Link
          to="/agents/$agentId"
          params={{ agentId: agent.id }}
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
              {workspaceName}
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
          Message privé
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
  return workspaces.map((workspace) => (
    <Link
      key={workspace.id}
      to="/bienvenue/$workspaceId/agent"
      params={{ workspaceId: workspace.id }}
      className="inline-flex min-h-[var(--touch)] items-center rounded-md border border-line bg-surface px-3 text-sm font-semibold hover:bg-sunken"
    >
      Nouvel agent{workspaces.length > 1 ? ` dans ${workspace.name}` : ""}
    </Link>
  ));
}

export function AgentsPage() {
  const agents = useAgents();
  const me = useMe();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string>();
  const openDm = useOpenDm();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const workspaceName = new Map(
    (me.data?.workspaces ?? []).map((workspace) => [
      workspace.id,
      workspace.name,
    ]),
  );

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
        failure instanceof ApiError
          ? failure.message
          : "Le message privé n’a pas pu être ouvert.",
      );
    }
  }

  const visible = filterAgents(agents.data?.agents ?? [], query);

  return (
    <section className="flex flex-1 flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-bold">Agents</h1>
        <NewAgentLinks workspaces={me.data?.workspaces ?? []} />
      </header>
      <Input
        type="search"
        value={query}
        placeholder="Rechercher un agent"
        aria-label="Rechercher un agent"
        onChange={(event) => setQuery(event.target.value)}
      />
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {agents.isPending ? (
        <p className="text-sm text-muted">Chargement…</p>
      ) : agents.isError ? (
        <p role="alert" className="text-sm text-danger">
          La liste des agents n’a pas pu être chargée.
        </p>
      ) : agents.data.agents.length === 0 ? (
        <p className="text-sm text-muted">Aucun agent pour l’instant.</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted">Aucun agent ne correspond.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {visible.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              workspaceName={
                workspaceName.get(agent.workspaceId) ?? agent.workspaceId
              }
              onSendDm={(selected) => void sendDm(selected)}
              pending={openDm.isPending}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
