import type { AgentHeader } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { readAgentFile } from "../agents/agent-store.ts";
import type { Database } from "../db/database.ts";
import { agent, member } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { Leases } from "./leases.ts";

/**
 * The computers an agent may use, among the workspace's (D-107). A file that
 * names none, written before they could be chosen, allows them all.
 */
export function allowedComputers(
  header: Pick<AgentHeader, "computer" | "computers">,
  all: readonly string[],
): string[] {
  if (header.computer !== true) return [];
  const { computers } = header;
  return computers ? all.filter((id) => computers.includes(id)) : [...all];
}

/** The same, read from the member's agent file. */
async function computersOfAgent(
  db: Database,
  agentMemberId: string,
  all: readonly string[],
): Promise<string[]> {
  const row = db
    .select({ path: agent.filePath })
    .from(member)
    .innerJoin(agent, eq(agent.id, member.agentId))
    .where(eq(member.id, agentMemberId))
    .get();
  // A member without an agent file has nothing that narrows its choice.
  if (!row) return [...all];
  return allowedComputers((await readAgentFile(row.path)).header, all);
}

/** The agent's turn on one of the computers it may use. */
export async function takeAllowed(
  db: Database,
  leases: Leases,
  input: {
    workspaceId: string;
    agentMemberId: string;
    all: readonly string[];
    /** Throws when the turn ended while the agent's file was read. */
    assertStillWanted(): void;
  },
): Promise<string> {
  const { workspaceId, agentMemberId, all } = input;
  const allowed = await computersOfAgent(db, agentMemberId, all);
  input.assertStillWanted();
  if (allowed.length === 0) throw noneAllowed();
  // An agent allowed them all may also take one added while it waits.
  return leases.acquire(
    workspaceId,
    agentMemberId,
    allowed.length === all.length ? undefined : allowed,
  );
}

export function noneAllowed(): AppError {
  return new AppError("NO_COMPUTER", "computers:errors.noneAllowed");
}
