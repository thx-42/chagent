import type { SidebarMember, ThreadState, Upload } from "@felis/shared";
import { type ComponentProps, type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { useCardIndex } from "../board/board-queries.ts";
import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";
import { useOrg } from "../org/org-queries.ts";
import { useProjects } from "../projects/queries.ts";
import { Button } from "../ui/button.tsx";
import { ActivityLine } from "./activity-line.tsx";
import { Approval } from "./approval.tsx";
import { Composer } from "./composer.tsx";
import { HandoverPanel } from "./handover-panel.tsx";
import {
  type Insight,
  InsightsPanel,
  threadAgents,
} from "./insights-panel.tsx";
import type { SuggestSource } from "./mention-menu.tsx";
import { MentionsProvider } from "./mentions.tsx";
import {
  type CardActions,
  MessageList,
  ThreadOrigin,
} from "./message-list.tsx";
import { asking, openChoices, openHandover } from "./open-cards.ts";
import { usePinnedScroll } from "./pinned-scroll.ts";
import { useReplying } from "./reply.tsx";
import { ThreadContexts } from "./thread-contexts.tsx";
import { TemporaryNote, useOpeningFor } from "./thread-opening.tsx";
import { useUploadFile } from "./uploads.ts";
import { useSuggestSource } from "./use-suggest-source.ts";
import { useThread } from "./use-thread.ts";

function failureText(failure: unknown): string {
  if (failure instanceof ApiError) return failure.message;
  return i18n.t("chat:conversation.actionFailed");
}

function useActionError() {
  const [actionError, setActionError] = useState<string | undefined>(undefined);
  async function runAction(action: () => Promise<void>): Promise<void> {
    setActionError(undefined);
    try {
      await action();
    } catch (failure) {
      setActionError(failureText(failure));
    }
  }

  return { actionError, runAction };
}

/** The activity line and the input, with what the agent waits for docked on it. */
function ComposerArea({
  state,
  members,
  title,
  thread,
  runAction,
  onAttach,
  suggest,
  threadId,
  onNewThread,
  onTemporary,
  replying,
}: {
  replying: ReturnType<typeof useReplying>;
  onTemporary: (() => Promise<void>) | undefined;
  onNewThread: ((title: string | undefined) => Promise<void>) | undefined;
  state: ThreadState;
  threadId: string;
  members: readonly SidebarMember[];
  title: string;
  thread: ReturnType<typeof useThread>;
  runAction: (action: () => Promise<void>) => Promise<void>;
  onAttach: ((file: File) => Promise<Upload>) | undefined;
  suggest: SuggestSource;
}) {
  const { t } = useTranslation("chat");
  const [insight, setInsight] = useState<Insight | undefined>(undefined);
  const pending = state.toolCalls.find((call) => call.status === "pending");
  const run = state.runs.find((entry) => entry.id === pending?.runId);
  const agent = members.find((member) => member.id === run?.agentMemberId);
  const handover = openHandover(state);
  const author = members.find(({ id }) => id === handover?.authorMemberId);
  return (
    <>
      <ActivityLine
        runs={state.runs}
        members={members}
        onCancel={(runId) => runAction(() => thread.cancel(runId))}
      />
      {insight === undefined ? null : (
        <InsightsPanel
          insight={insight}
          threadId={threadId}
          agents={threadAgents(state, members)}
          onClose={() => setInsight(undefined)}
        />
      )}
      <Composer
        // One composer per thread: a draft never follows to another one.
        key={threadId}
        draftKey={threadId}
        label={t("conversation.composerLabel", { title })}
        choices={openChoices(state)}
        asker={members.find(
          ({ id }) => id === state.messages.at(-1)?.authorMemberId,
        )}
        onSkip={
          asking(state) ? () => runAction(() => thread.skip()) : undefined
        }
        approval={
          pending === undefined ? (
            handover === undefined ? undefined : (
              <HandoverPanel
                card={handover.card}
                agentId={author?.agentId}
                agentName={
                  author?.displayName ?? t("conversation.agentFallback")
                }
                onAnswer={thread.handover}
              />
            )
          ) : (
            <Approval
              call={pending}
              agentName={agent?.displayName ?? t("conversation.agentFallback")}
              onDecide={(decision) =>
                runAction(() => thread.decide(pending.id, decision))
              }
            />
          )
        }
        onSend={thread.post}
        {...replying}
        onAttach={onAttach}
        suggest={suggest}
        onCommand={setInsight}
        onNewThread={onNewThread}
        onTemporary={onTemporary}
      />
    </>
  );
}

function ThreadBody({
  state,
  error,
  members,
  onRetry,
  onRefetch,
  cards,
}: {
  state: ThreadState | undefined;
  error: Error | null;
  members: readonly SidebarMember[];
  onRetry: (runId: string) => Promise<void>;
  onRefetch: () => void;
  cards: CardActions;
}) {
  const { t } = useTranslation("chat");
  if (state !== undefined) {
    return (
      <>
        {state.origin === null ? null : (
          <ThreadOrigin message={state.origin} members={members} />
        )}
        <MessageList
          messages={state.messages}
          runs={state.runs}
          toolCalls={state.toolCalls}
          members={members}
          onRetry={onRetry}
          cards={cards}
        />
      </>
    );
  }
  if (error === null) {
    return (
      <p className="px-4 py-8 text-center text-sm text-ink-3">
        {t("conversation.loading")}
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
      <p className="text-sm text-danger">{error.message}</p>
      <Button variant="secondary" onClick={onRefetch}>
        {t("conversation.retry")}
      </Button>
    </div>
  );
}

export function Conversation(props: ComponentProps<typeof ConversationBody>) {
  const { workspaceId, members } = props;
  const groups = useOrg(workspaceId).data?.groups;
  const cards = useCardIndex(workspaceId).data?.cards;
  const projects = useProjects(workspaceId).data?.projects;
  return (
    <MentionsProvider value={{ members, workspaceId, groups, cards, projects }}>
      <ConversationBody {...props} />
    </MentionsProvider>
  );
}

function ConversationBody({
  workspaceId,
  threadId,
  title,
  subtitle = "",
  members,
  present = members,
  temporary = false,
  aside,
  lead,
  around,
  actions,
  onApplied = () => undefined,
  skippable = true,
  headless = false,
  onNewSession,
}: {
  workspaceId: string;
  threadId: string;
  title: string;
  /** Under the title: a room's description, where a thread comes from. */
  subtitle?: string;
  members: SidebarMember[];
  /** Who is in this channel, offered by @; everyone by default. */
  present?: SidebarMember[];
  /** No file and no message menu: nothing of it may stay. */
  temporary?: boolean;
  /** Above the messages, such as what a session came to. */
  lead?: ReactNode;
  /** A panel beside the messages, fed by the same thread. */
  aside?: (state: ThreadState | undefined) => ReactNode;
  /** What holds the messages instead of the page: a window over the app. */
  around?: (column: ReactNode) => ReactNode;
  /** Buttons at the end of the header. */
  actions?: ReactNode;
  onApplied?: () => void;
  /** Files and message menus; none during an agent's birth. */
  skippable?: boolean;
  /** No title bar: the column it sits in already names it. */
  headless?: boolean;
  /** `/new` opens this instead of a thread, as in a code session (D-184). */
  onNewSession?: () => Promise<void>;
}) {
  const { t } = useTranslation("chat");
  const thread = useThread(workspaceId, threadId);
  // Files are not offered during an agent's birth.
  const upload = useUploadFile(workspaceId, threadId);
  const { files, source } = useSuggestSource(workspaceId, present);
  const state = thread.state;
  const opening = useOpeningFor(workspaceId, threadId, {
    skippable,
    onNewSession,
  });
  const { scrollRef, contentRef, onScroll } = usePinnedScroll();
  const { actionError, runAction } = useActionError();
  const replying = useReplying(members);
  const column = (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg">
      <header
        hidden={headless}
        className="flex h-14 flex-none items-center gap-2.5 border-b border-line px-5"
      >
        <div className="mr-auto flex min-w-0 items-baseline gap-2.5">
          <h1 className="truncate text-sm font-semibold">{title}</h1>
          {subtitle === "" ? null : (
            <p className="truncate text-[13px] text-ink-3">{subtitle}</p>
          )}
        </div>
        {actions}
      </header>
      {temporary ? <TemporaryNote /> : null}
      <section
        ref={scrollRef}
        onScroll={onScroll}
        aria-label={t("conversation.messagesLabel", { title })}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <div ref={contentRef}>
          {lead}
          <ThreadContexts
            files={files}
            state={state}
            workspaceId={workspaceId}
            threadId={threadId}
            members={members}
            menus={{ actions: skippable && !temporary, reply: skippable }}
            onReply={replying.onReply}
          >
            <ThreadBody
              state={state}
              error={thread.error}
              members={members}
              onRetry={(runId) => runAction(() => thread.retry(runId))}
              onRefetch={() => void thread.refetch()}
              cards={{ onApplied, workspaceId }}
            />
          </ThreadContexts>
        </div>
      </section>
      {actionError === undefined ? null : (
        <p role="alert" className="px-4 py-1 text-xs text-danger">
          {actionError}
        </p>
      )}
      {state === undefined ? null : (
        <ComposerArea
          state={state}
          members={members}
          title={title}
          thread={thread}
          runAction={runAction}
          onAttach={skippable && !temporary ? upload : undefined}
          suggest={source}
          threadId={threadId}
          replying={replying}
          {...opening}
        />
      )}
    </section>
  );
  if (around !== undefined) return around(column);
  if (aside === undefined) return column;
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      {column}
      {aside(state)}
    </div>
  );
}
