import { useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { showSide, useSideView } from "../sessions/side-view.ts";

const views = ["sessions", "agents"] as const;

/** Beside the search: what a conversation shows next to it. */
export function SideSwitch() {
  const { t } = useTranslation("shell");
  const { view } = useSideView();
  const path = useRouterState({ select: (state) => state.location.pathname });
  // Only a conversation has something beside it.
  if (!/^\/w\/[^/]+\/t\//.test(path)) return null;
  return (
    <fieldset aria-label={t("side.label")} className="seg flex-none">
      {views.map((entry) => (
        <button
          key={entry}
          type="button"
          aria-pressed={view === entry}
          className={cn(view === entry && "on")}
          onClick={() => showSide(entry)}
        >
          {t(`side.${entry}`)}
        </button>
      ))}
    </fieldset>
  );
}
