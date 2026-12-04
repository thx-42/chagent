import type { AgentHeader } from "@chagent/shared";

export type AgentAction =
  | "choices.ask"
  | "profile.propose"
  | "ui.show"
  | "user.ask"
  | "skill.read"
  | "computer.read"
  | "computer.write"
  | "computer.exec";

export type Verdict = "allow" | "deny" | "ask";

export type PermissionRequest = {
  actorMemberId: string;
  action: string;
  /** The member the action is about. */
  targetMemberId: string;
  /** The power zone of the acting agent, as its file says. */
  powers?: Pick<AgentHeader, "computer" | "access"> | undefined;
  /** A human asked for a plan first: nothing may change yet (D-050). */
  planning?: boolean | undefined;
};

/** Actions that change nothing: always allowed on oneself. */
const harmless: readonly string[] = [
  "choices.ask",
  "profile.propose",
  "ui.show",
  "user.ask",
  "skill.read",
  "computer.read",
] satisfies AgentAction[];

/** Actions that change the agent's computer. */
const changing: readonly string[] = [
  "computer.write",
  "computer.exec",
] satisfies AgentAction[];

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
  if (harmless.includes(action)) return "allow";
  if (!changing.includes(action)) return "deny";
  if (request.planning === true) return "deny";
  return powers?.access === "ask" ? "ask" : "allow";
}
