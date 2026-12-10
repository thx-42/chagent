import { threadTitleSchema } from "@felis/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  newThread,
  temporaryThread,
  useEnterThread,
} from "../app-views/branch-api.ts";
import { apiVoid } from "../lib/api.ts";
import { useSummarize } from "../sessions/queries.ts";
import { searchSessions } from "../sessions/side-view.ts";
import type { SessionCommand } from "./mention-trigger.ts";

export function TemporaryNote() {
  const { t } = useTranslation("chat");
  return (
    <p
      role="note"
      className="flex-none border-b border-line bg-raised px-4 py-2 text-sm text-ink-3"
    >
      {t("temporaryNote.body")}
    </p>
  );
}

export const noOpening = {
  onNewThread: undefined,
  onTemporary: undefined,
  onSession: undefined,
};

/** `/sessions`, `/summary` and `/rename`, from this conversation. */
function useSessionCommands(workspaceId: string, threadId: string) {
  const navigate = useNavigate();
  const summarize = useSummarize(workspaceId, threadId);
  const queryClient = useQueryClient();
  return async ({ name, arg }: SessionCommand) => {
    if (name === "summary") {
      await summarize.mutateAsync();
      return;
    }
    if (name === "rename") {
      await apiVoid(`/api/threads/${encodeURIComponent(threadId)}`, {
        method: "PATCH",
        body: threadTitleSchema.parse({ title: arg }),
      });
      await queryClient.invalidateQueries();
      return;
    }
    searchSessions(arg);
    // Too narrow for the column: the Library lists them.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      await navigate({
        to: "/w/$workspaceId/library",
        params: { workspaceId },
        search: { tab: "sessions", q: arg },
      });
    }
  };
}

/** What `/new` and `/temp` do from this conversation. */
export function useOpening(workspaceId: string, threadId: string) {
  const enter = useEnterThread(workspaceId);
  return {
    onNewThread: async (name: string | undefined) =>
      enter((await newThread(threadId, name)).id),
    onTemporary: async () => enter((await temporaryThread(threadId)).id),
    onSession: useSessionCommands(workspaceId, threadId),
  };
}

/**
 * What `/new` and `/temp` do here: a code session replaces `/new` with its
 * own (another session, same settings) and has no temporary thread (D-184).
 */
export function useOpeningFor(
  workspaceId: string,
  threadId: string,
  override: {
    skippable: boolean;
    onNewSession: (() => Promise<void>) | undefined;
  },
) {
  const opening = useOpening(workspaceId, threadId);
  if (override.onNewSession !== undefined) {
    return { ...noOpening, onNewThread: override.onNewSession };
  }
  return override.skippable ? opening : noOpening;
}
