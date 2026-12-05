import type { AgentHeader, ToolPermission } from "@chagent/shared";

export type AgentAction =
  | "choices.ask"
  | "profile.propose"
  | "mcp.propose"
  | "ui.show"
  | "user.ask"
  | "skill.read"
  | "skill.install"
  | "skill.publish"
  | "computer.read"
  | "computer.write"
  | "computer.exec"
  | "mcp.call"
  | "task.delegate";

export type Verdict = "allow" | "deny" | "ask";

export type PermissionRequest = {
  actorMemberId: string;
  action: string;
  /** The member the action is about. */
  targetMemberId: string;
  /** The power zone of the acting agent, as its file says. */
  powers?:
    | Pick<AgentHeader, "computer" | "access" | "mcp" | "delegates">
    | undefined;
  /** The server's tool an `mcp.call` is about. */
  mcp?: { server: string; tool: string; readOnly: boolean } | undefined;
  /** The provider a `task.delegate` hands the task to. */
  delegate?: string | undefined;
  /** A human asked for a plan first: nothing may change yet (D-050). */
  planning?: boolean | undefined;
};

/** Actions that change nothing: always allowed on oneself. */
const harmless: readonly string[] = [
  "choices.ask",
  "profile.propose",
  "mcp.propose",
  "ui.show",
  "user.ask",
  "skill.read",
  "computer.read",
] satisfies AgentAction[];

/** Actions that change the agent's computer, or what the workspace shares. */
const changing: readonly string[] = [
  "computer.write",
  "computer.exec",
  "skill.publish",
] satisfies AgentAction[];

/**
 * A tool of a server a human gave to the agent. The human's word on the tool
 * wins; otherwise a tool its server marks read-only runs, and the others follow
 * the agent's access. A plan only lets read-only tools run (D-050).
 */
function mcpVerdict({ powers, mcp, planning }: PermissionRequest): Verdict {
  const grant = powers?.mcp?.find((entry) => entry.server === mcp?.server);
  if (!grant || !mcp) return "deny";
  const chosen: ToolPermission | undefined = Object.hasOwn(
    grant.tools ?? {},
    mcp.tool,
  )
    ? grant.tools?.[mcp.tool]
    : undefined;
  if (chosen === "deny") return "deny";
  if (planning === true && !mcp.readOnly) return "deny";
  if (chosen) return chosen;
  if (mcp.readOnly) return "allow";
  return powers?.access === "ask" ? "ask" : "allow";
}

/**
 * Handing a task to a provider a human ticked, from the agent's computer. What
 * the sub-agent then does is authorized call by call, with the same powers.
 */
function delegateVerdict({
  powers,
  delegate,
  planning,
}: PermissionRequest): Verdict {
  if (powers?.computer !== true || planning === true) return "deny";
  const ticked = powers.delegates?.some((entry) => entry.provider === delegate);
  return ticked ? "allow" : "deny";
}

/**
 * The single permission check: every action of an agent goes through here.
 * An agent acts only on itself. Its computer, if it has one, is open to it in
 * full access, or asks a human first when the agent is set to "ask". All the
 * rest is refused.
 */
export function authorize(request: PermissionRequest): Verdict {
  if (request.actorMemberId !== request.targetMemberId) return "deny";
  const { action, powers } = request;
  const computerAction = action.startsWith("computer.");
  if (computerAction && powers?.computer !== true) return "deny";
  if (action === "mcp.call") return mcpVerdict(request);
  if (action === "task.delegate") return delegateVerdict(request);
  // Copying a shared skill's files runs nothing: only a plan forbids it.
  if (action === "skill.install") {
    return powers?.computer === true && request.planning !== true
      ? "allow"
      : "deny";
  }
  if (harmless.includes(action)) return "allow";
  if (!changing.includes(action)) return "deny";
  if (request.planning === true) return "deny";
  return powers?.access === "ask" ? "ask" : "allow";
}
