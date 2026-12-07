import type { GitStatus } from "@chagent/shared";
import { type ReactNode, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/cn.ts";
import { Icon, paths } from "../icons.tsx";
import { BranchMenu } from "./branch-menu.tsx";
import { useGitStatus } from "./git-queries.ts";
import { useDismiss } from "./menu-hooks.ts";

type Ids = { workspaceId: string; projectId: string };

/** A button that opens the branch menu under it; `render` draws the button. */
function WithMenu(
  props: Ids & {
    status: GitStatus;
    className: string;
    render: (button: {
      open: boolean;
      toggle: () => void;
      name: string;
    }) => ReactNode;
  },
) {
  const { t } = useTranslation("projects");
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(close);
  const { status } = props;
  return (
    <div ref={ref} className={props.className}>
      {props.render({
        open,
        toggle: () => setOpen((old) => !old),
        name: status.branch ?? t("ide.git.detached"),
      })}
      {open ? (
        <BranchMenu
          workspaceId={props.workspaceId}
          projectId={props.projectId}
          ahead={status.upstream === null ? null : status.ahead}
          onClose={close}
        />
      ) : null}
    </div>
  );
}

/** The current branch at the top of the Git panel. */
export function BranchSwitcher(props: Ids & { status: GitStatus }) {
  const { t } = useTranslation("projects");
  return (
    <WithMenu
      {...props}
      className="relative min-w-0 flex-1"
      render={(button) => (
        <button
          type="button"
          aria-label={t("ide.git.branch")}
          aria-expanded={button.open}
          onClick={button.toggle}
          className="btn btn-sm w-full min-w-0 justify-start gap-1.5 px-2"
        >
          <Icon d={paths.branch} size={13} />
          <span className="mono min-w-0 flex-1 truncate text-left text-xs">
            {button.name}
          </span>
          <Icon d={paths.down} size={12} />
        </button>
      )}
    />
  );
}

/** The current branch as a chip of the project bar, once the status is known. */
export function ProjectBranch(props: Ids & { running: boolean }) {
  const { t } = useTranslation("projects");
  const status = useGitStatus(props.workspaceId, props.projectId, {
    fast: false,
    enabled: props.running,
  });
  if (!props.running || status.data === undefined) return null;
  return (
    <WithMenu
      {...props}
      status={status.data}
      className="relative inline-flex min-w-0"
      render={(button) => (
        <button
          type="button"
          aria-label={t("ide.git.branch")}
          aria-expanded={button.open}
          onClick={button.toggle}
          className={cn(
            "chip h-[26px]",
            button.open && "border-accent text-ink",
          )}
        >
          <Icon d={paths.branch} size={13} />
          <span className="mono max-w-[220px] truncate text-xs">
            {button.name}
          </span>
          <Icon d={paths.down} size={12} />
        </button>
      )}
    />
  );
}
