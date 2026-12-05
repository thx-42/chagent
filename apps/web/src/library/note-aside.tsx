import type { Note } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { errorText } from "../settings/errors.ts";
import { LinkGraph } from "./link-graph.tsx";
import { useNoteGraph } from "./queries.ts";

/** The right column: backlinks, then the note's place in the link graph. */
export function NoteAside({
  workspaceId,
  note,
  onOpen,
  onCreate,
}: {
  workspaceId: string;
  note: Note;
  onOpen: (path: string) => void;
  onCreate: (target: string) => void;
}) {
  const { t } = useTranslation(["rooms", "common"]);
  const graph = useNoteGraph(workspaceId, note.path);
  return (
    <aside className="hidden w-[216px] flex-none flex-col gap-3 overflow-y-auto border-l border-line bg-bg p-4 lg:flex">
      <section>
        <h2 className="text-sm font-semibold">{t("notes.backlinks")}</h2>
        {note.backlinks.length === 0 ? (
          <p className="mt-2 text-xs text-muted">{t("notes.noBacklinks")}</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {note.backlinks.map((backlink) => (
              <li key={backlink.path}>
                <button
                  type="button"
                  className="text-left text-accent underline underline-offset-2"
                  onClick={() => onOpen(backlink.path)}
                >
                  {backlink.title}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="text-sm font-semibold">{t("notes.graph")}</h2>
        {graph.data === undefined ? (
          <p className="mt-2 text-xs text-muted">
            {graph.isError ? errorText(graph.error) : t("common:loading")}
          </p>
        ) : (
          <LinkGraph
            graph={graph.data}
            currentPath={note.path}
            onOpen={onOpen}
            onCreate={onCreate}
          />
        )}
      </section>
    </aside>
  );
}
