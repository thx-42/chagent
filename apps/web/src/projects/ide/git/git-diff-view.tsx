import { GIT_DIFF_PAGE_LINES } from "@chagent/shared";
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { currentLocale } from "../../../i18n/i18n.ts";
import { errorText } from "../../../settings/errors.ts";
import { GitDiffBar } from "./git-diff-bar.tsx";
import { DiffRows } from "./git-diff-rows.tsx";
import {
  type DiffWindow,
  hasMoreAfter,
  hasMoreBefore,
  sideBySideRows,
  windowEnd,
} from "./git-diff-window.ts";
import { changeList, diffStaged } from "./git-model.ts";
import { useGitStatus } from "./git-queries.ts";
import { useDiffWindow, useScrollAnchor } from "./use-diff-window.ts";

type Props = {
  workspaceId: string;
  projectId: string;
  path: string;
  onOpenDiff: (path: string) => void;
};

/**
 * One file's change under its bar, side by side and read only: the unstaged
 * change while there is one, the staged change once all is staged. Read again
 * from the top whenever the file's status changes.
 */
export function GitDiffView(props: Props) {
  const status = useGitStatus(props.workspaceId, props.projectId);
  const entries = useMemo(
    () => changeList(status.data?.files ?? []),
    [status.data?.files],
  );
  const entry = entries.find((one) => one.path === props.path);
  const staged = diffStaged(entry);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <GitDiffBar {...props} entries={entries} />
      {status.data === undefined && !status.isError ? null : (
        <DiffSides
          key={`${props.path}|${entry?.letter}|${entry?.checked}`}
          {...props}
          staged={staged}
        />
      )}
    </div>
  );
}

const count = (value: number) =>
  new Intl.NumberFormat(currentLocale()).format(value);

function DiffSides(props: Props & { staged: boolean }) {
  const { t } = useTranslation("projects");
  const diff = useDiffWindow(props);
  const error =
    diff.error === null ? null : (
      <p role="alert" className="p-4 text-sm text-danger">
        {errorText(diff.error)}
      </p>
    );
  if (diff.window === null) return error;
  if (diff.binary || diff.window.total === 0) {
    return (
      <p className="t3 p-4 text-sm">
        {t(diff.binary ? "ide.git.binary" : "ide.git.noChanges")}
      </p>
    );
  }
  const before = props.staged ? t("ide.git.head") : t("ide.git.index");
  const after = props.staged ? t("ide.git.index") : t("ide.git.worktree");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="t3 mono flex h-[26px] flex-none border-b border-line text-[11.5px]">
        <span className="flex flex-1 items-center border-r border-line px-3">
          {t("ide.git.before", { side: before })}
        </span>
        <span className="flex flex-1 items-center px-3">
          {t("ide.git.after", { side: after })}
        </span>
      </div>
      {error}
      <DiffList
        window={diff.window}
        pending={diff.pending}
        onBefore={diff.loadBefore}
        onAfter={diff.loadAfter}
      />
    </div>
  );
}

/** The rows of the window, with a button above and below for the lines out of it. */
function DiffList(props: {
  window: DiffWindow;
  pending: boolean;
  onBefore: () => void;
  onAfter: () => void;
}) {
  const { t } = useTranslation("projects");
  const view = useRef<HTMLDivElement>(null);
  const hold = useScrollAnchor(view, props.window);
  const rows = useMemo(
    () => sideBySideRows(props.window.lines),
    [props.window.lines],
  );
  const more = (load: () => void) => () => {
    hold();
    load();
  };
  return (
    <div ref={view} className="relative min-h-0 flex-1 overflow-y-auto pt-1.5">
      {hasMoreBefore(props.window) ? (
        <MoreButton
          disabled={props.pending}
          onClick={more(props.onBefore)}
          label={t("ide.git.earlierLines")}
        />
      ) : null}
      <div className="mono text-[13px] leading-5">
        <DiffRows rows={rows} start={props.window.start} />
      </div>
      {hasMoreAfter(props.window) ? (
        <MoreButton
          disabled={props.pending}
          onClick={more(props.onAfter)}
          label={t("ide.git.moreLines", {
            page: count(GIT_DIFF_PAGE_LINES),
            shown: count(windowEnd(props.window)),
            total: count(props.window.total),
          })}
        />
      ) : null}
    </div>
  );
}

function MoreButton(props: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex justify-center py-2">
      <button
        type="button"
        disabled={props.disabled}
        onClick={props.onClick}
        className="btn btn-sm btn-ghost disabled:opacity-40"
      >
        {props.label}
      </button>
    </div>
  );
}
