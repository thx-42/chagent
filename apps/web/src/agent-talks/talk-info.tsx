import type { AgentTalk, SidebarMember, ThreadState } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";

/** How far the exchange went, who answers to whom, and the stop button. */
export function TalkInfo({
  talk,
  members,
  state,
  onStop,
  error,
}: {
  talk: AgentTalk;
  members: readonly SidebarMember[];
  state: ThreadState | undefined;
  onStop: (runId: string) => void;
  error: Error | null;
}) {
  const { t } = useTranslation("rooms");
  const running = state?.runs.find((run) => run.status === "running");
  const names = talk.agents.map(
    (agent) =>
      members.find((member) => member.id === agent.memberId)?.displayName ??
      agent.handle,
  );
  return (
    <aside className="hidden w-64 flex-none flex-col gap-3 border-l border-line bg-surface p-4 lg:flex">
      <h2 className="text-md font-semibold">{t("talks.info")}</h2>
      <p className="text-sm">
        <strong>{t("talks.exchanges")}</strong>{" "}
        {t("talks.count", { count: talk.exchanges, max: talk.maxExchanges })}
      </p>
      <progress
        value={talk.exchanges}
        max={talk.maxExchanges}
        aria-label={t("talks.exchanges")}
        className="w-full accent-accent"
      />
      <small className="text-xs text-muted">
        {t("talks.limit", { max: talk.maxExchanges })}
      </small>
      <p className="text-sm">
        {t("talks.between", { first: names[0], second: names[1] })}
      </p>
      <Button
        variant="secondary"
        disabled={running === undefined}
        onClick={() => {
          if (running) onStop(running.id);
        }}
      >
        {t("talks.stop")}
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(error)}
        </p>
      ) : null}
    </aside>
  );
}
