export type AgentAction = "choices.ask" | "profile.propose";

export type Verdict = "allow" | "deny" | "ask";

export type PermissionRequest = {
  actorMemberId: string;
  action: string;
  /** The member the action is about. */
  targetMemberId: string;
};

const harmless: readonly string[] = [
  "choices.ask",
  "profile.propose",
] satisfies AgentAction[];

/**
 * The single permission check: every action of an agent goes through here.
 * For now an agent may only show choices and propose its own identity, neither
 * of which changes anything. All the rest is refused.
 */
export function authorize(request: PermissionRequest): Verdict {
  const own = request.actorMemberId === request.targetMemberId;
  return own && harmless.includes(request.action) ? "allow" : "deny";
}
