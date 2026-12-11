import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useMe } from "../onboarding/queries.ts";

/**
 * The top of the code space: back to the workspace, whose column is hidden
 * here, the way to all projects, and the two folds (D-218).
 */
export function CodeBar({
  workspaceId,
  folds,
  sideFold,
  onFoldInbox,
  onFoldSide,
}: {
  workspaceId: string;
  /** The folds only mean something where there are columns to fold. */
  folds: boolean;
  /** Set beside a conversation only: nothing else has a right column. */
  sideFold: boolean;
  onFoldInbox: () => void;
  onFoldSide: () => void;
}) {
  const { t } = useTranslation("projects");
  const name = useMe().data?.workspaces.find(
    (entry) => entry.id === workspaceId,
  )?.name;
  return (
    <header className="flex h-11 flex-none items-center gap-2 border-b border-line bg-panel px-2.5">
      {folds ? (
        <button
          type="button"
          className="icon-btn size-7"
          aria-label={t("code.foldInbox")}
          title={t("code.foldInbox")}
          onClick={onFoldInbox}
        >
          ◧
        </button>
      ) : null}
      <Link
        to="/w/$workspaceId"
        params={{ workspaceId }}
        className="btn btn-sm"
      >
        <span aria-hidden="true">←</span> {name ?? t("code.back")}
      </Link>
      <Link
        to="/w/$workspaceId/code"
        params={{ workspaceId }}
        search={{}}
        className="btn btn-sm"
      >
        {t("code.manage")}
      </Link>
      <span className="flex-1" />
      {folds && sideFold ? (
        <button
          type="button"
          className="icon-btn size-7"
          aria-label={t("code.foldSide")}
          title={t("code.foldSide")}
          onClick={onFoldSide}
        >
          ◨
        </button>
      ) : null}
    </header>
  );
}
