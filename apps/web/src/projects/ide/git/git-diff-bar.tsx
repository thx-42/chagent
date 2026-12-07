import { useTranslation } from "react-i18next";
import { Icon, paths } from "../icons.tsx";
import { type GitEntry, neighbour, splitPath } from "./git-model.ts";
import { useGitActions } from "./git-queries.ts";

/** "src › pages › Reservation.tsx", the file name brighter. */
function Crumbs({ path }: { path: string }) {
  const { name, dir } = splitPath(path);
  return (
    <span className="t3 min-w-0 truncate text-xs" title={path}>
      {dir === "" ? null : `${dir.split("/").join(" › ")} › `}
      <span className="t2">{name}</span>
    </span>
  );
}

/**
 * The bar above a diff: where the file sits among the changed ones, the way to
 * the previous and next, and its staging.
 */
export function GitDiffBar(props: {
  workspaceId: string;
  projectId: string;
  path: string;
  entries: GitEntry[];
  onOpenDiff: (path: string) => void;
}) {
  const { t } = useTranslation("projects");
  const { stage, unstage } = useGitActions(props.workspaceId, props.projectId);
  const at = props.entries.findIndex((entry) => entry.path === props.path);
  const entry = props.entries[at];
  const step = (by: 1 | -1) => {
    const next = neighbour(props.entries, props.path, by);
    if (next !== null) props.onOpenDiff(next);
  };
  const staged = entry?.checked === true;
  return (
    <div className="flex h-10 flex-none items-center gap-2.5 border-b border-line pr-3 pl-4">
      <Crumbs path={props.path} />
      <span className="flex-1" />
      {entry === undefined ? null : (
        <>
          <span className="num t2 text-[12.5px]">
            {t("ide.git.position", {
              index: at + 1,
              count: props.entries.length,
            })}
          </span>
          <button
            type="button"
            aria-label={t("ide.git.previous")}
            title={t("ide.git.previous")}
            disabled={at === 0}
            onClick={() => step(-1)}
            className="icon-btn size-[26px] disabled:opacity-40"
          >
            <Icon d={paths.up} size={15} />
          </button>
          <button
            type="button"
            aria-label={t("ide.git.next")}
            title={t("ide.git.next")}
            disabled={at === props.entries.length - 1}
            onClick={() => step(1)}
            className="icon-btn size-[26px] disabled:opacity-40"
          >
            <Icon d={paths.down} size={15} />
          </button>
          <span className="mx-1 h-[18px] w-px bg-line-2" />
          <button
            type="button"
            disabled={stage.isPending || unstage.isPending}
            onClick={() => (staged ? unstage : stage).mutate([props.path])}
            className="btn btn-sm gap-1.5"
          >
            <Icon d={staged ? paths.minus : paths.check} size={13} />
            {t(staged ? "ide.git.unstageFile" : "ide.git.stageFile")}
          </button>
        </>
      )}
    </div>
  );
}
