import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { Icon, paths } from "./icons.tsx";
import { buildTree, type TreeNode } from "./tree-model.ts";

function Row(props: {
  node: TreeNode;
  depth: number;
  open: ReadonlySet<string>;
  active: string | null;
  onToggle: (path: string) => void;
  onOpen: (path: string) => void;
}) {
  const { node, depth, open, active } = props;
  const isOpen = node.kind === "dir" && open.has(node.path);
  return (
    <>
      <button
        type="button"
        aria-expanded={node.kind === "dir" ? isOpen : undefined}
        style={{ paddingLeft: 10 + depth * 14 }}
        className={cn(
          "row flex h-[26px] items-center gap-1.5 rounded-xs pr-2.5 text-left text-[13px] text-ink-2 whitespace-nowrap",
          node.path === active && "on",
        )}
        onClick={() =>
          node.kind === "dir"
            ? props.onToggle(node.path)
            : props.onOpen(node.path)
        }
      >
        {node.kind === "dir" ? (
          <Icon d={isOpen ? paths.down : paths.right} size={14} />
        ) : (
          <span className="w-3.5 flex-none" />
        )}
        <span className="t3 flex">
          <Icon d={node.kind === "dir" ? paths.folder : paths.file} size={14} />
        </span>
        <span className="truncate">{node.name}</span>
      </button>
      {node.kind === "dir" && isOpen
        ? node.children.map((child) => (
            <Row key={child.path} {...props} node={child} depth={depth + 1} />
          ))
        : null}
    </>
  );
}

/** The files of the project, folders that fold, built from the flat list of paths. */
export function FileTree({
  title,
  files,
  truncated,
  active,
  onOpen,
  onRefresh,
}: {
  title: string;
  files: readonly string[];
  truncated: boolean;
  active: string | null;
  onOpen: (path: string) => void;
  onRefresh: () => void;
}) {
  const { t } = useTranslation("projects");
  const tree = useMemo(() => buildTree(files), [files]);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (path: string) =>
    setOpen((old) => {
      const next = new Set(old);
      if (!next.delete(path)) next.add(path);
      return next;
    });
  return (
    <aside className="flex min-h-0 w-[248px] flex-none flex-col border-r border-line bg-panel text-[13px]">
      <div className="flex h-10 flex-none items-center gap-0.5 pr-1.5 pl-3.5">
        <span className="eyebrow flex-1 truncate">{title}</span>
        <button
          type="button"
          className="icon-btn size-[26px]"
          aria-label={t("ide.refresh")}
          onClick={onRefresh}
        >
          <Icon d={paths.refresh} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto px-1.5 pb-2">
        {tree.map((node) => (
          <Row
            key={node.path}
            node={node}
            depth={0}
            open={open}
            active={active}
            onToggle={toggle}
            onOpen={onOpen}
          />
        ))}
        {truncated ? (
          <p className="t3 px-2.5 pt-2 text-xs">{t("ide.truncated")}</p>
        ) : null}
      </div>
    </aside>
  );
}
