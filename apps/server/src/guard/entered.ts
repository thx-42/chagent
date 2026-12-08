import { randomBytes } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { member, message, thread } from "../db/schema.ts";
import { runCalls } from "../runs/tool-calls.ts";
import { readsOutside } from "./outside.ts";
import { outsideNotes } from "./outside-notes.ts";

/** What reached an agent during one run, sorted by whom it can be trusted. */
export type Entered = {
  /** What the humans asked: the only words the guard takes as orders. */
  request: string;
  /** Text from outside: pages, outputs, other agents. Never orders. */
  outside: string[];
  /** Nobody can answer a question now: a workflow, a heartbeat, a peer. */
  noHuman: boolean;
  /** Who started the work. */
  origin: "human" | "workflow" | "heartbeat" | "agent";
  /** The user whose message started the work, when a human did. */
  requester: string | null;
};

const perItem = 3000;
const total = 20_000;
const lookBack = 30;

const workflowInput = /<(workflow-input-[0-9a-f]{16})>\n?([\s\S]*)\n?<\/\1>/;

/**
 * Wraps what a workflow's nodes brought in tags the content cannot guess, so
 * that the agent and the guard both tell it from the human's instructions.
 */
export function tagWorkflowInput(input: string): string {
  const tag = `workflow-input-${randomBytes(8).toString("hex")}`;
  return `<${tag}>\n${input}\n</${tag}>`;
}

/** A workflow's message: the human's instructions apart from its input. */
export function splitWorkflowInput(body: string): {
  request: string;
  input: string | undefined;
} {
  const found = workflowInput.exec(body);
  if (!found) return { request: body, input: undefined };
  return { request: body.replace(found[0], "[…]"), input: found[2] };
}

const cut = (text: string) =>
  text.length > perItem ? `${text.slice(0, perItem)}…` : text;

/** The newest outside texts first kept, within the total budget. */
function budget(texts: string[]): string[] {
  const kept: string[] = [];
  let used = 0;
  for (const text of [...texts].reverse()) {
    used += text.length;
    if (used > total) break;
    kept.unshift(text);
  }
  return kept;
}

function recentMessages(db: Database, threadId: string) {
  return db
    .select({
      body: message.bodyMd,
      author: message.authorMemberId,
      human: member.userId,
    })
    .from(message)
    .leftJoin(member, eq(member.id, message.authorMemberId))
    .where(eq(message.threadId, threadId))
    .orderBy(desc(message.id))
    .limit(lookBack)
    .all();
}

/** The thread's side: who asked, and what other agents said since. */
function fromThread(
  db: Database,
  job: { threadId: string; agentMemberId: string },
): Entered {
  const place = db
    .select({ workflowRunId: thread.workflowRunId, hidden: thread.hidden })
    .from(thread)
    .where(eq(thread.id, job.threadId))
    .get();
  const outside: string[] = [];
  let request = "";
  let requester: string | null = null;
  for (const row of recentMessages(db, job.threadId)) {
    if (row.author === job.agentMemberId) continue;
    if (row.human === null) {
      outside.unshift(cut(row.body));
      continue;
    }
    const split = splitWorkflowInput(row.body);
    request = split.request;
    requester = row.human;
    if (split.input !== undefined) outside.unshift(cut(split.input));
    break;
  }
  // Another agent spoke last: its message, not a human, started this run.
  const origin: Entered["origin"] =
    place?.workflowRunId != null
      ? "workflow"
      : place?.hidden === true
        ? "heartbeat"
        : outside.length > 0
          ? "agent"
          : "human";
  return {
    request,
    outside,
    noHuman: origin !== "human",
    origin,
    requester: origin === "human" ? requester : null,
  };
}

/**
 * What entered a run so far: the humans' request, and every outside text that
 * reached the agent, from its thread and from the results of its calls.
 */
export function enteredRun(
  db: Database,
  job: { runId: string; threadId: string; agentMemberId: string },
): Entered {
  const side = fromThread(db, job);
  const results = runCalls(db, job.runId).flatMap((row) =>
    readsOutside(row.toolName) && row.resultText
      ? [cut(`${row.toolName}: ${row.resultText}`)]
      : [],
  );
  const notes = outsideNotes(job.runId).map(cut);
  return {
    ...side,
    outside: budget([...notes, ...side.outside, ...results]),
  };
}
