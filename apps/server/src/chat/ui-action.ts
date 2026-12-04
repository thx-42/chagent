import {
  type Card,
  htmlSendMaxLength,
  type Message,
  plainLabel,
  type UiAction,
  type UiCard,
} from "@chagent/shared";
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
  const head = `**${plainLabel(card.title ?? "Interface")}** · ${action.action}`;
  return [head, ...lines].join("\n").slice(0, bodyMax);
}

/** What a generated page sent by `chagent.send(text)`. */
function pageText(action: UiAction): string {
  const text = action.context.text;
  if (
    action.action !== "send" ||
    typeof text !== "string" ||
    text.trim() === "" ||
    text.length > htmlSendMaxLength
  ) {
    throw new AppError(
      "PAGE_SEND_INVALID",
      `Une page envoie un texte de 1 à ${htmlSendMaxLength} caractères par chagent.send(texte).`,
    );
  }
  return text;
}

/** The card once answered, and the human's message it makes. */
function answered(card: Card, action: UiAction): { card: Card; body: string } {
  if (card.kind === "ui") {
    return {
      card: { ...card, answer: action },
      body: actionBody(card, action),
    };
  }
  if (card.kind === "html") {
    const text = pageText(action);
    return {
      card: { ...card, sent: (card.sent ?? 0) + 1 },
      body: `**${card.title ?? "Page"}**\n\n${text}`,
    };
  }
  throw new AppError(
    "NOT_FOUND",
    "Ce message n’a pas d’interface. Recharge le fil.",
  );
}

/**
 * A human clicked a button of an interface an agent showed (D-047): the card
 * keeps the last action, and the action becomes the human's message,
 * which only the agent reads (D-060).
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
  if (!card) {
    throw new AppError(
      "NOT_FOUND",
      "Ce message n’a pas d’interface. Recharge le fil.",
    );
  }
  const reply = answered(card, input.action);
  db.update(message)
    .set({ card: reply.card })
    .where(eq(message.id, row.id))
    .run();
  const posted = postMessage(db, {
    threadId: row.threadId,
    authorMemberId: author.id,
    bodyMd: reply.body,
    hidden: true,
  });
  return { posted, workspaceId: author.workspaceId, threadId: row.threadId };
}
