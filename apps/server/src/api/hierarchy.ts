import {
  type AgentFile,
  type AgentHierarchy,
  agentHierarchySchema,
} from "@chagent/shared";
import { and, eq, or } from "drizzle-orm";
import { Hono } from "hono";
import { readAgentFile, writeAgentFile } from "../agents/agent-store.ts";
import type { Database } from "../db/database.ts";
import { agent, handle, member, workspace } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import {
  removeSchedules,
  setHeartbeatSchedule,
} from "../proactive/scheduler.ts";
import { agentOf } from "./computer.ts";
import type { SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

/** Who a handle is in the workspace: a human, an agent (with its file), or nobody. */
function whoIs(db: Database, workspaceId: string, name: string) {
  return (
    db
      .select({ userId: member.userId, filePath: agent.filePath })
      .from(handle)
      .innerJoin(
        member,
        or(
          eq(member.agentId, handle.agentId),
          eq(member.userId, handle.userId),
        ),
      )
      // A visitor has no chain here: its file speaks of its home.
      .leftJoin(
        agent,
        and(eq(agent.id, member.agentId), eq(agent.workspaceId, workspaceId)),
      )
      .where(and(eq(handle.handle, name), eq(member.workspaceId, workspaceId)))
      .get()
  );
}

const refuse = (
  key: "hierarchyUnknown" | "hierarchyLoop" | "hierarchyNotHuman",
  name: string,
) =>
  new AppError("INVALID_REQUEST", `api:errors.${key}`, {
    params: { handle: name },
  });

/** The chain above must exist and never lead back to the agent itself. */
async function checkChain(
  db: Database,
  workspaceId: string,
  self: string,
  boss: string,
) {
  let next: string | undefined = boss;
  for (let depth = 0; next && depth < 32; depth += 1) {
    if (next === self) throw refuse("hierarchyLoop", boss);
    const found = whoIs(db, workspaceId, next);
    if (!found) throw refuse("hierarchyUnknown", next);
    next = found.filePath
      ? (await readAgentFile(found.filePath)).header.reportsTo
      : undefined;
  }
}

function view(file: AgentFile): AgentHierarchy {
  const { reportsTo, directLine, heartbeat, manageReports } = file.header;
  return {
    reportsTo: reportsTo ?? null,
    directLine: directLine ?? null,
    heartbeat: heartbeat ?? null,
    manageReports: manageReports ?? null,
  };
}

function withHierarchy(file: AgentFile, input: AgentHierarchy): AgentFile {
  const {
    reportsTo: _r,
    directLine: _d,
    heartbeat: _h,
    manageReports: _m,
    ...rest
  } = file.header;
  return {
    ...file,
    header: {
      ...rest,
      ...(input.reportsTo && { reportsTo: input.reportsTo }),
      ...(input.directLine && { directLine: input.directLine }),
      ...(input.heartbeat && { heartbeat: input.heartbeat }),
      ...(input.manageReports && { manageReports: input.manageReports }),
    },
  };
}

function followHeartbeat(
  db: Database,
  target: { workspaceId: string; memberId: string },
  heartbeat: AgentHierarchy["heartbeat"],
) {
  removeSchedules(db, { kind: "heartbeat", refId: target.memberId });
  if (!heartbeat) return;
  const timezone =
    db
      .select({ timezone: workspace.timezone })
      .from(workspace)
      .where(eq(workspace.id, target.workspaceId))
      .get()?.timezone ?? "UTC";
  setHeartbeatSchedule(db, {
    workspaceId: target.workspaceId,
    agentMemberId: target.memberId,
    heartbeat,
    timezone,
    now: new Date(),
  });
}

/** A human sets where an agent stands: its chief, direct line, rhythm, reports. */
export function hierarchyRoutes(db: Database) {
  return new Hono<SessionEnv>()
    .get("/agents/:id/hierarchy", async (context) => {
      const target = agentOf(db, context.var.userId, context.req.param("id"));
      return context.json(view(await readAgentFile(target.filePath)));
    })
    .put(
      "/agents/:id/hierarchy",
      jsonBody(agentHierarchySchema),
      async (context) => {
        const target = agentOf(db, context.var.userId, context.req.param("id"));
        const input = context.req.valid("json");
        const file = await readAgentFile(target.filePath);
        if (input.reportsTo) {
          await checkChain(
            db,
            target.workspaceId,
            file.header.handle,
            input.reportsTo,
          );
        }
        if (
          input.directLine &&
          !whoIs(db, target.workspaceId, input.directLine)?.userId
        ) {
          throw refuse("hierarchyNotHuman", input.directLine);
        }
        const next = withHierarchy(file, input);
        await writeAgentFile(target.filePath, next);
        followHeartbeat(db, target, input.heartbeat);
        return context.json(view(next));
      },
    );
}
