import { agentChangesSchema } from "@chagent/shared";
import { desc, eq } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { parseAgentFile } from "../agents/agent-file.ts";
import { decideChange, undoChange } from "../agents/chief-changes.ts";
import type { Database } from "../db/database.ts";
import { agentChange } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { requireMember, type SessionEnv } from "./session.ts";

type Row = typeof agentChange.$inferSelect;

function view(row: Row) {
  const { header } = parseAgentFile(row.after ?? row.before ?? "");
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    chiefMemberId: row.chiefMemberId,
    handle: header.handle,
    name: header.name,
    agentId: row.agentId,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
  };
}

function param(context: Context<SessionEnv>, name: string): string {
  const value = context.req.param(name);
  if (!value) throw new AppError("NOT_FOUND", "api:errors.notFound");
  return value;
}

function where(db: Database, dataDir: string, context: Context<SessionEnv>) {
  const workspaceId = param(context, "ws");
  const memberId = requireMember(db, context.var.userId, workspaceId).id;
  return { scope: { db, dataDir, workspaceId }, memberId };
}

/** The org chart's history: what chiefs did or ask, and the human's answers. */
export function agentChangeRoutes(db: Database, dataDir: string) {
  return new Hono<SessionEnv>()
    .get("/workspaces/:ws/agent-changes", (context) => {
      const { scope } = where(db, dataDir, context);
      const rows = db
        .select()
        .from(agentChange)
        .where(eq(agentChange.workspaceId, scope.workspaceId))
        .orderBy(desc(agentChange.createdAt))
        .limit(100)
        .all();
      return context.json(
        agentChangesSchema.parse({ changes: rows.map(view) }),
      );
    })
    .post("/workspaces/:ws/agent-changes/:id/:answer", async (context) => {
      const { scope, memberId } = where(db, dataDir, context);
      const changeId = param(context, "id");
      const answer = param(context, "answer");
      if (answer === "undo") await undoChange(scope, { changeId, memberId });
      else if (answer === "accept" || answer === "decline") {
        await decideChange(scope, {
          changeId,
          memberId,
          accepted: answer === "accept",
        });
      } else throw new AppError("NOT_FOUND", "api:errors.notFound");
      return context.body(null, 204);
    });
}
