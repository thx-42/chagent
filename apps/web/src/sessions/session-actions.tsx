import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { newThread, useEnterThread } from "../app-views/branch-api.ts";
import { Button } from "../ui/button.tsx";
import { useSummarize } from "./queries.ts";

/** In a conversation's header: sum it up, or start the next one. */
export function SessionActions({
  workspaceId,
  threadId,
}: {
  workspaceId: string;
  threadId: string;
}) {
  const { t } = useTranslation("chat");
  const summarize = useSummarize(workspaceId, threadId);
  const enter = useEnterThread(workspaceId);
  const fresh = useMutation({
    mutationFn: async () => enter((await newThread(threadId)).id),
  });
  const failure = summarize.error ?? fresh.error;
  return (
    <>
      {failure ? (
        <p role="alert" className="max-w-64 truncate text-xs text-danger">
          {failure.message}
        </p>
      ) : null}
      <Button
        size="sm"
        variant="secondary"
        disabled={summarize.isPending}
        onClick={() => summarize.mutate()}
      >
        {summarize.isPending
          ? t("sessions.summarizing")
          : t("sessions.summarize")}
      </Button>
      <Button
        size="sm"
        variant="accent"
        disabled={fresh.isPending}
        onClick={() => fresh.mutate()}
      >
        + {t("sessions.new")}
      </Button>
    </>
  );
}

/** What a session came to, above its messages. */
export function SessionRecap({ summary }: { summary: string }) {
  const { t } = useTranslation("chat");
  return (
    <aside className="mx-auto mt-4 w-[calc(100%-3rem)] max-w-[760px] rounded-md border border-line border-l-2 border-l-accent bg-panel px-3.5 py-2.5">
      <p className="eyebrow">{t("sessions.recap")}</p>
      <p className="text-sm text-ink-2">{summary}</p>
    </aside>
  );
}
