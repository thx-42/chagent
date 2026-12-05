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
    <section className="flex flex-col gap-1 text-sm text-muted">
      <p>{created}</p>
      <p>{updated}</p>
    </section>
  );
}

function Usage({ meta, language }: { meta: SkillMeta; language: string }) {
  const { t } = useTranslation("rooms");
  return (
    <p className="text-sm">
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
    <li className="flex flex-wrap items-baseline justify-between gap-2 rounded-sm border border-line bg-surface px-2 py-1 text-sm">
      <span className="font-semibold">{user.name}</span>
      <span className="text-xs text-muted">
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
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{t("library.skills.usedBy")}</h3>
      {users.length === 0 ? (
        <p className="text-sm text-muted">{t("library.skills.usedByEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-1">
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
    <article className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-mono text-xl font-bold">{skill.name}</h2>
          <p className="text-sm text-muted">{skill.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            className="min-h-0 px-2 py-1 text-xs"
            onClick={onEdit}
          >
            {t("library.skills.edit")}
          </Button>
          <Button
            variant="ghost"
            className="min-h-0 px-2 py-1 text-xs"
            onClick={onDelete}
          >
            {t("library.skills.delete")}
          </Button>
        </div>
      </header>
      <NoteMarkdown
        body={skill.body}
        links={[]}
        onOpen={() => undefined}
        onCreate={() => undefined}
      />
      <Authors meta={meta} language={i18n.language} />
      <Usage meta={meta} language={i18n.language} />
      <Users users={meta.usedBy} language={i18n.language} />
      <SkillHistory
        skillName={skill.name}
        revisions={history}
        restoring={restoring}
        onRestore={onRestore}
      />
    </article>
  );
}
