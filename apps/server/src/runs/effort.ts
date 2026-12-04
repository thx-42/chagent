import {
  type AgentHeader,
  type FixedEffort,
  fixedEfforts,
} from "@chagent/shared";
import type { ModelMessage } from "ai";

function textOf(message: ModelMessage | undefined): string {
  if (message === undefined || message.role !== "user") return "";
  if (typeof message.content === "string") return message.content;
  return message.content
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("\n");
}

// Words of a request that needs thought, in each supported language.
const deepWork =
  /\b(analy[sz]|think|strateg|why|prove|optimiz|design|solv|réfléchi|reflechi|plan|stratégi|compar|pourquoi|démontr|optimis|débug|debug|bug|architect|conçoi|concevoir|audit|résou|resou)/i;

/**
 * Auto effort for one step: reacting to a tool result is light; a request
 * is weighed by its length and what it asks.
 */
export function guessEffort(messages: readonly ModelMessage[]): FixedEffort {
  const last = messages.at(-1);
  if (last?.role === "tool") return "low";
  const text = textOf(last);
  const lines = text.split("\n").length;
  if (text.length > 600 || lines >= 8 || text.includes("```")) return "high";
  if (deepWork.test(text)) return "high";
  if (text.length > 160 || lines >= 3) return "medium";
  return "low";
}

function capped(effort: FixedEffort, max: FixedEffort): FixedEffort {
  return fixedEfforts.indexOf(effort) > fixedEfforts.indexOf(max)
    ? max
    : effort;
}

/** The reasoning effort to ask for, or nothing to keep the model's default. */
export function effortFor(
  header: Pick<AgentHeader, "effort" | "effortMax">,
  messages: readonly ModelMessage[],
): FixedEffort | undefined {
  if (header.effort === undefined) return undefined;
  if (header.effort !== "auto") return header.effort;
  return capped(guessEffort(messages), header.effortMax ?? "high");
}
