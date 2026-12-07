import type { GitCommit } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../../../settings/errors.ts";
import { Icon, paths } from "../icons.tsx";
import { useGitLog } from "./git-queries.ts";
import { RelativeTime } from "./relative-time.tsx";

function CommitRow({ commit }: { commit: GitCommit }) {
  return (
    <div
      className="row min-h-[46px] flex-col items-stretch justify-center gap-0.5 rounded-sm px-2 py-1"
      title={commit.hash}
    >
      <span className="truncate text-[13px]">{commit.subject}</span>
      <span className="t3 flex min-w-0 items-center gap-1.5 text-[11.5px]">
        <span className="truncate">
          {commit.author} · <RelativeTime date={commit.date} />
        </span>
        <span className="flex-1" />
        <span className="mono flex-none text-[11px]">
          {commit.hash.slice(0, 7)}
        </span>
      </span>
      {commit.refs.length === 0 ? null : (
        <span className="flex flex-wrap gap-1 pt-0.5">
          {commit.refs.map((ref) => (
            <span key={ref} className="chip mono h-5 px-1.5 text-[10.5px]">
              {ref}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}

/** The last commits of every branch, folded under the changes. */
export function GitHistory(props: { workspaceId: string; projectId: string }) {
  const { t } = useTranslation("projects");
  const [open, setOpen] = useState(true);
  const log = useGitLog(props.workspaceId, props.projectId, open);
  const commits = log.data?.commits;
  return (
    <section className="flex flex-col">
      <div className="divider mx-3 mt-2.5" />
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((old) => !old)}
        className="flex items-center gap-1 px-3 pt-3 pb-2 text-left"
      >
        <span className="eyebrow flex-1">{t("ide.git.history")}</span>
        <span className="t3 flex">
          <Icon d={open ? paths.down : paths.right} size={14} />
        </span>
      </button>
      {!open ? null : log.isError ? (
        <p role="alert" className="px-3 text-xs text-danger">
          {errorText(log.error)}
        </p>
      ) : commits === undefined ? null : commits.length === 0 ? (
        <p className="t3 px-3 text-xs">{t("ide.git.noCommits")}</p>
      ) : (
        <div className="flex flex-col gap-px px-1.5 pb-2">
          {commits.map((commit) => (
            <CommitRow key={commit.hash} commit={commit} />
          ))}
          {log.data?.truncated ? (
            <p className="t3 px-2 pt-2 text-xs">
              {t("ide.git.historyTruncated")}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
