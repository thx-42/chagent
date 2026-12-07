import type { GitStatus } from "@chagent/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../../lib/api.ts";
import { cn } from "../../../lib/cn.ts";
import { errorText } from "../../../settings/errors.ts";
import { BranchSwitcher } from "./branch-button.tsx";
import { GitHistory } from "./git-history.tsx";
import {
  allChecked,
  changeList,
  diffTabKey,
  type GitEntry,
  stagedCount,
} from "./git-model.ts";
import { useGitActions, useGitStatus } from "./git-queries.ts";
import { GitSyncButtons } from "./git-sync-buttons.tsx";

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

/** A checkbox that also shows the "mixed" state, which HTML only sets from script. */
function CheckBox(props: {
  checked: boolean | "mixed";
  label: string;
  disabled: boolean;
  onChange: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = props.checked === "mixed";
  }, [props.checked]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={props.label}
      title={props.label}
      checked={props.checked === true}
      disabled={props.disabled}
      onChange={props.onChange}
      className="m-0 size-3.5 flex-none accent-accent"
    />
  );
}

function FileRow(props: {
  entry: GitEntry;
  on: boolean;
  busy: boolean;
  onOpen: () => void;
  onToggle: () => void;
}) {
  const { t } = useTranslation("projects");
  const { entry } = props;
  return (
    <div
      className={cn(
        "row min-h-11 items-center gap-2 rounded-sm px-2 py-[5px]",
        props.on && "on",
      )}
    >
      <CheckBox
        checked={entry.checked}
        label={t("ide.git.stage", { name: entry.path })}
        disabled={props.busy}
        onChange={props.onToggle}
      />
      <button
        type="button"
        onClick={props.onOpen}
        title={entry.path}
        className="min-w-0 flex-1 text-left"
      >
        <span className="flex items-center gap-1.5 text-[13px]">
          <span className="truncate font-medium">{entry.name}</span>
          <span
            role="img"
            aria-label={t(`ide.git.letters.${entry.letter}`)}
            title={t(`ide.git.letters.${entry.letter}`)}
            className={cn(
              "mono flex-none text-[11px] font-semibold",
              letterColour[entry.letter],
            )}
          >
            {entry.letter}
          </span>
        </span>
        {entry.dir === "" ? null : (
          <span className="t3 block truncate text-[11px]">{entry.dir}</span>
        )}
      </button>
    </div>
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

/** The changed files, each with its box: checked is staged, unchecked is not. */
function Changes(props: {
  entries: GitEntry[];
  actions: Actions;
  activeTab: string | null;
  onOpen: (path: string) => void;
}) {
  const { t } = useTranslation("projects");
  const { entries } = props;
  const { stage, unstage } = props.actions;
  const busy = stage.isPending || unstage.isPending;
  if (entries.length === 0) {
    return <p className="t3 px-3 pt-4 text-xs">{t("ide.git.clean")}</p>;
  }
  const all = allChecked(entries);
  const every = entries.map((entry) => entry.path);
  return (
    <section className="flex flex-col">
      <div className="flex items-center gap-2 pt-2 pr-3 pb-1.5 pl-3.5">
        <CheckBox
          checked={all}
          label={t("ide.git.stageAll")}
          disabled={busy}
          onChange={() => (all === true ? unstage : stage).mutate(every)}
        />
        <span className="eyebrow flex-1">{t("ide.git.changes")}</span>
        <span className="num t3 text-xs">{entries.length}</span>
      </div>
      <div className="flex flex-col gap-px px-1.5">
        {entries.map((entry) => (
          <FileRow
            key={entry.path}
            entry={entry}
            busy={busy}
            on={props.activeTab === diffTabKey(entry.path)}
            onOpen={() => props.onOpen(entry.path)}
            onToggle={() =>
              (entry.checked === true ? unstage : stage).mutate([entry.path])
            }
          />
        ))}
      </div>
    </section>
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

/** The Git view: branch, commit box, changed files, then the history. */
export function GitPanel(
  props: Ids & {
    activeTab: string | null;
    onOpenDiff: (path: string) => void;
  },
) {
  const status = useGitStatus(props.workspaceId, props.projectId, {
    fast: true,
  });
  const actions = useGitActions(props.workspaceId, props.projectId);
  const failed = [actions.commit, actions.stage, actions.unstage].find(
    (mutation) => mutation.isError,
  );
  const noRepository =
    status.error instanceof ApiError &&
    status.error.code === "GIT_NO_REPOSITORY";
  const data = status.data;
  const entries = useMemo(() => changeList(data?.files ?? []), [data?.files]);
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
              <BranchSwitcher {...props} status={data} />
              <Sync status={data} />
            </div>
            <GitSyncButtons
              workspaceId={props.workspaceId}
              projectId={props.projectId}
            />
            <CommitBox staged={stagedCount(entries)} actions={actions} />
            {failed?.error ? (
              <p role="alert" className="text-xs text-danger">
                {errorText(failed.error)}
              </p>
            ) : null}
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-2">
            <Changes
              entries={entries}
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
