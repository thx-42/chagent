import { rm } from "node:fs/promises";
import { and, eq, inArray, notExists, sql } from "drizzle-orm";
import { isRoom } from "../chat/room-kind.ts";
import { eraseThread } from "../chat/temporary.ts";
import type { Database } from "../db/database.ts";
import {
  agent,
  channel,
  handle,
  member,
  memory,
  message,
  thread,
} from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { RunService } from "../runs/service.ts";
import { readAgentFile } from "./agent-store.ts";
import { loadAgentForUser } from "./create-agent.ts";

/** Its private conversations, and the rooms opened for it where nothing was said. */
function channelsOf(db: Database, memberIds: string[]): string[] {
  const said = db
    .select({ one: sql`1` })
    .from(message)
    .innerJoin(thread, eq(thread.id, message.threadId))
    .where(eq(thread.channelId, channel.id));
  const led = inArray(channel.principalAgentMemberId, memberIds);
  const dms = db
    .select({ id: channel.id })
    .from(channel)
    .where(and(led, eq(channel.kind, "dm")))
    .all();
  const empty = db
    .select({ id: channel.id })
    .from(channel)
    .where(and(led, isRoom(), notExists(said)))
    .all();
  return [...dms, ...empty].map((row) => row.id);
}

/** Erases an agent and everything that only existed because of it. */
function erase(
  db: Database,
  row: { id: string; handle: string },
  memberIds: string[],
  channelIds: string[],
): void {
  db.transaction((tx) => {
    tx.delete(channel).where(inArray(channel.id, channelIds)).run();
    // A room where people spoke stays, without anyone to lead it.
    tx.update(channel)
      .set({ principalAgentMemberId: null })
      .where(inArray(channel.principalAgentMemberId, memberIds))
      .run();
    tx.delete(memory).where(inArray(memory.authorMemberId, memberIds)).run();
    tx.delete(member).where(inArray(member.id, memberIds)).run();
    tx.delete(agent).where(eq(agent.id, row.id)).run();
    tx.delete(handle).where(eq(handle.handle, row.handle)).run();
  });
}

/**
 * Gives up a birth: the agent that has no identity yet leaves no trace. Once
 * born, an agent is retired instead, and keeps its messages.
 */
export async function discardNewborn(
  db: Database,
  runs: RunService,
  userId: string,
  agentId: string,
): Promise<void> {
  const row = loadAgentForUser(db, userId, agentId);
  const file = await readAgentFile(row.filePath);
  if (!file.header.nascent) {
    throw new AppError("ALREADY_BORN", "agents:errors.alreadyBorn");
  }
  const memberIds = db
    .select({ id: member.id })
    .from(member)
    .where(eq(member.agentId, agentId))
    .all()
    .map((entry) => entry.id);
  const channelIds = channelsOf(db, memberIds);
  const threads = db
    .select({ id: thread.id })
    .from(thread)
    .where(inArray(thread.channelId, channelIds))
    .all();
  for (const { id } of threads) await eraseThread(db, runs, id);
  erase(db, row, memberIds, channelIds);
  await rm(row.filePath, { force: true });
}
