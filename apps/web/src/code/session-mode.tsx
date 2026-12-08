import { type ProjectSession, sessionModeSchema } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { useSetMode } from "./sessions-queries.ts";

/** What the session may do without asking, one of four (D-176). */
export function SessionMode({
  workspaceId,
  session,
}: {
  workspaceId: string;
  session: ProjectSession;
}) {
  const { t } = useTranslation("projects");
  const set = useSetMode(workspaceId, session);
  return (
    <select
      aria-label={t("code.mode.label")}
      title={t(`code.mode.hints.${session.mode}`)}
      className="chip h-6 text-[12px]"
      value={session.mode}
      disabled={session.state !== "active" || set.isPending}
      onChange={(event) =>
        set.mutate(sessionModeSchema.parse(event.target.value))
      }
    >
      {sessionModeSchema.options.map((mode) => (
        <option key={mode} value={mode}>
          {t(`code.mode.${mode}`)}
        </option>
      ))}
    </select>
  );
}
