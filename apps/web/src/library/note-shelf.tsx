import type { LibrarySearchHit, NoteSummary } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import { NewNoteDialog } from "./new-note-dialog.tsx";
import { noteFolders } from "./note-path.ts";
import { buildTree, type NoteTreeNode } from "./note-tree.ts";

function TreeList({
  nodes,
  currentPath,
  onOpen,
}: {
  nodes: readonly NoteTreeNode[];
  currentPath: string | undefined;
  onOpen: (path: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-0.5 pl-2 text-sm">
      {nodes.map((node) =>
        node.kind === "folder" ? (
          <li key={`folder:${node.path}`}>
            <details open>
              <summary className="cursor-pointer py-0.5 font-semibold text-muted">
                {node.name}
              </summary>
              <TreeList
                nodes={node.children}
                currentPath={currentPath}
                onOpen={onOpen}
              />
            </details>
          </li>
        ) : (
          <li key={`note:${node.path}`}>
            <button
              type="button"
              aria-current={node.path === currentPath ? "page" : undefined}
              className={cn(
                "w-full rounded-sm px-1 py-0.5 text-left hover:bg-sunken",
                node.path === currentPath && "bg-accent-soft font-semibold",
              )}
              onClick={() => onOpen(node.path)}
            >
              {node.title}
            </button>
          </li>
        ),
      )}
    </ul>
  );
}

function SearchHits({
  hits,
  onOpen,
}: {
  hits: readonly LibrarySearchHit[] | undefined;
  onOpen: (path: string) => void;
}) {
  const { t } = useTranslation(["rooms", "common"]);
  if (hits === undefined) {
    return <p className="text-xs text-muted">{t("common:loading")}</p>;
  }
  if (hits.length === 0) {
    return <p className="text-xs text-muted">{t("notes.searchEmpty")}</p>;
  }
  return (
    <ul className="flex flex-col gap-1">
      {hits.map((hit) => (
        <li key={hit.path}>
          <button
            type="button"
            className="w-full rounded-sm border border-line bg-surface p-2 text-left hover:bg-sunken"
            onClick={() => onOpen(hit.path)}
          >
            <span className="block text-sm font-semibold">{hit.title}</span>
            <span className="line-clamp-2 text-xs text-muted">
              {hit.snippet}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The left column: the notes tree, or the search results while searching. */
export function NoteShelf({
  notes,
  hits,
  searching,
  currentPath,
  createBusy,
  createError,
  onOpen,
  onCreate,
}: {
  notes: readonly NoteSummary[] | undefined;
  hits: readonly LibrarySearchHit[] | undefined;
  searching: boolean;
  currentPath: string | undefined;
  createBusy: boolean;
  createError: unknown;
  onOpen: (path: string) => void;
  onCreate: (path: string) => Promise<boolean>;
}) {
  const { t, i18n } = useTranslation(["rooms", "common"]);
  const [creating, setCreating] = useState(false);
  const tree = buildTree(notes ?? [], i18n.language);
  const create = async (path: string) => {
    const done = await onCreate(path);
    if (done) setCreating(false);
    return done;
  };
  return (
    <nav
      aria-label={t("notes.treeLabel")}
      className="flex w-44 flex-none flex-col gap-2 overflow-y-auto border-r border-line bg-bg p-3"
    >
      {searching ? (
        <SearchHits hits={hits} onOpen={onOpen} />
      ) : (
        <>
          <Button
            variant="secondary"
            className="min-h-0 px-2 py-1 text-xs"
            onClick={() => setCreating(true)}
          >
            {t("notes.new")}
          </Button>
          {creating ? (
            <NewNoteDialog
              folders={noteFolders((notes ?? []).map((entry) => entry.path))}
              busy={createBusy}
              error={createError}
              onCreate={(path) => void create(path)}
              onClose={() => setCreating(false)}
            />
          ) : null}
          {notes === undefined ? (
            <p className="text-xs text-muted">{t("common:loading")}</p>
          ) : tree.length === 0 ? (
            <p className="text-xs text-muted">{t("notes.treeEmpty")}</p>
          ) : (
            <TreeList nodes={tree} currentPath={currentPath} onOpen={onOpen} />
          )}
        </>
      )}
    </nav>
  );
}
