import type { AgentMcp } from "@chagent/shared";
import { and, asc, eq } from "drizzle-orm";
import { readAgentFile, writeAgentFile } from "../agents/agent-store.ts";
import type { Database } from "../db/database.ts";
import { agent, member } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { listServers } from "./store.ts";

/** The browser server shipped in the computer image: ticked by default. */
export const browserServer = "browser";

export function workspaceAgents(db: Database, workspaceId: string) {
  return db
    .select({ memberId: member.id, agentId: agent.id, path: agent.filePath })
    .from(member)
    .innerJoin(agent, eq(agent.id, member.agentId))
    .where(and(eq(member.workspaceId, workspaceId)))
    .orderBy(asc(agent.id))
    .all();
}

/** The agents of a workspace with what their files say of MCP. */
export async function agentAccess(db: Database, workspaceId: string) {
  return Promise.all(
    workspaceAgents(db, workspaceId).map(async (row) => {
      const { header } = await readAgentFile(row.path);
      return {
        memberId: row.memberId,
        agentId: row.agentId,
        handle: header.handle,
        name: header.name,
        appearance: header.appearance,
        computer: header.computer === true,
        access: header.access ?? ("full" as const),
        mcp: header.mcp ?? [],
      };
    }),
  );
}

async function writeGrants(path: string, mcp: AgentMcp[]) {
  const file = await readAgentFile(path);
  const { mcp: _previous, ...header } = file.header;
  await writeAgentFile(path, {
    ...file,
    header: { ...header, ...(mcp.length > 0 && { mcp }) },
  });
}

/** A human sets the servers of an agent: a change to its power zone. */
export async function setGrants(
  db: Database,
  input: { workspaceId: string; memberId: string; mcp: AgentMcp[] },
): Promise<void> {
  const found = workspaceAgents(db, input.workspaceId).find(
    (row) => row.memberId === input.memberId,
  );
  if (!found) throw new AppError("NOT_FOUND", "agents:errors.agentNotFound");
  const known = new Set(
    listServers(db, input.workspaceId).map((server) => server.name),
  );
  const unique = new Map(
    input.mcp
      .filter((grant) => known.has(grant.server))
      .map((grant) => [grant.server, grant]),
  );
  await writeGrants(found.path, [...unique.values()]);
}

/** Adds the browser to an agent's file, if its workspace has that server. */
export async function grantBrowser(
  db: Database,
  workspaceId: string,
  path: string,
): Promise<void> {
  const exists = listServers(db, workspaceId).some(
    (server) => server.name === browserServer,
  );
  if (!exists) return;
  const { header } = await readAgentFile(path);
  const granted = header.mcp ?? [];
  if (granted.some((grant) => grant.server === browserServer)) return;
  await writeGrants(path, [...granted, { server: browserServer }]);
}

/** The browser was just added: every agent with a computer gets it. */
export async function grantBrowserToAll(
  db: Database,
  workspaceId: string,
): Promise<void> {
  for (const row of workspaceAgents(db, workspaceId)) {
    const { header } = await readAgentFile(row.path);
    if (header.computer === true) await grantBrowser(db, workspaceId, row.path);
  }
}
