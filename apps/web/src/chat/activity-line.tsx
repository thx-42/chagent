import type { Run, SidebarMember } from "@chagent/shared";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { Button } from "../ui/button.tsx";

export type ActiveAgent = { name: string; phase: "thinking" | "writing" };

/** Human sentence shown above the composer while agents work. */
export function activityText(agents: readonly ActiveAgent[]): string {
  if (agents.length === 0) return "";
  if (agents.length === 1) {
    const [agent] = agents;
    if (agent === undefined) return "";
    return agent.phase === "thinking"
      ? `${agent.name} réfléchit…`
      : `${agent.name} est en train d’écrire…`;
  }
  if (agents.length >= 3) {
    const [first, second] = agents;
    if (first === undefined || second === undefined) return "";
    const others = agents.length - 2;
    return `${first.name}, ${second.name} et ${others} ${
      others > 1 ? "autres" : "autre"
    } sont actifs…`;
  }
  const parts = agents.map((agent) =>
    agent.phase === "thinking"
      ? `${agent.name} réfléchit`
      : `${agent.name} écrit`,
  );
  return `${parts.join(" · ")}…`;
}

function nameOf(member: SidebarMember | undefined, fallback: string): string {
  return member?.displayName ?? fallback;
}

/** A task paused until the human allows an action or answers. */
function WaitingLine({
  runs,
  members,
  onCancel,
}: {
  runs: readonly Run[];
  members: readonly SidebarMember[];
  onCancel: (runId: string) => Promise<void>;
}) {
  const names = runs.map((run) =>
    nameOf(
      members.find((member) => member.id === run.agentMemberId),
      "Un agent",
    ),
  );
  return (
    <div className="flex min-h-6 flex-none items-center gap-2 bg-surface px-4 text-xs text-warn">
      <span className="min-w-0 truncate">
        {names.join(", ")} {runs.length > 1 ? "attendent" : "attend"} ta réponse
      </span>
      <Button
        variant="ghost"
        className="ml-auto min-h-0 px-2 py-0 text-xs text-danger"
        onClick={() => {
          for (const run of runs) void onCancel(run.id);
        }}
      >
        Arrêter la tâche
      </Button>
    </div>
  );
}

export function ActivityLine({
  runs,
  members,
  onCancel,
}: {
  runs: readonly Run[];
  members: readonly SidebarMember[];
  onCancel: (runId: string) => Promise<void>;
}) {
  const active = runs.filter((run) => run.status === "running");
  const waiting = runs.filter((run) => run.status === "waiting");
  if (active.length === 0) {
    return waiting.length === 0 ? null : (
      <WaitingLine runs={waiting} members={members} onCancel={onCancel} />
    );
  }

  const byId = new Map(members.map((member) => [member.id, member]));
  const agents: ActiveAgent[] = active.map((run) => ({
    name: nameOf(byId.get(run.agentMemberId), "Un agent"),
    phase: run.text.length === 0 ? "thinking" : "writing",
  }));

  return (
    <div className="flex min-h-6 flex-none items-center gap-2 bg-surface px-4 text-xs text-muted">
      <span className="flex flex-none -space-x-1" aria-hidden="true">
        {active.map((run) => {
          const member = byId.get(run.agentMemberId);
          return (
            <CatAvatar
              key={run.id}
              seed={member?.handle ?? run.agentMemberId}
              kind="agent"
              size={16}
              writing={run.text.length > 0}
              {...(member?.appearance === undefined
                ? {}
                : { appearance: member.appearance })}
            />
          );
        })}
      </span>
      <span className="min-w-0 truncate">{activityText(agents)}</span>
      <span className="flex flex-none items-center gap-0.5" aria-hidden="true">
        <i className="size-[3px] animate-pulse rounded-full bg-muted" />
        <i className="size-[3px] animate-pulse rounded-full bg-muted [animation-delay:150ms]" />
        <i className="size-[3px] animate-pulse rounded-full bg-muted [animation-delay:300ms]" />
      </span>
      <Button
        variant="ghost"
        className="ml-auto min-h-0 px-2 py-0 text-xs text-danger"
        onClick={() => {
          for (const run of active) void onCancel(run.id);
        }}
      >
        Arrêter
      </Button>
    </div>
  );
}
