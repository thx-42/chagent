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
    <li className="row relative ml-[18px] min-h-[38px] flex-wrap justify-between gap-2 px-2 py-1.5">
      <span
        aria-hidden="true"
        className="absolute top-3.5 -left-[18px] size-[9px] rounded-full bg-line-2 shadow-[0_0_0_3px_var(--bg)]"
      />
      <div className="min-w-0">
        <p className="text-[13px] font-medium">
          {t(`library.skills.actions.${revision.action}`)}
        </p>
        <p className="t3 text-xs">
          {t("library.skills.historyLine", {
            name: author,
            date: dateLabel(revision.createdAt, i18n.language),
          })}
        </p>
      </div>
      {revision.action === "delete" ? null : (
        <Button
          variant="ghost"
          className="btn-sm"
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
    <section className="flex flex-col">
      <h3 className="eyebrow px-2.5 pb-2">{t("library.skills.history")}</h3>
      {revisions === undefined ? (
        <p className="t3 px-2.5 text-sm">{t("common:loading")}</p>
      ) : revisions.length === 0 ? (
        <p className="t3 px-2.5 text-sm">{t("library.skills.historyEmpty")}</p>
      ) : (
        <ul className="relative flex flex-col before:absolute before:top-[18px] before:bottom-[18px] before:left-1 before:w-px before:bg-line-2">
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
