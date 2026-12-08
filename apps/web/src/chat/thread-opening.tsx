import { useTranslation } from "react-i18next";
import {
  newThread,
  temporaryThread,
  useEnterThread,
} from "../app-views/branch-api.ts";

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

export const noOpening = { onNewThread: undefined, onTemporary: undefined };

/** What `/new` and `/temp` do from this conversation. */
export function useOpening(workspaceId: string, threadId: string) {
  const enter = useEnterThread(workspaceId);
  return {
    onNewThread: async (name: string | undefined) =>
      enter((await newThread(threadId, name)).id),
    onTemporary: async () => enter((await temporaryThread(threadId)).id),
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
    return { onNewThread: override.onNewSession, onTemporary: undefined };
  }
  return override.skippable ? opening : noOpening;
}
