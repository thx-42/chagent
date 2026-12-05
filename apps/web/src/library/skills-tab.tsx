import type { SkillListItem, SkillRevision } from "@chagent/shared";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { cn } from "../lib/cn.ts";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { SkillDetail } from "./skill-detail.tsx";
import { SkillEditor } from "./skill-editor.tsx";
import { dateLabel } from "./skill-format.ts";
import {
  useDeleteSkill,
  useRestoreSkill,
  useSkill,
  useSkillHistory,
  useSkillList,
} from "./skill-queries.ts";

function matching(
  skills: readonly SkillListItem[],
  query: string,
): SkillListItem[] {
  const wanted = query.trim().toLocaleLowerCase();
  if (wanted === "") return [...skills];
  return skills.filter((skill) =>
    `${skill.name} ${skill.description}`.toLocaleLowerCase().includes(wanted),
  );
}

function Centered({
  children,
  danger = false,
}: {
  children: string;
  danger?: boolean;
}) {
  return (
    <div className="flex flex-1 items-center justify-center p-6 text-center text-sm">
      <p
        role={danger ? "alert" : undefined}
        className={danger ? "text-danger" : "text-muted"}
      >
        {children}
      </p>
    </div>
  );
}

function SkillRow({
  skill,
  current,
  onOpen,
}: {
  skill: SkillListItem;
  current: boolean;
  onOpen: (name: string) => void;
}) {
  const { t, i18n } = useTranslation("rooms");
  const author = skill.meta.createdBy ?? skill.meta.updatedBy;
  return (
    <li>
      <button
        type="button"
        aria-current={current ? "page" : undefined}
        onClick={() => onOpen(skill.name)}
        className={cn(
          "flex w-full flex-col gap-0.5 rounded-sm border border-line bg-surface p-2 text-left hover:bg-sunken",
          current && "border-accent bg-accent-soft",
        )}
      >
        <span className="font-mono text-sm font-semibold">{skill.name}</span>
        <span className="line-clamp-1 text-xs text-muted">
          {skill.description}
        </span>
        <span className="text-xs text-muted">
          {author === null
            ? t("library.skills.unknownAuthor")
            : t("library.skills.by", { name: author.name })}
          {skill.meta.updatedAt === null
            ? null
            : ` · ${t("library.skills.modified", {
                date: dateLabel(skill.meta.updatedAt, i18n.language),
              })}`}
        </span>
        <span className="text-xs text-muted">
          {t("library.skills.uses", { count: skill.meta.uses })}
        </span>
      </button>
    </li>
  );
}

function SkillShelf({
  skills,
  error,
  query,
  current,
  onSearch,
  onOpen,
  onNew,
}: {
  skills: readonly SkillListItem[] | undefined;
  error: unknown;
  query: string;
  current: string | undefined;
  onSearch: (value: string) => void;
  onOpen: (name: string) => void;
  onNew: () => void;
}) {
  const { t } = useTranslation(["rooms", "common"]);
  const rows = matching(skills ?? [], query);
  return (
    <nav
      aria-label={t("library.skills.listLabel")}
      className="flex w-56 flex-none flex-col gap-2 overflow-y-auto border-r border-line bg-bg p-3"
    >
      <input
        type="search"
        className={fieldClass}
        aria-label={t("library.skills.searchLabel")}
        placeholder={t("library.skills.searchPlaceholder")}
        value={query}
        onChange={(event) => onSearch(event.target.value)}
      />
      <Button variant="secondary" onClick={onNew}>
        {t("library.skills.new")}
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(error)}
        </p>
      ) : null}
      {skills === undefined ? (
        <p className="text-xs text-muted">{t("common:loading")}</p>
      ) : skills.length === 0 ? (
        <p className="text-xs text-muted">{t("library.skills.empty")}</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-muted">{t("library.skills.searchEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {rows.map((skill) => (
            <SkillRow
              key={skill.name}
              skill={skill}
              current={skill.name === current}
              onOpen={onOpen}
            />
          ))}
        </ul>
      )}
    </nav>
  );
}

function SkillCentre({
  item,
  loading,
  detail,
  history,
  error,
  restoring,
  onEdit,
  onDelete,
  onRestore,
}: {
  item: SkillListItem | undefined;
  loading: boolean;
  detail: ReturnType<typeof useSkill>;
  history: ReturnType<typeof useSkillHistory>;
  error: unknown;
  restoring: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onRestore: (revision: SkillRevision) => void;
}) {
  const { t } = useTranslation(["rooms", "common"]);
  if (item === undefined) {
    return (
      <Centered>
        {loading ? t("common:loading") : t("library.skills.pick")}
      </Centered>
    );
  }
  if (detail.isError) {
    return <Centered danger>{errorText(detail.error)}</Centered>;
  }
  if (detail.data === undefined) {
    return <Centered>{t("common:loading")}</Centered>;
  }
  return (
    <div className="flex flex-col gap-3 p-4">
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(error)}
        </p>
      ) : null}
      <SkillDetail
        skill={detail.data}
        meta={item.meta}
        history={history.data}
        restoring={restoring}
        onEdit={onEdit}
        onDelete={onDelete}
        onRestore={onRestore}
      />
    </div>
  );
}

/** The Skills tab: the list on the left, the open skill on the right. */
export function SkillsTab({
  workspaceId,
  skill,
}: {
  workspaceId: string;
  skill: string | undefined;
}) {
  const { t } = useTranslation("rooms");
  const navigate = useNavigate();
  const list = useSkillList(workspaceId);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ name: string | null } | null>(null);
  const open = editing === null ? (skill ?? null) : null;
  const detail = useSkill(workspaceId, open);
  const history = useSkillHistory(workspaceId, open);
  const remove = useDeleteSkill(workspaceId);
  const restore = useRestoreSkill(workspaceId, open ?? "");
  const go = (name: string | undefined) => {
    setEditing(null);
    void navigate({
      to: "/w/$workspaceId/library",
      params: { workspaceId },
      search:
        name === undefined ? { tab: "skills" } : { tab: "skills", skill: name },
    });
  };
  const destroy = async (name: string) => {
    if (!window.confirm(t("library.skills.deleteConfirm", { name }))) return;
    try {
      await remove.mutateAsync(name);
      go(undefined);
    } catch {
      // The mutation's error is shown beside the skill.
    }
  };
  const item = list.data?.find((entry) => entry.name === open);
  return (
    <div className="flex min-h-0 flex-1">
      <SkillShelf
        skills={list.data}
        error={list.error}
        query={query}
        current={open ?? undefined}
        onSearch={setQuery}
        onOpen={go}
        onNew={() => setEditing({ name: null })}
      />
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        {editing === null ? (
          <SkillCentre
            item={item}
            loading={list.isPending}
            detail={detail}
            history={history}
            error={remove.error ?? restore.error}
            restoring={restore.isPending}
            onEdit={() => {
              if (open !== null) setEditing({ name: open });
            }}
            onDelete={() => {
              if (open !== null) void destroy(open);
            }}
            onRestore={(revision) => restore.mutate(revision.id)}
          />
        ) : (
          <div className="p-4">
            <SkillEditor
              key={editing.name ?? "new"}
              workspaceId={workspaceId}
              name={editing.name}
              onClose={(saved) => {
                setEditing(null);
                if (saved === null) go(undefined);
                else if (saved !== undefined) go(saved);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
