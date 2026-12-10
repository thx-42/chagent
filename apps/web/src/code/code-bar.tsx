import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ModeSwitch } from "../app-views/mode-switch.tsx";

/** The top of the code space: the mode switch and the two folds (D-185). */
export function CodeBar({
  workspaceId,
  folds,
  onFoldInbox,
  onFoldSide,
}: {
  workspaceId: string;
  /** The folds only mean something where there are columns to fold. */
  folds: boolean;
  onFoldInbox: () => void;
  onFoldSide: () => void;
}) {
  const { t } = useTranslation("projects");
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
      <ModeSwitch workspaceId={workspaceId} mode="code" className="md:hidden" />
      <span className="flex-1" />
      <Link
        to="/w/$workspaceId/projects"
        params={{ workspaceId }}
        className="btn btn-sm"
      >
        {t("code.manage")}
      </Link>
      {folds ? (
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
