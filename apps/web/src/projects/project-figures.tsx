import type { Project, ProjectSession, ProjectStats } from "@felis/shared";
import { useTranslation } from "react-i18next";

function Figure({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string | undefined;
}) {
  return (
    <div className="card flex flex-col gap-1 p-4">
      <dt className="t3 text-xs">{label}</dt>
      <dd className="text-2xl font-semibold tracking-[-0.02em]">{value}</dd>
      {hint === undefined ? null : <dd className="t3 text-xs">{hint}</dd>}
    </div>
  );
}

/** « 2 h 05 », « 4 min » or « 12 s » of work. */
function useDuration() {
  const { t } = useTranslation("projects");
  return (ms: number) => {
    const seconds = Math.round(ms / 1000);
    if (seconds < 60) return t("stats.seconds", { seconds });
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return t("stats.minutes", { minutes });
    return t("stats.hours", {
      hours: Math.floor(minutes / 60),
      minutes: String(minutes % 60).padStart(2, "0"),
    });
  };
}

/** A project in figures; a dash while the server has not answered. */
export function ProjectFigures({
  project,
  sessions,
  stats,
}: {
  project: Project;
  sessions: readonly ProjectSession[];
  stats: ProjectStats | undefined;
}) {
  const { t, i18n } = useTranslation("projects");
  const duration = useDuration();
  const compact = new Intl.NumberFormat(i18n.language, {
    notation: "compact",
    maximumFractionDigits: 1,
  });
  const number = (value: number | undefined) =>
    value === undefined ? "–" : compact.format(value);
  const active = sessions.filter((entry) => entry.state === "active");
  const waiting = active.filter((entry) => entry.activity === "waiting").length;
  const merged = sessions.filter((entry) => entry.state === "merged").length;
  const lastActive =
    project.lastActiveAt === null
      ? t("stats.never")
      : new Intl.DateTimeFormat(i18n.language, {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(project.lastActiveAt));
  return (
    <dl className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
      <Figure
        label={t("stats.activeSessions")}
        value={number(active.length)}
        hint={waiting > 0 ? t("waitingCount", { count: waiting }) : undefined}
      />
      <Figure label={t("stats.merged")} value={number(merged)} />
      <Figure label={t("stats.messages")} value={number(stats?.messages)} />
      <Figure
        label={t("stats.turns")}
        value={number(stats?.totals.runs)}
        hint={stats && t("stats.toolCalls", { count: stats.toolCalls })}
      />
      <Figure
        label={t("stats.work")}
        value={stats === undefined ? "–" : duration(stats.workMs)}
      />
      <Figure
        label={t("stats.tokens")}
        value={number(
          stats && stats.totals.inputTokens + stats.totals.outputTokens,
        )}
        hint={
          stats &&
          t("stats.tokensSplit", {
            input: compact.format(stats.totals.inputTokens),
            output: compact.format(stats.totals.outputTokens),
          })
        }
      />
      <Figure label={t("stats.lastActive")} value={lastActive} />
    </dl>
  );
}
