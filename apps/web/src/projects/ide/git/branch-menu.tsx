import type { GitBranches } from "@chagent/shared";
import { useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { cn } from "../../../lib/cn.ts";
import { errorText } from "../../../settings/errors.ts";
import { Icon, paths } from "../icons.tsx";
import { filterBranches } from "./git-model.ts";
import { useGitActions, useGitBranches } from "./git-queries.ts";
import { useInScreen } from "./menu-hooks.ts";
import { RelativeTime } from "./relative-time.tsx";

type Branch = GitBranches["branches"][number];

function BranchRow(props: {
  branch: Branch;
  current: boolean;
  ahead: number | null;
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
        <>
          <span
            role="img"
            aria-label={t("ide.git.branches.current")}
            className="flex text-accent"
          >
            <Icon d={paths.check} size={14} />
          </span>
          {props.ahead === null ? null : (
            <span
              className="t3 text-xs"
              title={t("ide.git.branches.aheadTitle", { count: props.ahead })}
            >
              {t("ide.git.branches.ahead", { ahead: props.ahead })}
            </span>
          )}
        </>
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
  ahead: number | null;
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
          ahead={props.ahead}
          onPick={() => props.onPick(branch.name)}
        />
      ))}
    </>
  );
}

/** The menu's last line: create the typed name, or start naming a new branch. */
function Footer(props: {
  create: string | null;
  naming: boolean;
  current: string | null;
  busy: boolean;
  onCreate: (name: string) => void;
  onName: () => void;
}) {
  const { t } = useTranslation("projects");
  const { create } = props;
  if (create === null && props.naming) return null;
  const from = props.current ?? t("ide.git.detached");
  return (
    <>
      <div className="divider mx-0.5 my-2" />
      <button
        type="button"
        disabled={props.busy}
        onClick={() =>
          create === null ? props.onName() : props.onCreate(create)
        }
        className="row min-h-9 w-full gap-2.5 rounded-sm px-2.5 py-1 text-left text-[13px] text-accent"
      >
        <Icon d={paths.plus} size={15} />
        <span className="truncate">
          {create === null ? (
            <Trans
              t={t}
              i18nKey="ide.git.branches.newFrom"
              values={{ name: from }}
              components={{ mono: <span className="mono text-[12.5px]" /> }}
            />
          ) : (
            t("ide.git.branches.create", { name: create })
          )}
        </span>
      </button>
    </>
  );
}

function Lists(props: {
  shown: ReturnType<typeof filterBranches>;
  loaded: boolean;
  current: string | null;
  ahead: number | null;
  onPick: (name: string) => void;
}) {
  const { t } = useTranslation("projects");
  const { shown } = props;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <Group
        title={t("ide.git.branches.local")}
        branches={shown.local}
        current={props.current}
        ahead={props.ahead}
        onPick={props.onPick}
      />
      <Group
        title={t("ide.git.branches.remote")}
        branches={shown.remote}
        current={props.current}
        ahead={props.ahead}
        onPick={props.onPick}
      />
      {props.loaded && shown.local.length + shown.remote.length === 0 ? (
        <p className="t3 px-2.5 py-2 text-xs">{t("ide.git.branches.none")}</p>
      ) : null}
    </div>
  );
}

/**
 * The branch menu: search, local then remote branches, and creation of a new
 * one. `ahead` is the current branch's lead on its upstream, null without one.
 */
export function BranchMenu(props: {
  workspaceId: string;
  projectId: string;
  ahead: number | null;
  onClose: () => void;
}) {
  const { t } = useTranslation("projects");
  const [query, setQuery] = useState("");
  const [naming, setNaming] = useState(false);
  const branches = useGitBranches(props.workspaceId, props.projectId, true);
  const { checkout } = useGitActions(props.workspaceId, props.projectId);
  const place = useInScreen();
  const list = branches.data?.branches;
  const shown = useMemo(() => filterBranches(list ?? [], query), [list, query]);
  const current = branches.data?.current ?? null;
  const pick = (branch: string, create: boolean) =>
    checkout.mutate({ branch, create }, { onSuccess: props.onClose });
  const error = branches.error ?? checkout.error;
  const label = t(
    naming ? "ide.git.branches.newName" : "ide.git.branches.search",
  );
  return (
    <div
      ref={place.ref}
      style={place.style}
      className="pop absolute top-full left-0 z-30 mt-1.5 flex max-h-[420px] w-[380px] max-w-[calc(100vw-16px)] flex-col p-2"
    >
      <div className="relative mb-1.5">
        <span className="t3 absolute top-2.5 left-2.5 flex">
          <Icon d={naming ? paths.branch : paths.search} size={15} />
        </span>
        <input
          key={naming ? "name" : "search"}
          // biome-ignore lint/a11y/noAutofocus: opening the menu or naming a branch is a request to type.
          autoFocus
          value={query}
          maxLength={200}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && shown.create !== null) {
              pick(shown.create, true);
            }
          }}
          placeholder={label}
          aria-label={label}
          className="input pl-[34px]"
        />
      </div>
      {naming ? null : (
        <Lists
          shown={shown}
          loaded={list !== undefined}
          current={current}
          ahead={props.ahead}
          onPick={(name) => pick(name, false)}
        />
      )}
      {error === null ? null : (
        <p role="alert" className="px-2.5 py-1.5 text-xs text-danger">
          {errorText(error)}
        </p>
      )}
      <Footer
        create={shown.create}
        naming={naming}
        current={current}
        busy={checkout.isPending}
        onCreate={(name) => pick(name, true)}
        onName={() => {
          setQuery("");
          setNaming(true);
        }}
      />
    </div>
  );
}
