import type { WorkflowNode } from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import { seatOf } from "../../agents/seat.ts";
import { allowedIn } from "../../chat/access.ts";
import { openDm } from "../../chat/dms.ts";
import { postMessage } from "../../chat/post-message.ts";
import type { Database } from "../../db/database.ts";
import { channel, thread } from "../../db/schema.ts";
import { AppError } from "../../errors.ts";
import { authorize } from "../../permissions/authorize.ts";
import type { NodeOutcome, NodeRun } from "../workflow-run.ts";
import { memberByHandle } from "./member-lookup.ts";

type MessageNode = Extract<WorkflowNode, { type: "message" }>;

export type MessageNodeDeps = {
  db: Database;
  /** Tells the browsers of the workspace something changed. */
  notify: (workspaceId: string) => void;
  onPosted?: ((threadId: string, agentMemberId: string) => void) | undefined;
};

/** The main thread of the destination, opening the private one if needed. */
function destinationThread(
  db: Database,
  workspaceId: string,
  node: MessageNode,
  agentId: string,
  visiting: boolean,
): string {
  const { destination } = node.config;
  if (destination.kind === "dm") {
    const human = memberByHandle(db, workspaceId, destination.human, "human");
    if (!human.userId)
      throw new AppError("NOT_FOUND", "runs:errors.nodeNoConversation");
    // A visitor's private conversation is at home: nothing is carried there.
    if (visiting) {
      throw new AppError("FORBIDDEN", "runs:errors.nodeVisitorDm");
    }
    return openDm(db, human.userId, agentId).threadId;
  }
  const row = db
    .select({ id: thread.id })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .where(
      and(
        eq(channel.id, destination.roomId),
        eq(channel.workspaceId, workspaceId),
        eq(channel.kind, "room"),
        eq(thread.isMain, true),
      ),
    )
    .get();
  if (!row) {
    throw new AppError("NOT_FOUND", "runs:errors.nodeNoRoom", {
      params: { room: destination.roomId },
    });
  }
  return row.id;
}

/** Posts the text as the agent, in a private conversation or a room. */
export async function runMessageNode(
  deps: MessageNodeDeps,
  run: NodeRun<MessageNode>,
): Promise<NodeOutcome> {
  const { db } = deps;
  const { config } = run.node;
  const agent = memberByHandle(db, run.workspaceId, config.agent, "agent");
  if (!agent.agentId) {
    throw new AppError("NOT_FOUND", "runs:errors.nodeNoMember", {
      params: { handle: config.agent },
    });
  }
  const verdict = authorize({
    actorMemberId: agent.id,
    targetMemberId: agent.id,
    action: "message.post",
  });
  const threadId = destinationThread(
    db,
    run.workspaceId,
    run.node,
    agent.agentId,
    seatOf(db, agent.id)?.away ?? false,
  );
  if (verdict !== "allow" || allowedIn(db, threadId, [agent.id]).length === 0) {
    throw new AppError("FORBIDDEN", "runs:errors.nodeNotInRoom", {
      params: { agent: config.agent },
    });
  }
  const text = run.fill(config.text).trim();
  if (!text) return { status: "stop", output: {} };
  const posted = postMessage(db, {
    threadId,
    authorMemberId: agent.id,
    bodyMd: text,
  });
  deps.notify(run.workspaceId);
  deps.onPosted?.(threadId, agent.id);
  return {
    status: "done",
    output: { message_id: posted.id, thread_id: threadId },
  };
}
