import type { GitStatus } from "@chagent/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../../lib/api.ts";
import { cn } from "../../../lib/cn.ts";
import { errorText } from "../../../settings/errors.ts";
import { Icon, paths } from "../icons.tsx";
import { BranchSwitcher } from "./branch-menu.tsx";
import { GitHistory } from "./git-history.tsx";
import { diffTabKey, type GitEntry, groupStatus } from "./git-model.ts";
import { useGitActions, useGitStatus } from "./git-queries.ts";

type Ids = { workspaceId: string; projectId: string };
type Actions = ReturnType<typeof useGitActions>;

const letterColour: Record<GitEntry["letter"], string> = {
  M: "text-warn",
  A: "text-ok",
  C: "text-ok",
  "?": "text-ok",
  D: "text-danger",
  U: "text-danger",
  R: "text-accent",
};

function FileRow(props: {
  entry: GitEntry;
  on: boolean;
  onOpen: () => void;
  onToggle: () => void;
}) {
  const { t } = useTranslation("projects");
  const { entry } = props;
  const action = entry.staged ? "unstage" : "stage";
  return (
    <div
      className={cn(
        "row group min-h-9 gap-1 rounded-sm py-0.5 pr-1 pl-2",
        props.on && "on",
      )}
    >
      <button
        type="button"
        onClick={props.onOpen}
        title={entry.path}
        className="flex min-w-0 flex-1 items-baseline gap-1.5 text-left text-[13px]"
      >
        <span className="truncate font-medium">{entry.name}</span>
        <span className="t3 min-w-0 flex-1 truncate text-[11px]">
          {entry.dir}
        </span>
      </button>
      <button
        type="button"
        aria-label={t(`ide.git.${action}`, { name: entry.path })}
        title={t(`ide.git.${action}`, { name: entry.path })}
        onClick={props.onToggle}
        className="icon-btn size-6 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
      >
        <Icon d={entry.staged ? paths.minus : paths.plus} size={14} />
      </button>
      <span
        role="img"
        aria-label={t(`ide.git.letters.${entry.letter}`)}
        title={t(`ide.git.letters.${entry.letter}`)}
        className={cn(
          "mono w-3.5 flex-none text-center text-[11px] font-semibold",
          letterColour[entry.letter],
        )}
      >
        {entry.letter}
      </span>
    </div>
  );
}

function FileGroup(props: {
  title: string;
  allLabel: string;
  allIcon: string;
  entries: GitEntry[];
  activeTab: string | null;
  onAll: () => void;
  onToggle: (entry: GitEntry) => void;
  onOpen: (path: string, staged: boolean) => void;
}) {
  if (props.entries.length === 0) return null;
  return (
    <section className="flex flex-col">
      <div className="group flex h-8 items-center gap-1 pt-2 pr-1.5 pl-3">
        <span className="eyebrow flex-1">{props.title}</span>
        <button
          type="button"
          aria-label={props.allLabel}
          title={props.allLabel}
          onClick={props.onAll}
          className="icon-btn size-6 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        >
          <Icon d={props.allIcon} size={14} />
        </button>
        <span className="num t3 text-xs">{props.entries.length}</span>
      </div>
      <div className="flex flex-col gap-px px-1.5">
        {props.entries.map((entry) => (
          <FileRow
            key={entry.path}
            entry={entry}
            on={props.activeTab === diffTabKey(entry.path, entry.staged)}
            onOpen={() => props.onOpen(entry.path, entry.staged)}
            onToggle={() => props.onToggle(entry)}
          />
        ))}
      </div>
    </section>
  );
}

function CommitBox(props: { staged: number; actions: Actions }) {
  const { t } = useTranslation("projects");
  const [message, setMessage] = useState("");
  const { commit } = props.actions;
  const ready = message.trim() !== "" && props.staged > 0 && !commit.isPending;
  const send = () => {
    if (!ready) return;
    commit.mutate(message.trim(), { onSuccess: () => setMessage("") });
  };
  return (
    <>
      <textarea
        value={message}
        rows={3}
        maxLength={10_000}
        aria-label={t("ide.git.message")}
        placeholder={t("ide.git.message")}
        onChange={(event) => setMessage(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            send();
          }
        }}
        className="textarea mt-1.5 h-[70px] min-h-[70px] resize-none px-2.5 py-2 text-[13px]"
      />
      <button
        type="button"
        disabled={!ready}
        onClick={send}
        className="btn btn-accent w-full disabled:pointer-events-none disabled:opacity-50"
      >
        {props.staged > 0
          ? t("ide.git.commitFiles", { count: props.staged })
          : t("ide.git.commit")}
      </button>
    </>
  );
}

function Changes(props: {
  status: GitStatus;
  actions: Actions;
  activeTab: string | null;
  onOpen: (path: string, staged: boolean) => void;
}) {
  const { t } = useTranslation("projects");
  const { staged, changes } = useMemo(
    () => groupStatus(props.status.files),
    [props.status.files],
  );
  const { stage, unstage } = props.actions;
  const toggle = (entry: GitEntry) =>
    (entry.staged ? unstage : stage).mutate([entry.path]);
  const pathsOf = (entries: GitEntry[]) => [
    ...new Set(entries.map((entry) => entry.path)),
  ];
  return (
    <>
      <FileGroup
        title={t("ide.git.staged")}
        allLabel={t("ide.git.unstageAll")}
        allIcon={paths.minus}
        entries={staged}
        activeTab={props.activeTab}
        onAll={() => unstage.mutate(pathsOf(staged))}
        onToggle={toggle}
        onOpen={props.onOpen}
      />
      <FileGroup
        title={t("ide.git.changes")}
        allLabel={t("ide.git.stageAll")}
        allIcon={paths.plus}
        entries={changes}
        activeTab={props.activeTab}
        onAll={() => stage.mutate(pathsOf(changes))}
        onToggle={toggle}
        onOpen={props.onOpen}
      />
      {staged.length + changes.length === 0 ? (
        <p className="t3 px-3 pt-4 text-xs">{t("ide.git.clean")}</p>
      ) : null}
    </>
  );
}

function Sync({ status }: { status: GitStatus }) {
  const { t } = useTranslation("projects");
  if (status.upstream === null) return null;
  const counts = { ahead: status.ahead, behind: status.behind };
  return (
    <span
      className="mono t3 text-xs whitespace-nowrap"
      title={t("ide.git.syncTitle", counts)}
    >
      {t("ide.git.sync", counts)}
    </span>
  );
}

/** The Git view: branch, commit box, staged and unstaged files, then the history. */
export function GitPanel(
  props: Ids & {
    activeTab: string | null;
    onOpenDiff: (path: string, staged: boolean) => void;
  },
) {
  const status = useGitStatus(props.workspaceId, props.projectId);
  const actions = useGitActions(props.workspaceId, props.projectId);
  const failed = [actions.commit, actions.stage, actions.unstage].find(
    (mutation) => mutation.isError,
  );
  const noRepository =
    status.error instanceof ApiError &&
    status.error.code === "GIT_NO_REPOSITORY";
  const data = status.data;
  const staged = data === undefined ? 0 : groupStatus(data.files).staged.length;
  return (
    <aside className="flex min-h-0 w-[248px] flex-none flex-col border-r border-line bg-panel text-[13px]">
      {noRepository ? (
        <p className="t3 px-4 pt-6 text-center text-xs">
          {errorText(status.error)}
        </p>
      ) : status.isError ? (
        <p role="alert" className="p-3 text-xs text-danger">
          {errorText(status.error)}
        </p>
      ) : data === undefined ? null : (
        <>
          <div className="flex flex-none flex-col gap-2 px-3 pt-3">
            <div className="flex items-center gap-2">
              <BranchSwitcher {...props} branch={data.branch} />
              <Sync status={data} />
            </div>
            <CommitBox staged={staged} actions={actions} />
            {failed?.error ? (
              <p role="alert" className="text-xs text-danger">
                {errorText(failed.error)}
              </p>
            ) : null}
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-2">
            <Changes
              status={data}
              actions={actions}
              activeTab={props.activeTab}
              onOpen={props.onOpenDiff}
            />
            <GitHistory {...props} />
          </div>
        </>
      )}
    </aside>
  );
}
