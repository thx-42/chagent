import type { SidebarMember, ThreadState } from "@chagent/shared";
import { useLayoutEffect, useRef, useState } from "react";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { ActivityLine } from "./activity-line.tsx";
import { Composer } from "./composer.tsx";
import { MessageList } from "./message-list.tsx";
import { useThread } from "./use-thread.ts";

const pinnedThreshold = 48;

function failureText(failure: unknown): string {
  if (failure instanceof ApiError) return failure.message;
  return "L’action a échoué. Vérifiez votre connexion puis réessayez.";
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

function ThreadBody({
  state,
  error,
  members,
  onRetry,
  onRefetch,
}: {
  state: ThreadState | undefined;
  error: Error | null;
  members: readonly SidebarMember[];
  onRetry: (runId: string) => Promise<void>;
  onRefetch: () => void;
}) {
  if (state !== undefined) {
    return (
      <MessageList
        messages={state.messages}
        runs={state.runs}
        members={members}
        onRetry={onRetry}
      />
    );
  }
  if (error === null) {
    return (
      <p className="px-4 py-8 text-center text-sm text-muted">
        Chargement des messages…
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
      <p className="text-sm text-danger">{error.message}</p>
      <Button variant="secondary" onClick={onRefetch}>
        Réessayer
      </Button>
    </div>
  );
}

export function Conversation({
  workspaceId,
  threadId,
  title,
  members,
}: {
  workspaceId: string;
  threadId: string;
  title: string;
  members: SidebarMember[];
}) {
  const thread = useThread(workspaceId, threadId);
  const state = thread.state;
  const { scrollRef, onScroll } = usePinnedScroll();
  const { actionError, runAction } = useActionError();
  return (
    <section className="flex min-h-0 flex-1 flex-col bg-bg">
      <header className="flex flex-none items-center border-b border-line px-4 py-3">
        <h1 className="truncate text-lg font-semibold">{title}</h1>
      </header>
      <section
        ref={scrollRef}
        onScroll={onScroll}
        aria-label={`Messages de ${title}`}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <ThreadBody
          state={state}
          error={thread.error}
          members={members}
          onRetry={(runId) => runAction(() => thread.retry(runId))}
          onRefetch={() => void thread.refetch()}
        />
      </section>
      {actionError === undefined ? null : (
        <p role="alert" className="px-4 py-1 text-xs text-danger">
          {actionError}
        </p>
      )}
      {state === undefined ? null : (
        <>
          <ActivityLine
            runs={state.runs}
            members={members}
            onCancel={(runId) => runAction(() => thread.cancel(runId))}
          />
          <Composer label={`Écrire à ${title}`} onSend={thread.post} />
        </>
      )}
    </section>
  );
}
