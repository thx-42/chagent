import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { Icon, paths } from "./icons.tsx";

export type IdeView = "files" | "search";

const items = [
  { id: "files", path: paths.files, active: true },
  { id: "search", path: paths.search, active: true },
  { id: "git", path: paths.branch, active: false },
  { id: "agents", path: paths.agents, active: false },
] as const;

function ActivityButton(props: {
  label: string;
  path: string;
  active: boolean;
  current?: boolean | undefined;
  soon: string;
  onClick?: (() => void) | undefined;
}) {
  return (
    <button
      type="button"
      aria-label={props.label}
      title={props.active ? props.label : props.soon}
      disabled={!props.active}
      aria-pressed={props.active ? props.current === true : undefined}
      onClick={props.onClick}
      className={cn(
        "relative flex size-11 items-center justify-center",
        props.current === true && "text-ink",
        props.current === false && "text-ink-2",
        !props.active && "text-ink-3 opacity-60",
      )}
    >
      {props.current === true ? (
        <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-xs bg-accent" />
      ) : null}
      <Icon d={props.path} size={20} />
    </button>
  );
}

/** The 44 px strip of views. Files and search exist so far. */
export function ActivityBar(props: {
  view: IdeView;
  onView: (view: IdeView) => void;
}) {
  const { t } = useTranslation("projects");
  const soon = t("ide.soon");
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
          active={item.active}
          current={
            item.id === "files" || item.id === "search"
              ? item.id === props.view
              : undefined
          }
          onClick={
            item.id === "files" || item.id === "search"
              ? () => props.onView(item.id)
              : undefined
          }
          soon={soon}
        />
      ))}
      <span className="flex-1" />
      <ActivityButton
        label={t("ide.views.settings")}
        path={paths.settings}
        active={false}
        soon={soon}
      />
    </nav>
  );
}
