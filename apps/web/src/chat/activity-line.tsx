import {
  computerToolNames,
  type Run,
  type SidebarMember,
} from "@chagent/shared";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { Button } from "../ui/button.tsx";

export type ActiveAgent = {
  name: string;
  /** "writing", the tool being used, or null when thinking. */
  doing: string | null;
};

const phrases: Record<string, string> = {
  writing: "est en train d’écrire",
  show_ui: "est en train de peaufiner une interface",
  show_html: "est en train de créer une page",
  ask_user: "est en train de préparer une question",
  ask_choices: "est en train de préparer une question",
  propose_profile: "est en train de préparer une proposition",
};

function phrase(doing: string | null): string {
  if (doing === null) return "est en train de réfléchir";
  if ((computerToolNames as readonly string[]).includes(doing)) {
    return `est en train d’utiliser l’ordinateur (${doing})`;
  }
  return phrases[doing] ?? `est en train d’utiliser l’outil ${doing}`;
}

/** Human sentence shown above the composer while agents work. */
export function activityText(agents: readonly ActiveAgent[]): string {
  const [first, second] = agents;
  if (first === undefined) return "";
  if (agents.length >= 3 && second !== undefined) {
    const others = agents.length - 2;
    return `${first.name}, ${second.name} et ${others} ${
      others > 1 ? "autres" : "autre"
    } sont actifs…`;
  }
  const parts = agents.map((agent) => `${agent.name} ${phrase(agent.doing)}`);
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
    doing: run.doing ?? null,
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
              writing={run.doing === "writing"}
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
