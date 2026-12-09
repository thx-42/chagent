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
    <aside className="hidden w-64 flex-none flex-col gap-3 border-l border-line bg-bg p-4 lg:flex">
      <h2 className="h2">{t("talks.info")}</h2>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="t3">{t("talks.exchanges")}</span>
        <span className="num">
          {t("talks.count", { count: talk.exchanges, max: talk.maxExchanges })}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={t("talks.exchanges")}
        aria-valuenow={talk.exchanges}
        aria-valuemin={0}
        aria-valuemax={talk.maxExchanges}
        className="bar h-1"
      >
        <i
          style={{
            width: `${Math.min(100, (talk.exchanges / talk.maxExchanges) * 100)}%`,
          }}
        />
      </div>
      <p className="t2 text-sm">
        {t("talks.between", { first: names[0], second: names[1] })}
      </p>
      <Button
        variant="danger"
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
