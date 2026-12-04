import type { Message, UiAction, UiCard } from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { message } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { readCard } from "./card.ts";
import { postMessage } from "./post-message.ts";
import { threadMember } from "./threads.ts";

const bodyMax = 20_000;

function shown(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** What the human sent, as the message the agent and the thread read. */
export function actionBody(card: UiCard, action: UiAction): string {
  const lines = Object.entries(action.context).map(
    ([key, value]) => `- ${key} : ${shown(value)}`,
  );
  const head = `**${card.title ?? "Interface"}** · ${action.action}`;
  return [head, ...lines].join("\n").slice(0, bodyMax);
}

/**
 * A human clicked a button of an interface an agent showed (D-047): the card
 * keeps the last action, and the action becomes the human's message.
 */
export function sendUiAction(
  db: Database,
  input: { userId: string; messageId: string; action: UiAction },
): { posted: Message; workspaceId: string; threadId: string } {
  const row = db
    .select()
    .from(message)
    .where(eq(message.id, input.messageId))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "Message introuvable.");
  const author = threadMember(db, input.userId, row.threadId);
  const card = readCard(row.card);
  if (card?.kind !== "ui") {
    throw new AppError(
      "NOT_FOUND",
      "Ce message n’a pas d’interface. Recharge le fil.",
    );
  }
  db.update(message)
    .set({ card: { ...card, answer: input.action } })
    .where(eq(message.id, row.id))
    .run();
  const posted = postMessage(db, {
    threadId: row.threadId,
    authorMemberId: author.id,
    bodyMd: actionBody(card, input.action),
  });
  return { posted, workspaceId: author.workspaceId, threadId: row.threadId };
}
