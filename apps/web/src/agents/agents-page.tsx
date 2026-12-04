import { Link } from "@tanstack/react-router";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { useMe } from "../onboarding/queries.ts";
import { Badge } from "../ui/badge.tsx";
import { useAgents } from "./queries.ts";

export function AgentsPage() {
  const agents = useAgents();
  const me = useMe();
  const workspaceName = new Map(
    (me.data?.workspaces ?? []).map((workspace) => [
      workspace.id,
      workspace.name,
    ]),
  );

  return (
    <section className="flex flex-1 flex-col gap-4 p-4">
      <h1 className="text-xl font-bold">Agents</h1>
      {agents.isPending ? (
        <p className="text-sm text-muted">Chargement…</p>
      ) : agents.isError ? (
        <p role="alert" className="text-sm text-danger">
          La liste des agents n’a pas pu être chargée.
        </p>
      ) : agents.data.agents.length === 0 ? (
        <p className="text-sm text-muted">Aucun agent pour l’instant.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {agents.data.agents.map((agent) => (
            <li key={agent.id}>
              <Link
                to="/agents/$agentId"
                params={{ agentId: agent.id }}
                className="flex h-full items-center gap-3 rounded-md border border-line bg-surface p-4 shadow-hard hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <CatAvatar
                  seed={agent.handle}
                  kind="agent"
                  appearance={agent.appearance}
                  size={48}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {agent.name}
                  </span>
                  <span className="block truncate font-mono text-xs text-muted">
                    @{agent.handle}
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted">
                    {workspaceName.get(agent.workspaceId) ?? agent.workspaceId}
                  </span>
                </span>
                <Badge>{agent.model}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
