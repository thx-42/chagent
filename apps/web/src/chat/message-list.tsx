import type { Message, Run, SidebarMember, ToolCall } from "@chagent/shared";
import { type ComponentProps, Fragment, type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Streamdown } from "streamdown";
import { MessageFiles } from "./attachments.tsx";
import { type CardContext, CardView } from "./card-view.tsx";
import { MessageActions } from "./message-actions.tsx";
import { Byline, MessageFrame, runTitle } from "./message-frame.tsx";
import { RunNotice } from "./run-notice.tsx";
import { ToolLine } from "./tool-line.tsx";

/** A picture, or its description as a link when it cannot be loaded. */
function MarkdownImage({ src, alt }: ComponentProps<"img">) {
  const { t } = useTranslation("chat");
  const [broken, setBroken] = useState(false);
  if (typeof src !== "string") return null;
  if (broken) {
    return (
      <a href={src} target="_blank" rel="noreferrer" className="text-accent">
        {t("markdown.imageBroken", {
          alt: alt || t("markdown.imageFallback"),
        })}
      </a>
    );
  }
  return (
    <img
      src={src}
      alt={alt ?? ""}
      onError={() => setBroken(true)}
      className="max-h-96 max-w-full rounded-sm"
    />
  );
}

const markdownComponents = { img: MarkdownImage };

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
        components={markdownComponents}
        {...(streaming ? { caret: "block" as const } : {})}
      >
        {text}
      </Streamdown>
    </div>
  );
}

type Retry = (runId: string) => Promise<void>;

export type CardActions = Pick<CardContext, "onApplied" | "workspaceId">;

const noCards: CardActions = {
  onApplied: () => undefined,
  workspaceId: undefined,
};

function RunMessage({
  run,
  member,
  retryable,
  onRetry,
  continued,
}: {
  run: Run;
  member: SidebarMember | undefined;
  retryable: boolean;
  onRetry: Retry;
  continued: boolean;
}) {
  const streaming = run.status === "running";
  return (
    <MessageFrame
      member={member}
      run={run}
      at={run.startedAt}
      continued={continued}
      writing={streaming}
    >
      {run.text.length === 0 ? null : (
        <Markdown text={run.text} streaming={streaming} />
      )}
      <RunNotice
        run={run}
        retryable={retryable}
        onRetry={onRetry}
        agentId={member?.agentId}
      />
    </MessageFrame>
  );
}

function MessageRow({
  message,
  member,
  run,
  retryable,
  onRetry,
  cards,
  continued,
}: {
  message: Message;
  member: SidebarMember | undefined;
  run: Run | undefined;
  retryable: boolean;
  onRetry: Retry;
  cards: CardActions;
  continued: boolean;
}) {
  return (
    <MessageActions message={message}>
      {(editor) => (
        <MessageFrame
          member={member}
          run={run}
          at={message.createdAt}
          continued={continued}
          title={runTitle(run)}
        >
          {editor ??
            (message.bodyMd ? <Markdown text={message.bodyMd} /> : null)}
          <MessageFiles ids={message.mentions.files} />
          {message.card ? (
            <CardView
              card={message.card}
              context={{
                ...cards,
                agentId: member?.agentId,
                authorMemberId: message.authorMemberId,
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
        </MessageFrame>
      )}
    </MessageActions>
  );
}

/** The message a thread was opened under, quoted above it. */
export function ThreadOrigin({
  message,
  members,
}: {
  message: Message;
  members: readonly SidebarMember[];
}) {
  const { t } = useTranslation("chat");
  return (
    <aside
      aria-label={t("threadOrigin.label")}
      className="mx-4 mt-4 border-l-2 border-line pl-3"
    >
      <Byline
        member={members.find((entry) => entry.id === message.authorMemberId)}
        at={message.createdAt}
      />
      <Markdown text={message.bodyMd} />
    </aside>
  );
}

type ThreadItem = {
  at: string;
  key: string;
  /** The turn it belongs to; a human's message has none. */
  runId: string | null;
  /** A line of one tool call. */
  line?: boolean;
  /**
   * `continued` when the same turn is just above, `afterLine` when what is
   * just above is one of its tool lines.
   */
  render: (continued: boolean, afterLine: boolean) => ReactNode;
};

/** One tool call of a turn, as a line under its agent. */
function toolItem(
  call: ToolCall,
  runsById: Map<string, Run>,
  membersById: Map<string, SidebarMember>,
): ThreadItem {
  const run = runsById.get(call.runId);
  const member = run && membersById.get(run.agentMemberId);
  return {
    at: call.startedAt,
    key: `tool-${call.id}`,
    runId: call.runId,
    line: true,
    render: (continued, afterLine) => (
      <MessageFrame
        member={member}
        run={run}
        at={call.startedAt}
        continued={continued}
        tight={afterLine}
      >
        <ToolLine call={call} />
      </MessageFrame>
    ),
  };
}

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
      runId: message.runId,
      render: (continued: boolean) => (
        <MessageRow
          message={message}
          member={membersById.get(message.authorMemberId)}
          run={message.runId === null ? undefined : runsById.get(message.runId)}
          retryable={message.runId === latest}
          onRetry={onRetry}
          cards={cards}
          continued={continued}
        />
      ),
    })),
    ...toolCalls.map((call) => toolItem(call, runsById, membersById)),
    ...pending.map((run) => ({
      // Text being written is always the newest thing in the thread.
      at:
        run.status === "running" || run.startedAt.length === 0
          ? "9999"
          : run.startedAt,
      key: `run-${run.id}`,
      runId: run.id,
      render: (continued: boolean) => (
        <RunMessage
          run={run}
          member={membersById.get(run.agentMemberId)}
          retryable={run.id === latest}
          onRetry={onRetry}
          continued={continued}
        />
      ),
    })),
  ].sort((left, right) => left.at.localeCompare(right.at));
}

/** One item, told what of its turn sits just above it. */
function stacked(item: ThreadItem, above: ThreadItem | undefined) {
  const continued = item.runId !== null && above?.runId === item.runId;
  return (
    <Fragment key={item.key}>
      {item.render(continued, continued && above?.line === true)}
    </Fragment>
  );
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
  const { t } = useTranslation("chat");
  const membersById = new Map(members.map((member) => [member.id, member]));
  const shown = messages.filter((message) => !message.hidden);
  const items = threadItems(
    shown,
    runs,
    toolCalls,
    membersById,
    onRetry,
    cards,
  );
  if (items.length === 0) {
    return (
      <p className="px-4 py-8 text-center text-sm text-muted">
        {t("messageList.empty")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      {items.map((item, index) => stacked(item, items[index - 1]))}
    </div>
  );
}
