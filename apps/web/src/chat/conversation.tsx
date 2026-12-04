import type { SidebarMember, ThreadState, Upload } from "@chagent/shared";
import {
  type ReactNode,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { ActivityLine } from "./activity-line.tsx";
import { Approval } from "./approval.tsx";
import { FilesContext } from "./attachments.tsx";
import { Composer } from "./composer.tsx";
import {
  type Insight,
  InsightsPanel,
  threadAgents,
} from "./insights-panel.tsx";
import type { SuggestSource } from "./mention-menu.tsx";
import { MessageActionsContext } from "./message-actions.tsx";
import {
  type CardActions,
  MessageList,
  ThreadOrigin,
} from "./message-list.tsx";
import { noOpening, TemporaryNote, useOpening } from "./thread-opening.tsx";
import { useUploadFile, useWorkspaceFiles } from "./uploads.ts";
import { useThread } from "./use-thread.ts";

const pinnedThreshold = 48;

function failureText(failure: unknown): string {
  if (failure instanceof ApiError) return failure.message;
  return i18n.t("chat:conversation.actionFailed");
}

/** Follows new content unless the reader has scrolled up. */
function usePinnedScroll() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);

  useLayoutEffect(() => {
    const node = scrollRef.current;
    if (node !== null && pinnedRef.current) node.scrollTop = node.scrollHeight;
  });

  function onScroll(): void {
    const node = scrollRef.current;
    if (node === null) return;
    const distance = node.scrollHeight - node.scrollTop - node.clientHeight;
    pinnedRef.current = distance < pinnedThreshold;
  }

  return { scrollRef, onScroll };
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

/** Only the latest message can still be waiting for an answer. */
function openChoices(state: ThreadState) {
  const card = state.messages.at(-1)?.card;
  return card?.kind === "choices" && !card.dismissed ? card : undefined;
}

/** A question waits: a card to tick, or a run that asked in words. */
function asking(state: ThreadState): boolean {
  if (openChoices(state)) return true;
  const waiting = state.runs.some((run) => run.status === "waiting");
  return waiting && !state.toolCalls.some((call) => call.status === "pending");
}

/** The activity line and the input, with what the agent waits for docked on it. */
function ComposerArea({
  state,
  members,
  title,
  thread,
  runAction,
  skippable,
  onAttach,
  suggest,
  threadId,
  onNewThread,
  onTemporary,
}: {
  onTemporary: (() => Promise<void>) | undefined;
  onNewThread: ((title: string | undefined) => Promise<void>) | undefined;
  state: ThreadState;
  threadId: string;
  members: readonly SidebarMember[];
  title: string;
  thread: ReturnType<typeof useThread>;
  runAction: (action: () => Promise<void>) => Promise<void>;
  skippable: boolean;
  onAttach: ((file: File) => Promise<Upload>) | undefined;
  suggest: SuggestSource;
}) {
  const { t } = useTranslation("chat");
  const [insight, setInsight] = useState<Insight | undefined>(undefined);
  const pending = state.toolCalls.find((call) => call.status === "pending");
  const run = state.runs.find((entry) => entry.id === pending?.runId);
  const agent = members.find((member) => member.id === run?.agentMemberId);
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
        label={t("conversation.composerLabel", { title })}
        choices={openChoices(state)}
        onSkip={
          skippable && asking(state)
            ? () => runAction(() => thread.skip())
            : undefined
        }
        approval={
          pending === undefined ? undefined : (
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
      <p className="px-4 py-8 text-center text-sm text-muted">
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

export function Conversation({
  workspaceId,
  threadId,
  title,
  subtitle = "",
  members,
  present = members,
  temporary = false,
  aside,
  actions,
  onApplied = () => undefined,
  skippable = true,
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
  /** A panel beside the messages, fed by the same thread. */
  aside?: (state: ThreadState | undefined) => ReactNode;
  /** Buttons at the end of the header. */
  actions?: ReactNode;
  onApplied?: () => void;
  /** Whether a question may be passed; never during an agent's birth. */
  skippable?: boolean;
}) {
  const { t } = useTranslation("chat");
  const thread = useThread(workspaceId, threadId);
  // Files are not offered during an agent's birth, which cannot be skipped.
  const upload = useUploadFile(workspaceId, threadId);
  const files = useWorkspaceFiles(workspaceId).data;
  const filesById = useMemo(
    () => new Map((files ?? []).map((file) => [file.id, file])),
    [files],
  );
  const state = thread.state;
  const opening = useOpening(workspaceId, threadId);
  const { scrollRef, onScroll } = usePinnedScroll();
  const { actionError, runAction } = useActionError();
  const column = (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg">
      <header className="flex flex-none items-center gap-2 border-b border-line px-4 py-3">
        <div className="mr-auto min-w-0">
          <h1 className="truncate text-lg font-semibold">{title}</h1>
          {subtitle === "" ? null : (
            <p className="truncate text-sm text-muted">{subtitle}</p>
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
        <FilesContext.Provider value={filesById}>
          <MessageActionsContext.Provider
            value={
              skippable && !temporary && state !== undefined
                ? { workspaceId, threadId, selfMemberId: state.selfMemberId }
                : undefined
            }
          >
            <ThreadBody
              state={state}
              error={thread.error}
              members={members}
              onRetry={(runId) => runAction(() => thread.retry(runId))}
              onRefetch={() => void thread.refetch()}
              cards={{ onApplied }}
            />
          </MessageActionsContext.Provider>
        </FilesContext.Provider>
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
          skippable={skippable}
          onAttach={skippable && !temporary ? upload : undefined}
          suggest={{ workspaceId, members: present, files: files ?? [] }}
          threadId={threadId}
          {...(skippable ? opening : noOpening)}
        />
      )}
    </section>
  );
  if (aside === undefined) return column;
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      {column}
      {aside(state)}
    </div>
  );
}
