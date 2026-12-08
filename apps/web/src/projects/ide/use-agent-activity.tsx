import type { AgentEdit, SidebarMember } from "@chagent/shared";
import { useEffect, useMemo, useState } from "react";
import { useSidebar } from "../../app-views/queries.ts";
import { useAgentEdits } from "../agent-queries.ts";
import { agentClass, agentColor, anyRecent } from "./agent-edits-model.ts";

/** What the IDE knows of the agents at work: their writes, and who they are by member id. */
export type AgentActivity = {
  edits: AgentEdit[];
  members: ReadonlyMap<string, SidebarMember>;
  /** Some agent wrote in the last two minutes. */
  busy: boolean;
};

const empty: AgentEdit[] = [];

/** A clock that ticks while something recent may expire, so that marks fade on time. */
export function useNow(active: boolean, everyMs = 5000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [active, everyMs]);
  return now;
}

/** Polls the agents' writes while the project runs and the window is visible. */
export function useAgentActivity(
  workspaceId: string,
  projectId: string,
  running: boolean,
): AgentActivity {
  const edits = useAgentEdits(workspaceId, projectId, running).data?.edits;
  const list = edits ?? empty;
  const sidebar = useSidebar(workspaceId).data?.members;
  const members = useMemo(
    () => new Map((sidebar ?? []).map((member) => [member.id, member])),
    [sidebar],
  );
  // Ticks only while a write is recent: the last tick drops the "busy" dot.
  const now = useNow(anyRecent(list, Date.now()));
  return { edits: list, members, busy: running && anyRecent(list, now) };
}

/**
 * Monaco draws its marks with class names only: each agent's colour is a
 * small set of rules, written here once for the whole IDE.
 */
export function AgentMarkStyles({
  members,
}: {
  members: ReadonlyMap<string, SidebarMember>;
}) {
  const rules = [...members.values()]
    .filter((member) => member.kind === "agent")
    .map((member) => {
      const name = `.${agentClass(member.id)}`;
      const color = agentColor(member.appearance);
      return [
        `${name}.agent-line{background:color-mix(in srgb,${color} 8%,transparent)}`,
        `${name}.agent-gutter{box-shadow:inset 2px 0 0 ${color}}`,
        `${name}.agent-label{background:${color};color:var(--bg);border-radius:4px;padding:0 6px;margin-left:10px;font:600 11px var(--font-text)}`,
      ].join("");
    })
    .join("");
  return <style>{rules}</style>;
}
