import type {
  Skill,
  SkillMeta,
  SkillRevision,
  SkillUser,
} from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import { NoteMarkdown } from "./note-markdown.tsx";
import { dateLabel } from "./skill-format.ts";
import { SkillHistory } from "./skill-history.tsx";

function Authors({ meta, language }: { meta: SkillMeta; language: string }) {
  const { t } = useTranslation("rooms");
  const created =
    meta.createdAt === null
      ? t("library.skills.createdUnknown")
      : t("library.skills.createdBy", {
          name: meta.createdBy?.name ?? t("library.skills.unknownAuthor"),
          date: dateLabel(meta.createdAt, language),
        });
  const updated =
    meta.updatedAt === null
      ? t("library.skills.updatedUnknown")
      : t("library.skills.updatedBy", {
          name: meta.updatedBy?.name ?? t("library.skills.unknownAuthor"),
          date: dateLabel(meta.updatedAt, language),
        });
  return (
    <section className="t3 flex flex-col gap-1 px-2.5 text-[12.5px]">
      <p>{created}</p>
      <p>{updated}</p>
    </section>
  );
}

function Usage({ meta, language }: { meta: SkillMeta; language: string }) {
  const { t } = useTranslation("rooms");
  return (
    <p className="t2 px-2.5 text-sm">
      {meta.uses === 0 || meta.lastUsedAt === null
        ? t("library.skills.usedNever")
        : t("library.skills.usedTimes", {
            count: meta.uses,
            date: dateLabel(meta.lastUsedAt, language),
          })}
    </p>
  );
}

function UserRow({ user, language }: { user: SkillUser; language: string }) {
  const { t } = useTranslation("rooms");
  return (
    <li className="row min-h-9 flex-wrap justify-between gap-2 px-2.5 py-1.5 text-sm">
      <span className="font-medium">{user.name}</span>
      <span className="t3 text-xs">
        {t("library.skills.usesCount", { count: user.uses })} ·{" "}
        {dateLabel(user.lastUsedAt, language)}
      </span>
    </li>
  );
}

function Users({
  users,
  language,
}: {
  users: readonly SkillUser[];
  language: string;
}) {
  const { t } = useTranslation("rooms");
  return (
    <section className="flex flex-col">
      <h3 className="eyebrow px-2.5 pb-1.5">{t("library.skills.usedBy")}</h3>
      {users.length === 0 ? (
        <p className="t3 px-2.5 text-sm">{t("library.skills.usedByEmpty")}</p>
      ) : (
        <ul className="flex flex-col">
          {users.map((user) => (
            <UserRow key={user.agentId} user={user} language={language} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** The open skill: its body, who wrote it, who uses it and its history. */
export function SkillDetail({
  skill,
  meta,
  history,
  restoring,
  onEdit,
  onDelete,
  onRestore,
}: {
  skill: Skill;
  meta: SkillMeta;
  history: readonly SkillRevision[] | undefined;
  restoring: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onRestore: (revision: SkillRevision) => void;
}) {
  const { t, i18n } = useTranslation("rooms");
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <article className="relative min-w-0 flex-1 overflow-y-auto px-10 pt-8 pb-10">
        <header className="mb-6">
          <div className="mb-3 flex justify-end gap-1.5">
            <Button variant="secondary" className="btn-sm" onClick={onEdit}>
              {t("library.skills.edit")}
            </Button>
            <Button variant="ghost" className="btn-sm" onClick={onDelete}>
              {t("library.skills.delete")}
            </Button>
          </div>
          <h2 className="mono mb-2 text-[28px] leading-tight font-medium tracking-tight">
            {skill.name}
          </h2>
          <p className="t2 text-[15px]">{skill.description}</p>
        </header>
        <NoteMarkdown
          body={skill.body}
          links={[]}
          onOpen={() => undefined}
          onCreate={() => undefined}
        />
      </article>
      <aside
        aria-label={t("library.skills.usedBy")}
        className="flex w-[312px] flex-none flex-col gap-[26px] overflow-y-auto border-l border-line px-4 py-6"
      >
        <Authors meta={meta} language={i18n.language} />
        <Usage meta={meta} language={i18n.language} />
        <Users users={meta.usedBy} language={i18n.language} />
        <SkillHistory
          skillName={skill.name}
          revisions={history}
          restoring={restoring}
          onRestore={onRestore}
        />
      </aside>
    </div>
  );
}
