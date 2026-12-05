import type { SkillRevision } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import { dateLabel } from "./skill-format.ts";

function RevisionRow({
  revision,
  skillName,
  restoring,
  onRestore,
}: {
  revision: SkillRevision;
  skillName: string;
  restoring: boolean;
  onRestore: (revision: SkillRevision) => void;
}) {
  const { t, i18n } = useTranslation("rooms");
  const author = revision.author?.name ?? t("library.skills.unknownAuthor");
  const restore = () => {
    if (
      !window.confirm(t("library.skills.restoreConfirm", { name: skillName }))
    )
      return;
    onRestore(revision);
  };
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-line bg-surface p-2">
      <div className="min-w-0">
        <p className="text-sm font-semibold">
          {t(`library.skills.actions.${revision.action}`)}
        </p>
        <p className="text-xs text-muted">
          {t("library.skills.historyLine", {
            name: author,
            date: dateLabel(revision.createdAt, i18n.language),
          })}
        </p>
      </div>
      {revision.action === "delete" ? null : (
        <Button
          variant="secondary"
          className="min-h-0 px-2 py-1 text-xs"
          disabled={restoring}
          onClick={restore}
        >
          {t("library.skills.restore")}
        </Button>
      )}
    </li>
  );
}

/** The skill's latest revisions, newest first, each restorable but a deletion. */
export function SkillHistory({
  skillName,
  revisions,
  restoring,
  onRestore,
}: {
  skillName: string;
  revisions: readonly SkillRevision[] | undefined;
  restoring: boolean;
  onRestore: (revision: SkillRevision) => void;
}) {
  const { t } = useTranslation(["rooms", "common"]);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{t("library.skills.history")}</h3>
      {revisions === undefined ? (
        <p className="text-sm text-muted">{t("common:loading")}</p>
      ) : revisions.length === 0 ? (
        <p className="text-sm text-muted">{t("library.skills.historyEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {revisions.map((revision) => (
            <RevisionRow
              key={revision.id}
              revision={revision}
              skillName={skillName}
              restoring={restoring}
              onRestore={onRestore}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
