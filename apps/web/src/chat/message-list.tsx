import type { Message, Run, SidebarMember, ToolCall } from "@chagent/shared";
import { Fragment, type ReactNode } from "react";
import { Streamdown } from "streamdown";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { ModelLabel } from "../models/model-label.tsx";
import { Badge } from "../ui/badge.tsx";
import { MessageFiles } from "./attachments.tsx";
import { type CardContext, CardView } from "./card-view.tsx";
import { RunNotice } from "./run-notice.tsx";
import { ToolLine } from "./tool-line.tsx";

const timeFormat = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
});

function timeOf(iso: string): string | undefined {
  if (iso.length === 0) return undefined;
  const date = new Date(iso);
  return Number.isNaN(date.valueOf()) ? undefined : timeFormat.format(date);
}

function runTitle(run: Run | undefined): string | undefined {
  if (run === undefined) return undefined;
  const used = run.usage;
  const tokens =
    used === null
      ? ""
      : ` · ${used.inputTokens ?? 0} jetons d’entrée, ${used.outputTokens ?? 0} de sortie`;
  return `${run.model}${tokens}`;
}

function Byline({
  member,
  run,
  at,
}: {
  member: SidebarMember | undefined;
  run?: Run | undefined;
  at?: string | undefined;
}) {
  const agent = member?.kind === "agent";
  const time = at === undefined ? undefined : timeOf(at);
  return (
    <header className="mb-1 flex flex-wrap items-center gap-2">
      <strong className={agent ? "text-accent" : "text-human"}>
        {member?.displayName ?? "Membre inconnu"}
      </strong>
      {agent ? <Badge variant="agent">AGENT</Badge> : null}
      {run === undefined ? null : (
        <span className="text-xs text-muted" title={runTitle(run)}>
          <ModelLabel model={run.model} />
        </span>
      )}
      {time === undefined ? null : (
        <time className="text-xs text-muted" dateTime={at}>
          {time}
        </time>
      )}
    </header>
  );
}

export function Markdown({
  text,
  streaming = false,
}: {
  text: string;
  streaming?: boolean;
}) {
  return (
    <div className="streamdown min-w-0 text-md leading-relaxed">
      <Streamdown
        mode={streaming ? "streaming" : "static"}
        skipHtml
        {...(streaming ? { caret: "block" as const } : {})}
      >
        {text}
      </Streamdown>
    </div>
  );
}

type Retry = (runId: string) => Promise<void>;

export type CardActions = Pick<CardContext, "onApplied">;

const noCards: CardActions = { onApplied: () => undefined };

function RunMessage({
  run,
  member,
  retryable,
  onRetry,
}: {
  run: Run;
  member: SidebarMember | undefined;
  retryable: boolean;
  onRetry: Retry;
}) {
  const streaming = run.status === "running";
  return (
    <article className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
      <MemberAvatar member={member} size={32} writing={streaming} />
      <div className="min-w-0">
        <Byline member={member} run={run} at={run.startedAt} />
        {run.text.length === 0 ? null : (
          <Markdown text={run.text} streaming={streaming} />
        )}
        <RunNotice
          run={run}
          retryable={retryable}
          onRetry={onRetry}
          agentId={member?.agentId}
        />
      </div>
    </article>
  );
}

function MessageRow({
  message,
  member,
  run,
  retryable,
  onRetry,
  cards,
}: {
  message: Message;
  member: SidebarMember | undefined;
  run: Run | undefined;
  retryable: boolean;
  onRetry: Retry;
  cards: CardActions;
}) {
  return (
    <article
      className="grid grid-cols-[auto_minmax(0,1fr)] gap-3"
      title={runTitle(run)}
    >
      <MemberAvatar member={member} size={32} />
      <div className="min-w-0">
        <Byline member={member} run={run} at={message.createdAt} />
        {message.bodyMd ? <Markdown text={message.bodyMd} /> : null}
        <MessageFiles ids={message.mentions.files} />
        {message.card ? (
          <CardView
            card={message.card}
            context={{
              ...cards,
              agentId: member?.agentId,
              currentHandle: member?.handle ?? "",
              messageId: message.id,
            }}
          />
        ) : null}
        {run === undefined ? null : (
          <RunNotice
            run={run}
            retryable={retryable}
            onRetry={onRetry}
            agentId={member?.agentId}
          />
        )}
      </div>
    </article>
  );
}

type ThreadItem = { at: string; key: string; node: ReactNode };

function threadItems(
  messages: readonly Message[],
  runs: readonly Run[],
  toolCalls: readonly ToolCall[],
  membersById: Map<string, SidebarMember>,
  onRetry: Retry,
  cards: CardActions,
): ThreadItem[] {
  const runsById = new Map(runs.map((run) => [run.id, run]));
  const covered = new Set(messages.map((message) => message.runId));
  // Only the latest turn of the thread can be run again.
  const latest = runs.at(-1)?.id;
  // A resumed run already has messages: its new text still shows live.
  const pending = runs.filter((run) =>
    run.status === "running"
      ? run.text.length > 0
      : !covered.has(run.id) && !["done", "waiting"].includes(run.status),
  );
  return [
    ...messages.map((message) => ({
      at: message.createdAt,
      key: `message-${message.id}`,
      node: (
        <MessageRow
          message={message}
          member={membersById.get(message.authorMemberId)}
          run={message.runId === null ? undefined : runsById.get(message.runId)}
          retryable={message.runId === latest}
          onRetry={onRetry}
          cards={cards}
        />
      ),
    })),
    ...toolCalls.map((call) => ({
      at: call.startedAt,
      key: `tool-${call.id}`,
      node: <ToolLine call={call} />,
    })),
    ...pending.map((run) => ({
      // Text being written is always the newest thing in the thread.
      at:
        run.status === "running" || run.startedAt.length === 0
          ? "9999"
          : run.startedAt,
      key: `run-${run.id}`,
      node: (
        <RunMessage
          run={run}
          member={membersById.get(run.agentMemberId)}
          retryable={run.id === latest}
          onRetry={onRetry}
        />
      ),
    })),
  ].sort((left, right) => left.at.localeCompare(right.at));
}

export function MessageList({
  messages,
  runs,
  toolCalls = [],
  members,
  onRetry,
  cards = noCards,
}: {
  messages: readonly Message[];
  runs: readonly Run[];
  toolCalls?: readonly ToolCall[];
  members: readonly SidebarMember[];
  onRetry: (runId: string) => Promise<void>;
  cards?: CardActions;
}) {
  const membersById = new Map(members.map((member) => [member.id, member]));
  const items = threadItems(
    messages,
    runs,
    toolCalls,
    membersById,
    onRetry,
    cards,
  );
  if (items.length === 0) {
    return (
      <p className="px-4 py-8 text-center text-sm text-muted">
        Aucun message pour l’instant. Écrivez le premier.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      {items.map((item) => (
        <Fragment key={item.key}>{item.node}</Fragment>
      ))}
    </div>
  );
}
