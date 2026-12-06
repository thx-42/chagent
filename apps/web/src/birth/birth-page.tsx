import { useNavigate, useParams } from "@tanstack/react-router";
import { useAgents } from "../agents/queries.ts";
import { markArrival } from "../onboarding/arrival.ts";
import { BirthRoom } from "./birth-room.tsx";

/** The birth on a page of its own: the first agent, and small screens. */
export function BirthPage() {
  const params = useParams({ strict: false });
  const workspaceId = params.workspaceId ?? "";
  const threadId = params.threadId ?? "";
  const agents = useAgents().data?.agents ?? [];
  const navigate = useNavigate();
  const home = { to: "/w/$workspaceId", params: { workspaceId } } as const;

  function arrive() {
    if (agents.length <= 1) markArrival(localStorage);
    void navigate(home);
  }

  /** Without any agent left, back to choosing what will make one think. */
  function leave() {
    const others = agents.some((entry) => entry.workspaceId === workspaceId);
    void navigate(
      others && agents.length > 1
        ? home
        : { to: "/welcome/$workspaceId/agent", params: { workspaceId } },
    );
  }

  return (
    <main className="flex h-dvh flex-col bg-bg text-ink">
      <BirthRoom
        workspaceId={workspaceId}
        threadId={threadId}
        onBorn={arrive}
        onDiscarded={leave}
      />
    </main>
  );
}
