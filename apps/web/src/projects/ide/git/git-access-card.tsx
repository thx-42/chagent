import type { GitAccessAskView } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { Trans, useTranslation } from "react-i18next";
import { errorText } from "../../../settings/errors.ts";
import { Icon } from "../icons.tsx";
import { accessQueue, commandLabel } from "./git-access-model.ts";
import { useDecideGitAccess, useGitAccess } from "./git-queries.ts";

type Ids = { workspaceId: string; projectId: string };

const lock =
  "M7 11h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3";
const key = "M14 10a4 4 0 1 0-3.5 4L12 15.5h2v2h2v2h3v-3l-5-5.5z";

function Heading({ ask, more }: { ask: GitAccessAskView; more: number }) {
  const { t } = useTranslation("projects");
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-9 flex-none items-center justify-center rounded-[10px] border border-line-2 bg-raised text-ink">
        <Icon d={lock} size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-semibold">
          {t("ide.git.access.title", { host: ask.host })}
        </div>
        <div className="t2 mt-[3px] flex min-w-0 items-center gap-1.5 text-[12.5px]">
          <span
            className="mono flex-none rounded-[5px] bg-raised px-1.5 py-px text-xs text-ink"
            title={ask.command}
          >
            {commandLabel(ask.command)}
          </span>
          {ask.path === null ? null : (
            <>
              <span>·</span>
              <span className="mono truncate text-xs" title={ask.path}>
                {ask.path}
              </span>
            </>
          )}
        </div>
      </div>
      {more > 0 ? (
        <span className="chip num flex-none">
          {t("ide.git.access.more", { count: more })}
        </span>
      ) : null}
    </div>
  );
}

/** Git in the container asks for a credential: allow once or refuse (D-154). */
export function GitAccessCard({ workspaceId, projectId }: Ids) {
  const { t } = useTranslation("projects");
  const asks = useGitAccess(workspaceId, projectId);
  const decide = useDecideGitAccess(workspaceId, projectId);
  const { first, more } = accessQueue(asks.data?.asks ?? []);
  if (first === null) return null;
  const answer = (allow: boolean) =>
    decide.mutate({ askId: first.askId, allow });
  return (
    <div
      role="alertdialog"
      aria-label={t("ide.git.access.title", { host: first.host })}
      className="pop absolute top-16 left-1/2 z-10 flex w-[440px] max-w-[calc(100%-32px)] -translate-x-1/2 flex-col gap-3.5 p-4"
    >
      <Heading ask={first} more={more} />
      {first.keyName === null ? (
        <p className="text-xs text-danger">{t("ide.git.access.noKey")}</p>
      ) : null}
      {decide.isError ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(decide.error)}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          className="btn btn-ghost"
          disabled={decide.isPending}
          onClick={() => answer(false)}
        >
          {t("ide.git.access.refuse")}
        </button>
        {first.keyName === null ? (
          <Link
            to="/w/$workspaceId/projects"
            params={{ workspaceId }}
            className="btn btn-accent"
          >
            {t("ide.git.access.settings")}
          </Link>
        ) : (
          <button
            type="button"
            className="btn btn-accent"
            disabled={decide.isPending}
            onClick={() => answer(true)}
          >
            {t("ide.git.access.allow")}
          </button>
        )}
      </div>
      {first.keyName === null ? null : (
        <div className="t3 flex items-center gap-1.5 border-t border-line pt-2.5 text-xs">
          <Icon d={key} size={13} />
          <Trans
            t={t}
            i18nKey="ide.git.access.key"
            values={{ name: first.keyName }}
            components={{ mono: <span className="mono" /> }}
          />
        </div>
      )}
    </div>
  );
}
