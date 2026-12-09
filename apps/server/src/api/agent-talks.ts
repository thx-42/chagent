import { agentTalksSchema } from "@chagent/shared";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { Hono } from "hono";
import { exchangesInRow, maxExchanges } from "../agents/message-agent.ts";
import type { Database } from "../db/database.ts";
import { agent, channel, member, message, thread } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { requireMember, type SessionEnv } from "./session.ts";

const other = alias(member, "other");

function lastMessage(db: Database, threadId: string) {
  const row = db
    .select({ bodyMd: message.bodyMd, createdAt: message.createdAt })
    .from(message)
    .where(and(eq(message.threadId, threadId), eq(message.hidden, false)))
    .orderBy(desc(message.createdAt), desc(message.id))
    .get();
  return row
    ? {
        bodyMd: row.bodyMd.slice(0, 280),
        createdAt: row.createdAt.toISOString(),
      }
    : null;
}

/** The conversations two agents of the workspace hold, newest first. */
export function agentTalks(db: Database, workspaceId: string) {
  const rows = db
    .select({
      threadId: thread.id,
      first: channel.principalAgentMemberId,
      second: channel.dmMemberId,
    })
    .from(channel)
    .innerJoin(
      thread,
      and(eq(thread.channelId, channel.id), eq(thread.isMain, true)),
    )
    .innerJoin(other, eq(other.id, channel.dmMemberId))
    .where(
      and(
        eq(channel.workspaceId, workspaceId),
        eq(channel.kind, "dm"),
        isNotNull(other.agentId),
      ),
    )
    .all();
  const ids = rows.flatMap((row) => [row.first ?? "", row.second ?? ""]);
  const handles = new Map(
    db
      .select({ id: member.id, handle: agent.handle })
      .from(member)
      .innerJoin(agent, eq(agent.id, member.agentId))
      .where(inArray(member.id, ids))
      .all()
      .map((row) => [row.id, row.handle]),
  );
  const talks = rows.map((row) => ({
    threadId: row.threadId,
    agents: [row.first ?? "", row.second ?? ""].map((memberId) => ({
      memberId,
      handle: handles.get(memberId) ?? "",
    })),
    lastMessage: lastMessage(db, row.threadId),
    exchanges: exchangesInRow(db, row.threadId),
    maxExchanges,
  }));
  return talks.sort((a, b) =>
    (b.lastMessage?.createdAt ?? "").localeCompare(
      a.lastMessage?.createdAt ?? "",
    ),
  );
}

export function agentTalkRoutes(db: Database) {
  return new Hono<SessionEnv>().get(
    "/workspaces/:ws/agent-talks",
    (context) => {
      const workspaceId = context.req.param("ws");
      if (!workspaceId) throw new AppError("NOT_FOUND", "api:errors.notFound");
      requireMember(db, context.var.userId, workspaceId);
      return context.json(
        agentTalksSchema.parse({ talks: agentTalks(db, workspaceId) }),
      );
    },
  );
}
