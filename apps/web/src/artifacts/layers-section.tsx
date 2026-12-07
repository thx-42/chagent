import type { Canvas } from "@chagent/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ButtonMenu } from "../app-views/menu.tsx";
import { tellBoard } from "./design-bridge.ts";
import { Icon } from "./design-icons.tsx";
import type { DesignState } from "./design-queries.ts";
import { LayersTree } from "./layers-panel.tsx";
import type { DesignEditor } from "./use-design-editor.ts";
import type { DesignOps } from "./use-design-ops.ts";

const typing = /^(input|textarea|select)$/i;

/** Delete or Backspace removes the picked element, but never while typing. */
export function useRemoveKey(editor: DesignEditor, ops: DesignOps | undefined) {
  const picked = editor.picked;
  useEffect(() => {
    if (!picked || !ops) return;
    const listen = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (typing.test(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      editor.setPicked(undefined);
      void ops.structure(picked.board, { op: "remove", id: picked.id });
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [picked, ops, editor]);
}

/** The layers of the board at hand, foldable, at the top of the panel. */
export function LayersSection({
  canvas,
  design,
  editor,
  ops,
}: {
  canvas: Canvas;
  design: DesignState | undefined;
  editor: DesignEditor;
  ops: DesignOps;
}) {
  const { t } = useTranslation("artifacts");
  const [open, setOpen] = useState(true);
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const board = editor.picked?.board ?? chosen ?? canvas.boards[0]?.file;
  if (board === undefined || !design) return null;
  const titleOf = (file: string) =>
    canvas.boards.find((each) => each.file === file)?.title ?? file;
  const done = () => editor.setPicked(undefined);
  return (
    <section className="grid gap-1 border-b border-line px-3 py-2">
      <div className="flex h-6 items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex items-center gap-1 text-xs font-semibold text-ink-2"
        >
          <span className={open ? "" : "-rotate-90"}>
            <Icon name="chevron" size={14} />
          </span>
          {t("design.layers.title")}
        </button>
        {canvas.boards.length > 1 ? (
          <ButtonMenu
            label={t("design.layers.board")}
            className="btn btn-ghost btn-sm max-w-32"
            entries={canvas.boards.map((each) => ({
              label: each.title,
              onSelect: () => setChosen(each.file),
            }))}
          >
            <span className="truncate">{titleOf(board)}</span>
            <Icon name="chevron" size={14} />
          </ButtonMenu>
        ) : null}
      </div>
      {open ? (
        <LayersTree
          layers={design.layers[board] ?? []}
          selected={
            editor.picked?.board === board ? editor.picked.id : undefined
          }
          actions={{
            onPick: (id) =>
              tellBoard(editor.frameOf(board), { kind: "pickId", id }),
            onHide: (id, hidden) =>
              void ops.structure(board, { op: "hide", id, hidden }),
            onRename: (id, name) =>
              void ops.structure(board, { op: "rename", id, name }),
            onDuplicate: (id) => {
              done();
              void ops.structure(board, { op: "duplicate", id });
            },
            onRemove: (id) => {
              done();
              void ops.structure(board, { op: "remove", id });
            },
          }}
        />
      ) : null}
    </section>
  );
}
