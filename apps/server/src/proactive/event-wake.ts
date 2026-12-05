import { and, eq, isNull } from "drizzle-orm";
import { openDm } from "../chat/dms.ts";
import { agent, member } from "../db/schema.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import type { WakeDeps } from "./agent-wakes.ts";
import { hiddenAsk } from "./hidden-ask.ts";
import { findEvent } from "./planned-events.ts";
import type { DueSchedule } from "./scheduler.ts";

/** The event, its agent and its author, while all three still exist. */
function partiesOf(deps: WakeDeps, eventId: string) {
  const { db } = deps;
  const event = findEvent(db, eventId);
  if (!event) return undefined;
  const asked = db
    .select({ agentId: agent.id })
    .from(member)
    .innerJoin(agent, eq(agent.id, member.agentId))
    .where(and(eq(member.id, event.agentMemberId), isNull(agent.retiredAt)))
    .get();
  const author = db
    .select({ userId: member.userId })
    .from(member)
    .where(eq(member.id, event.createdByMemberId))
    .get();
  if (!asked || !author?.userId) return undefined;
  return { event, agentId: asked.agentId, userId: author.userId };
}

/** An event of the agenda starts: its description is asked of its agent. */
export async function eventStarts(
  deps: WakeDeps,
  due: DueSchedule,
): Promise<void> {
  const found = partiesOf(deps, due.refId);
  if (!found) {
    deps.logger.warn(
      { scheduleId: due.id },
      "event dropped: agent or author gone",
    );
    return;
  }
  const { event, agentId, userId } = found;
  const { threadId } = openDm(deps.db, userId, agentId);
  const ask = translate(
    workspaceLocale(deps.db, due.workspaceId),
    "runs:model.event.ask",
    { title: event.title, description: event.description },
  );
  hiddenAsk(deps.db, threadId, event.createdByMemberId, ask);
  await deps.runs.work(threadId, event.agentMemberId);
  deps.notify(due.workspaceId);
}
