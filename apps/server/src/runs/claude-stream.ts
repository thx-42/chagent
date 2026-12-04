import type {
  SDKMessage,
  SDKRateLimitInfo,
} from "@anthropic-ai/claude-agent-sdk";
import type { RunUsage } from "@chagent/shared";
import { AppError } from "../errors.ts";

export type ClaudeStreamHandlers = {
  text(delta: string): void;
  /** The model starts writing the input of one of our tools. */
  tool(name: string): void;
  session(id: string): void;
  rateLimit(info: SDKRateLimitInfo): void;
};

function quotaError(
  limit: SDKRateLimitInfo | undefined,
  timeZone: string,
): AppError {
  const time = limit?.resetsAt
    ? ` ; remise à zéro le ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone }).format(new Date(limit.resetsAt * 1000))}`
    : "";
  return new AppError(
    "QUOTA_REACHED",
    `Quota Claude atteint${time}. Relancez plus tard, ou passez l’agent sur un autre modèle.`,
  );
}

/**
 * Reads a Claude turn: text to the journal, session id and plan limits to
 * their keepers, usage at the end. Throws when the turn failed.
 */
export async function followClaude(
  messages: AsyncIterable<SDKMessage>,
  handlers: ClaudeStreamHandlers,
  timeZone: string,
): Promise<RunUsage> {
  let wrote = false;
  let rejected: SDKRateLimitInfo | undefined;
  let refusal: string | undefined;
  for await (const message of messages) {
    if (message.type === "system" && message.subtype === "init") {
      handlers.session(message.session_id);
    } else if (message.type === "stream_event") {
      const { event } = message;
      // Separate messages of one turn read as paragraphs.
      if (event.type === "message_start" && wrote) handlers.text("\n\n");
      if (
        event.type === "content_block_start" &&
        event.content_block.type === "tool_use"
      ) {
        handlers.tool(event.content_block.name.replace("mcp__chagent__", ""));
      }
      if (
        event.type === "content_block_delta" &&
        event.delta.type === "text_delta"
      ) {
        handlers.text(event.delta.text);
        wrote = true;
      }
    } else if (message.type === "rate_limit_event") {
      handlers.rateLimit(message.rate_limit_info);
      if (message.rate_limit_info.status === "rejected")
        rejected = message.rate_limit_info;
    } else if (message.type === "assistant" && message.error) {
      refusal = message.error;
    } else if (message.type === "result") {
      if (rejected || refusal === "rate_limit")
        throw quotaError(rejected, timeZone);
      if (refusal === "authentication_failed") {
        throw new AppError(
          "CLAUDE_TOKEN_REFUSED",
          "Claude refuse le jeton de l’abonnement. Reconnectez-le dans Paramètres › Fournisseurs.",
        );
      }
      if (message.is_error) {
        const detail =
          message.subtype === "success" ? message.result : message.subtype;
        throw new AppError(
          "CLAUDE_TURN_FAILED",
          `Claude a échoué : ${refusal ?? detail}`,
        );
      }
      return {
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
      };
    }
  }
  throw new AppError(
    "CLAUDE_STOPPED",
    "Claude s’est arrêté sans finir son tour. Relancez-le.",
  );
}
