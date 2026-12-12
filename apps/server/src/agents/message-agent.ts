import { handleSchema, type Locale } from "@felis/shared";
import { and, desc, eq, or } from "drizzle-orm";
import { z } from "zod";
import { postMessage } from "../chat/post-message.ts";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { channel, member, message, thread } from "../db/schema.ts";
import { type TextKey, translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { reachOf } from "../org/org-store.ts";
import { authorize } from "../permissions/authorize.ts";
import { memberByHandle } from "../proactive/nodes/member-lookup.ts";
import { runOutcome } from "../runs/outcome.ts";
import type { Peers } from "../runs/peers.ts";
import { mayAnswer, requesterOf } from "./personal-guard.ts";

/** Messages between agents in a row, without a human, before it stops. */
export const maxExchanges = 10;

export function messageAgentInputFor(locale: Locale) {
  return z.object({
    to: handleSchema.describe(translate(locale, "runs:tools.messageAgentTo")),
    text: z
      .string()
      .trim()
      .min(1)
      .max(8000)
      .describe(translate(locale, "runs:tools.messageAgentText")),
  });
}

type Where = {
  db: Database;
  workspaceId: string;
  agentMemberId: string;
  /** The run that sends it: its requester stays behind the message. */
  runId: string;
  peers?: Peers | undefined;
};
type Answer = { text: string; failed: boolean };

/** The main thread the two agents share, opened by the first message. */
function pairThread(
  db: Database,
  input: { workspaceId: string; from: string; to: string },
): string {
  const { workspaceId, from, to } = input;
  const found = db
    .select({ id: thread.id })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .where(
      and(
        eq(channel.workspaceId, workspaceId),
        eq(channel.kind, "dm"),
        eq(thread.isMain, true),
        or(
          and(
            eq(channel.principalAgentMemberId, to),
            eq(channel.dmMemberId, from),
          ),
          and(
            eq(channel.principalAgentMemberId, from),
            eq(channel.dmMemberId, to),
          ),
        ),
      ),
    )
    .get();
  if (found) return found.id;
  const channelId = newId();
  const threadId = newId();
  db.transaction((tx) => {
    tx.insert(channel)
      .values({
        id: channelId,
        workspaceId,
        kind: "dm",
        principalAgentMemberId: to,
        dmMemberId: from,
      })
      .run();
    tx.insert(thread)
      .values({
        id: threadId,
        channelId,
        title: translate(
          workspaceLocale(db, workspaceId),
          "chat:threads.dmTitle",
        ),
        isMain: true,
        createdByMemberId: from,
        createdAt: new Date(),
      })
      .run();
  });
  return threadId;
}

/** Agents' messages since the last human one, newest first. */
export function exchangesInRow(db: Database, threadId: string): number {
  const rows = db
    .select({ human: member.userId })
    .from(message)
    .innerJoin(member, eq(member.id, message.authorMemberId))
    .where(and(eq(message.threadId, threadId), eq(message.hidden, false)))
    .orderBy(desc(message.createdAt), desc(message.id))
    .limit(maxExchanges + 1)
    .all();
  const human = rows.findIndex((row) => row.human !== null);
  return human === -1 ? rows.length : human;
}

const fail = (locale: Locale, key: TextKey, params = {}): Answer => ({
  text: translate(locale, key, params),
  failed: true,
});

/**
 * Writes to another agent in the conversation the two share, runs it there,
 * and answers with its reply (D-082).
 */
export async function messageAgentTool(
  where: Where,
  input: unknown,
): Promise<Answer> {
  const { db, workspaceId, agentMemberId } = where;
  const locale = workspaceLocale(db, workspaceId);
  const { to, text } = messageAgentInputFor(locale).parse(input);
  if (!where.peers) return fail(locale, "runs:model.refusedByRule");
  const target = memberByHandle(db, workspaceId, to, "agent");
  if (target.id === agentMemberId) {
    return fail(locale, "runs:model.peers.self");
  }
  const verdict = authorize({
    actorMemberId: agentMemberId,
    targetMemberId: target.id,
    action: "agent.message",
    reach: reachOf(db, agentMemberId),
  });
  if (verdict !== "allow") {
    return fail(locale, "runs:model.peers.outOfReach", { handle: to });
  }
  // Whoever asked the sender is who asks the target: an agent is no way round.
  const requester = requesterOf(db, where.runId);
  if (!mayAnswer(db, target.id, requester)) {
    return fail(locale, "runs:model.peers.ownerOnly", { handle: to });
  }
  const threadId = pairThread(db, {
    workspaceId,
    from: agentMemberId,
    to: target.id,
  });
  if (where.peers.busy(threadId)) {
    return fail(locale, "runs:model.peers.busy", { handle: to });
  }
  if (exchangesInRow(db, threadId) >= maxExchanges) {
    return fail(locale, "runs:model.peers.tooMany", { max: maxExchanges });
  }
  postMessage(db, { threadId, authorMemberId: agentMemberId, bodyMd: text });
  const done = runOutcome(
    db,
    await where.peers.work(threadId, target.id, requester),
  );
  if (done.status === "waiting") {
    return {
      text: translate(locale, "runs:model.peers.waiting", { handle: to }),
      failed: false,
    };
  }
  if (done.status !== "done") {
    return fail(locale, "runs:model.peers.failed", {
      handle: to,
      error: done.error ?? done.status ?? "",
    });
  }
  return {
    text: translate(locale, "runs:model.peers.reply", {
      handle: to,
      reply: done.reply || translate(locale, "runs:model.peers.empty"),
    }),
    failed: false,
  };
}
