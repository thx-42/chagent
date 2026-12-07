import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { parseDiffTab, splitPath } from "./git/git-model.ts";
import { Icon, paths } from "./icons.tsx";

/** The open files and diffs, 34 px high; the active one is lifted with a 2 px accent line. */
export function EditorTabs({
  paths: open,
  active,
  dirty,
  onSelect,
  onClose,
}: {
  paths: readonly string[];
  active: string | null;
  dirty: ReadonlySet<string>;
  onSelect: (path: string) => void;
  onClose: (path: string) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <div className="flex h-[34px] flex-none overflow-hidden border-b border-line bg-panel">
      {open.map((path) => {
        const isActive = path === active;
        const unsaved = dirty.has(path);
        const diff = parseDiffTab(path);
        const title =
          diff === null
            ? splitPath(path).name
            : t(diff.staged ? "ide.git.diffStaged" : "ide.git.diffChanges", {
                name: splitPath(diff.path).name,
              });
        return (
          <div
            key={path}
            className={cn(
              "relative flex h-[34px] items-center gap-2 border-r border-line px-3 text-[13px] whitespace-nowrap text-ink-2",
              isActive &&
                "-mb-px h-[35px] bg-bg text-ink shadow-[inset_0_2px_0_var(--accent)]",
            )}
          >
            <button
              type="button"
              className="flex items-center gap-2"
              onClick={() => onSelect(path)}
            >
              <span className="t3 flex">
                <Icon d={paths.file} size={14} />
              </span>
              {title}
            </button>
            {unsaved ? (
              <span
                role="img"
                aria-label={t("ide.unsaved")}
                className="dot warn size-1.5"
              />
            ) : (
              <button
                type="button"
                className="t3 ml-0.5 flex"
                aria-label={t("ide.close", {
                  name: diff === null ? path : title,
                })}
                onClick={() => onClose(path)}
              >
                <Icon d={paths.close} size={14} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
