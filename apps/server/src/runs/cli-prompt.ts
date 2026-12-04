import type { AgentFile, SkillSummary } from "@chagent/shared";
import { allowedIn } from "../chat/access.ts";
import type { Database } from "../db/database.ts";
import {
  instructions,
  memberHandles,
  type TranscriptLine,
  threadContext,
  transcript,
} from "./prompt.ts";
import { runCalls } from "./tool-calls.ts";
import { openingLine } from "./tool-guide.ts";

/** A run relaunched after a restart tells the agent what its actions gave. */
export function interruptedNote(
  db: Database,
  runId: string,
): string | undefined {
  const calls = runCalls(db, runId).filter((call) => call.resultText);
  if (calls.length === 0) return undefined;
  return [
    "Ton tour a été interrompu par un redémarrage du serveur. Résultats de tes actions :",
    ...calls.map((call) => `- ${call.summary} : ${call.resultText}`),
  ].join("\n");
}

/** A lost session gets at most this much of the thread back (D-037). */
export const summaryChars = 32_000;

function asText(lines: TranscriptLine[]): string {
  return lines
    .map((line) =>
      line.role === "assistant" ? `Toi : ${line.content}` : line.content,
    )
    .join("\n\n");
}

/** What a new session reads first: the end of the thread before now. */
function recap(earlier: TranscriptLine[]): string {
  if (earlier.length === 0) return "";
  const text = asText(earlier);
  const kept = text.length > summaryChars ? text.slice(-summaryChars) : text;
  return `Le fil jusqu’ici${kept.length < text.length ? " (fin seulement)" : ""} :\n\n${kept}\n\n---\n\n`;
}

/**
 * The turn input of a subscription CLI: only the messages its session has not
 * seen, or the thread's end when the session is new (D-037).
 */
export function cliPrompt(
  db: Database,
  input: {
    threadId: string;
    agentMemberId: string;
    runId: string;
    file: AgentFile;
    /** Last message the session saw; null for a new session. */
    seen: string | null;
    /** The human's answer, when a restart lost the turn that asked. */
    answer?: string | undefined;
    /** What the lost turn's actions gave, after a restart. */
    note?: string | undefined;
    /** The workspace's skills, listed in the instructions (D-049). */
    skills?: SkillSummary[];
    /** What a message's # files and $ skills bring, by message id. */
    extras?: Map<string, string>;
  },
): { instructions: string; text: string; seen: string | null } {
  const context = threadContext(db, input.threadId);
  const handles = memberHandles(db, context.workspace.id);
  const lines = transcript(db, input, handles);
  const seen = input.seen;
  // A new session reads the thread up to the agent's last answer as a recap.
  const cut =
    seen === null ? lines.findLastIndex((l) => l.role === "assistant") + 1 : 0;
  const earlier = lines.slice(0, cut);
  const fresh = lines
    .slice(cut)
    .filter(
      (line) => line.role === "user" && (seen === null || line.id > seen),
    );
  const parts = [
    recap(earlier),
    fresh.map((line) => line.content).join("\n\n"),
    input.note ?? "",
    input.answer ? `Réponse de l’humain à ta question : ${input.answer}` : "",
  ].filter(Boolean);
  let text = parts.join("\n\n");
  if (!text)
    text =
      lines.length === 0 ? openingLine(input.file) : "(Reprends ta réponse.)";
  return {
    instructions: instructions(
      context,
      input.file,
      handles,
      input.skills ?? [],
      allowedIn(db, input.threadId, [...handles.keys()]),
    ),
    text,
    seen: lines.at(-1)?.id ?? seen,
  };
}
