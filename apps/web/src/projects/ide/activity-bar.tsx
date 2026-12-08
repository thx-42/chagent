import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { Icon, paths } from "./icons.tsx";

export type IdeView = "files" | "search" | "git" | "agents";

const items = [
  { id: "files", path: paths.files },
  { id: "search", path: paths.search },
  { id: "git", path: paths.branch },
  { id: "agents", path: paths.agents },
] as const;

function ActivityButton(props: {
  label: string;
  path: string;
  current?: boolean | undefined;
  badge?: number | undefined;
  busy?: boolean | undefined;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={props.label}
      title={props.label}
      aria-pressed={props.current}
      onClick={props.onClick}
      className={cn(
        "relative flex size-11 items-center justify-center",
        props.current === true ? "text-ink" : "text-ink-2",
      )}
    >
      {props.current === true ? (
        <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-xs bg-accent" />
      ) : null}
      <Icon d={props.path} size={20} />
      {props.badge ? (
        <span className="num absolute top-[5px] right-[5px] flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-accent-strong px-[3px] text-[10px] text-white">
          {props.badge}
        </span>
      ) : null}
      {props.busy ? (
        <span className="dot busy absolute top-[7px] right-[7px] size-[7px]" />
      ) : null}
    </button>
  );
}

/**
 * The 44 px strip of views. Git counts the changed files; Agents shows a dot
 * while an agent writes. Settings open the project's dialog.
 */
export function ActivityBar(props: {
  view: IdeView;
  gitChanges: number;
  agentsBusy: boolean;
  onView: (view: IdeView) => void;
  onSettings: () => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <nav
      aria-label={t("ide.activity")}
      className="flex w-11 flex-none flex-col border-r border-line bg-panel pt-1"
    >
      {items.map((item) => (
        <ActivityButton
          key={item.id}
          label={t(`ide.views.${item.id}`)}
          path={item.path}
          current={item.id === props.view}
          badge={item.id === "git" ? props.gitChanges : undefined}
          busy={item.id === "agents" && props.agentsBusy}
          onClick={() => props.onView(item.id)}
        />
      ))}
      <span className="flex-1" />
      <ActivityButton
        label={t("ide.views.settings")}
        path={paths.settings}
        onClick={props.onSettings}
      />
    </nav>
  );
}
