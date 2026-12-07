import type { GitBranches } from "@chagent/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/cn.ts";
import { errorText } from "../../../settings/errors.ts";
import { Icon, paths } from "../icons.tsx";
import { filterBranches } from "./git-model.ts";
import { useGitActions, useGitBranches } from "./git-queries.ts";
import { RelativeTime } from "./relative-time.tsx";

type Branch = GitBranches["branches"][number];

function BranchRow(props: {
  branch: Branch;
  current: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <button
      type="button"
      onClick={props.onPick}
      aria-current={props.current ? "true" : undefined}
      className="row min-h-[34px] w-full gap-2.5 rounded-sm px-2.5 py-1 text-left text-[13px]"
    >
      <span className="t3 flex">
        <Icon d={paths.branch} size={14} />
      </span>
      <span
        className={cn(
          "mono min-w-0 flex-1 truncate text-[12.5px]",
          props.current && "text-ink",
        )}
      >
        {props.branch.name}
      </span>
      {props.current ? (
        <span
          role="img"
          aria-label={t("ide.git.branches.current")}
          className="flex text-accent"
        >
          <Icon d={paths.check} size={14} />
        </span>
      ) : props.branch.lastCommitDate === "" ? null : (
        <span className="t3 text-xs">
          <RelativeTime date={props.branch.lastCommitDate} />
        </span>
      )}
    </button>
  );
}

function Group(props: {
  title: string;
  branches: Branch[];
  current: string | null;
  onPick: (name: string) => void;
}) {
  if (props.branches.length === 0) return null;
  return (
    <>
      <div className="eyebrow px-2.5 pt-2 pb-1">{props.title}</div>
      {props.branches.map((branch) => (
        <BranchRow
          key={`${branch.remote}:${branch.name}`}
          branch={branch}
          current={!branch.remote && branch.name === props.current}
          onPick={() => props.onPick(branch.name)}
        />
      ))}
    </>
  );
}

/** Closes on Escape and on a click outside the menu. */
function useDismiss(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [onClose]);
  return ref;
}

/** The branch menu: search, local then remote branches, and creation of a new one. */
function BranchMenu(props: {
  workspaceId: string;
  projectId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation("projects");
  const [query, setQuery] = useState("");
  const branches = useGitBranches(props.workspaceId, props.projectId, true);
  const { checkout } = useGitActions(props.workspaceId, props.projectId);
  const list = branches.data?.branches;
  const shown = useMemo(() => filterBranches(list ?? [], query), [list, query]);
  const current = branches.data?.current ?? null;
  const pick = (branch: string, create: boolean) =>
    checkout.mutate({ branch, create }, { onSuccess: props.onClose });
  const error = branches.error ?? checkout.error;
  return (
    <div className="pop absolute top-full left-0 z-30 mt-1.5 flex max-h-[420px] w-[380px] flex-col p-2">
      <div className="relative mb-1.5">
        <span className="t3 absolute top-2.5 left-2.5 flex">
          <Icon d={paths.search} size={15} />
        </span>
        <input
          // biome-ignore lint/a11y/noAutofocus: opening the menu is a request to type.
          autoFocus
          value={query}
          maxLength={200}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && shown.create !== null) {
              pick(shown.create, true);
            }
          }}
          placeholder={t("ide.git.branches.search")}
          aria-label={t("ide.git.branches.search")}
          className="input pl-[34px]"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Group
          title={t("ide.git.branches.local")}
          branches={shown.local}
          current={current}
          onPick={(name) => pick(name, false)}
        />
        <Group
          title={t("ide.git.branches.remote")}
          branches={shown.remote}
          current={current}
          onPick={(name) => pick(name, false)}
        />
        {list !== undefined &&
        shown.local.length + shown.remote.length === 0 ? (
          <p className="t3 px-2.5 py-2 text-xs">{t("ide.git.branches.none")}</p>
        ) : null}
      </div>
      {error === null ? null : (
        <p role="alert" className="px-2.5 py-1.5 text-xs text-danger">
          {errorText(error)}
        </p>
      )}
      {shown.create === null ? null : (
        <>
          <div className="divider mx-0.5 my-2" />
          <button
            type="button"
            disabled={checkout.isPending}
            onClick={() => shown.create !== null && pick(shown.create, true)}
            className="row min-h-9 w-full gap-2.5 rounded-sm px-2.5 py-1 text-left text-[13px] text-accent"
          >
            <Icon d={paths.plus} size={15} />
            <span className="truncate">
              {t("ide.git.branches.create", { name: shown.create })}
            </span>
          </button>
        </>
      )}
    </div>
  );
}

/** The current branch as a button that opens the branch menu under it. */
export function BranchSwitcher(props: {
  workspaceId: string;
  projectId: string;
  branch: string | null;
}) {
  const { t } = useTranslation("projects");
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(close);
  return (
    <div ref={ref} className="relative min-w-0 flex-1">
      <button
        type="button"
        aria-label={t("ide.git.branch")}
        aria-expanded={open}
        onClick={() => setOpen((old) => !old)}
        className="btn btn-sm w-full min-w-0 justify-start gap-1.5 px-2"
      >
        <Icon d={paths.branch} size={13} />
        <span className="mono min-w-0 flex-1 truncate text-left text-xs">
          {props.branch ?? t("ide.git.detached")}
        </span>
        <Icon d={paths.down} size={12} />
      </button>
      {open ? (
        <BranchMenu
          workspaceId={props.workspaceId}
          projectId={props.projectId}
          onClose={close}
        />
      ) : null}
    </div>
  );
}
