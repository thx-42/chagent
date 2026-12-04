import type { AgentFile, SkillSummary } from "@chagent/shared";
import type { ModelMessage } from "ai";
import { eq } from "drizzle-orm";
import { allowedIn } from "../chat/access.ts";
import { readCard } from "../chat/card.ts";
import { contextMessages } from "../chat/lineage.ts";
import type { Database } from "../db/database.ts";
import {
  agent,
  channel,
  member,
  thread,
  user,
  workspace,
} from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { skillCatalog } from "../skills/use-skill.ts";
import { isPlanRequest, planNote } from "./plan.ts";
import { cardAsText, openingLine, toolGuide } from "./tool-guide.ts";

export function threadContext(db: Database, threadId: string) {
  const row = db
    .select({ thread, channel, workspace })
    .from(thread)
    .innerJoin(channel, eq(channel.id, thread.channelId))
    .innerJoin(workspace, eq(workspace.id, channel.workspaceId))
    .where(eq(thread.id, threadId))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "Fil introuvable.");
  return row;
}

export function memberHandles(db: Database, workspaceId: string) {
  const rows = db
    .select({ id: member.id, human: user.handle, bot: agent.handle })
    .from(member)
    .leftJoin(user, eq(user.id, member.userId))
    .leftJoin(agent, eq(agent.id, member.agentId))
    .where(eq(member.workspaceId, workspaceId))
    .all();
  return new Map(
    rows.map((row) => [
      row.id,
      {
        handle: row.human ?? row.bot ?? "inconnu",
        kind: row.human ? "humain" : "agent",
      },
    ]),
  );
}

export type Handles = ReturnType<typeof memberHandles>;

export function instructions(
  context: ReturnType<typeof threadContext>,
  file: AgentFile,
  handles: Handles,
  skills: SkillSummary[],
  /** The members who are in this channel. */
  present: string[],
): string {
  const { workspace: space, channel: room, thread: topic } = context;
  const members = [...handles]
    .filter(([id]) => present.includes(id))
    .map(([, entry]) => entry)
    .map(({ handle, kind }) => `@${handle} (${kind})`)
    .join(", ");
  const place =
    room.kind === "dm" ? "message privé" : `salon « #${room.name ?? ""} »`;
  return [
    file.body.trim(),
    "---",
    `Tu es @${file.header.handle} dans le workspace « ${space.name} » (langue ${space.locale}, fuseau ${space.timezone}).`,
    `Conversation : ${place}${topic.isMain ? "" : `, fil « ${topic.title} »`}. Membres : ${members}.`,
    "Les messages des autres membres commencent par leur @handle ; ne préfixe pas tes réponses.",
    toolGuide(file),
    skillCatalog(skills),
  ]
    .filter(Boolean)
    .join("\n");
}

export type TranscriptLine = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

/** The thread as the agent sees it, without the messages of this run. */
export function transcript(
  db: Database,
  input: {
    threadId: string;
    agentMemberId: string;
    runId: string;
    /** What a message's # files and $ skills bring, by message id. */
    extras?: Map<string, string> | undefined;
  },
  handles: Handles,
): TranscriptLine[] {
  const { threadId, agentMemberId, runId } = input;
  return contextMessages(db, threadId)
    .filter((row) => row.runId !== runId)
    .map((row) => {
      if (row.authorMemberId === agentMemberId) {
        const card = readCard(row.card);
        const content = [row.bodyMd, ...(card ? [cardAsText(card)] : [])]
          .filter(Boolean)
          .join("\n\n");
        return { id: row.id, role: "assistant", content };
      }
      const author = handles.get(row.authorMemberId)?.handle ?? "inconnu";
      const note = isPlanRequest(row.bodyMd) ? planNote : undefined;
      return {
        id: row.id,
        role: "user",
        content: [`@${author} : ${row.bodyMd}`, input.extras?.get(row.id), note]
          .filter(Boolean)
          .join("\n\n"),
      };
    });
}

function history(
  db: Database,
  input: { threadId: string; agentMemberId: string; runId: string },
  handles: Handles,
): ModelMessage[] {
  return transcript(db, input, handles).map(({ role, content }) => ({
    role,
    content,
  }));
}

/**
 * The whole thread is sent (compaction comes in a later slice), then the run's
 * own steps. Messages of the run itself (its posts, the answers it got) are
 * already in its steps.
 */
export function buildPrompt(
  db: Database,
  input: {
    threadId: string;
    agentMemberId: string;
    runId: string;
    file: AgentFile;
    steps: ModelMessage[];
    skills?: SkillSummary[];
    extras?: Map<string, string>;
  },
): { instructions: string; messages: ModelMessage[] } {
  const context = threadContext(db, input.threadId);
  const handles = memberHandles(db, context.workspace.id);
  const messages = history(db, input, handles);
  const last = messages.at(-1);
  if (input.steps.length > 0) {
    messages.push(...input.steps);
  } else if (!last) {
    messages.push({
      role: "user",
      content: openingLine(input.file),
    });
  } else if (last.role === "assistant") {
    messages.push({ role: "user", content: "(Reprends ta réponse.)" });
  }
  return {
    instructions: instructions(
      context,
      input.file,
      handles,
      input.skills ?? [],
      allowedIn(db, input.threadId, [...handles.keys()]),
    ),
    messages,
  };
}
