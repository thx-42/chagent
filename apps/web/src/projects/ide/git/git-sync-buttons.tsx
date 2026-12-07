import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../../../settings/errors.ts";
import { Icon } from "../icons.tsx";
import { useGitRemote } from "./git-queries.ts";
import { useDismiss } from "./menu-hooks.ts";

type Ids = { workspaceId: string; projectId: string };
type Remote = ReturnType<typeof useGitRemote>;

const fetchPath = "M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14";
const pushPath = "M12 20V9M7.5 13.5L12 9l4.5 4.5M5 4h14";
const morePath = "M6 12h.01M12 12h.01M18 12h.01";

/** Pull is less frequent than fetch: it waits behind « ⋯ ». */
function MoreMenu({ remote }: { remote: Remote }) {
  const { t } = useTranslation("projects");
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(close);
  return (
    <div ref={ref} className="relative flex-none">
      <button
        type="button"
        className="icon-btn size-[30px]"
        aria-label={t("ide.git.moreActions")}
        title={t("ide.git.moreActions")}
        aria-expanded={open}
        onClick={() => setOpen((old) => !old)}
      >
        <Icon d={morePath} />
      </button>
      {open ? (
        <div className="pop absolute top-full right-0 z-30 mt-1.5 flex w-40 flex-col p-1">
          <button
            type="button"
            className="row min-h-8 rounded-sm px-2.5 text-left text-[13px]"
            disabled={remote.isPending}
            onClick={() => {
              close();
              remote.mutate("pull");
            }}
          >
            {t("ide.git.pull")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Fetch and Push under the branch; each one is a click that allows the next Git access (D-154). */
export function GitSyncButtons({ workspaceId, projectId }: Ids) {
  const { t } = useTranslation("projects");
  const remote = useGitRemote(workspaceId, projectId);
  const running = remote.isPending ? remote.variables : null;
  const button = (action: "fetch" | "push", path: string) => (
    <button
      type="button"
      className="btn btn-sm flex-1 gap-1.5 disabled:opacity-60"
      disabled={remote.isPending}
      aria-busy={running === action}
      onClick={() => remote.mutate(action)}
    >
      <Icon d={path} size={13} />
      {t(running === action ? `ide.git.${action}Busy` : `ide.git.${action}`)}
    </button>
  );
  return (
    <>
      <div className="flex gap-2">
        {button("fetch", fetchPath)}
        {button("push", pushPath)}
        <MoreMenu remote={remote} />
      </div>
      {running === "pull" ? (
        <p className="t3 text-xs" aria-live="polite">
          {t("ide.git.pullBusy")}
        </p>
      ) : null}
      {remote.isError ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(remote.error)}
        </p>
      ) : null}
    </>
  );
}
