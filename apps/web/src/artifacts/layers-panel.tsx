import {
  DndContext,
  pointerWithin,
  useDraggable,
  useDroppable,
} from "@dnd-kit/core";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ButtonMenu } from "../app-views/menu.tsx";
import { cn } from "../lib/cn.ts";
import { Icon } from "./design-icons.tsx";
import { type LayerRow, layerIcon, layerRows } from "./design-layers.ts";
import type { Layer } from "./design-queries.ts";
import { type DropHint, useLayerDrag } from "./layers-drag.ts";

export type LayerActions = {
  /** With Shift, the layer joins or leaves the selection. */
  onPick: (id: number, add: boolean) => void;
  onMove: (id: number, parent: number, index: number) => void;
  onHide: (id: number, hidden: boolean) => void;
  onRename: (id: number, name: string) => void;
  onDuplicate: (id: number) => void;
  onRemove: (id: number) => void;
};

/** A layer's name rewritten in place: Enter saves, Escape leaves. */
function RenameField({
  name,
  onDone,
}: {
  name: string;
  onDone: (name: string | undefined) => void;
}) {
  const { t } = useTranslation("artifacts");
  const input = useRef<HTMLInputElement | null>(null);
  const finished = useRef(false);
  useEffect(() => input.current?.select(), []);
  const finish = (value: string | undefined) => {
    if (finished.current) return;
    finished.current = true;
    onDone(value);
  };
  return (
    <input
      ref={input}
      defaultValue={name}
      maxLength={60}
      aria-label={t("design.layers.name")}
      className="input h-6 min-w-0 flex-1 px-1.5 text-[13px]"
      onBlur={(event) => finish(event.currentTarget.value.trim())}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing)
          finish(event.currentTarget.value.trim());
        if (event.key === "Escape") finish(undefined);
      }}
    />
  );
}

/** Where a dragged layer would go: a line beside the row, or a ring in it. */
function DropMark({ hint, depth }: { hint: DropHint; depth: number }) {
  const refused = hint.drop === "refused";
  if (hint.zone === "inside") {
    return (
      <i
        className={cn(
          "pointer-events-none absolute inset-0 rounded-xs ring-1 ring-inset",
          refused ? "ring-danger" : "ring-accent",
        )}
      />
    );
  }
  const left = 6 + depth * 12;
  return (
    <i
      className={cn(
        "pointer-events-none absolute right-2 h-0.5 rounded-full",
        hint.zone === "before" ? "-top-px" : "-bottom-px",
        refused ? "bg-danger" : "bg-accent",
      )}
      style={{ left }}
    />
  );
}

function LayerItem({
  row,
  selected,
  renaming,
  actions,
  onRenaming,
  hint,
  dragged,
}: {
  row: LayerRow;
  selected: boolean;
  renaming: boolean;
  actions: LayerActions;
  onRenaming: (id: number | undefined) => void;
  hint: DropHint | undefined;
  dragged: boolean;
}) {
  const { t } = useTranslation("artifacts");
  const { layer, depth } = row;
  const drag = useDraggable({ id: String(layer.id), disabled: renaming });
  const drop = useDroppable({ id: String(layer.id) });
  const eye = layer.hidden ? t("design.layers.show") : t("design.layers.hide");
  return (
    <li
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      className={cn(
        "row relative flex h-8 items-center gap-1.5 pr-1",
        selected && "on",
        dragged && "opacity-45",
        hint?.drop === "refused" && "cursor-not-allowed",
      )}
      style={{ paddingLeft: 6 + depth * 12 }}
    >
      {hint ? <DropMark hint={hint} depth={depth} /> : null}
      <span className="t3 flex-none">
        <Icon name={layerIcon(layer.tag)} size={14} />
      </span>
      {renaming ? (
        <RenameField
          name={layer.name}
          onDone={(name) => {
            onRenaming(undefined);
            if (name && name !== layer.name) actions.onRename(layer.id, name);
          }}
        />
      ) : (
        <button
          type="button"
          {...drag.listeners}
          aria-pressed={selected}
          onClick={(event) => actions.onPick(layer.id, event.shiftKey)}
          className={cn(
            "min-w-0 flex-1 truncate text-left text-[13px]",
            layer.hidden && "t3",
          )}
        >
          {layer.name}
        </button>
      )}
      <button
        type="button"
        className="icon-btn size-6"
        aria-label={`${eye} : ${layer.name}`}
        title={eye}
        onClick={() => actions.onHide(layer.id, !layer.hidden)}
      >
        <Icon name={layer.hidden ? "eyeOff" : "eye"} size={14} />
      </button>
      <ButtonMenu
        label={`${t("design.layers.more")} : ${layer.name}`}
        className="icon-btn size-6"
        entries={[
          {
            label: t("design.layers.rename"),
            onSelect: () => onRenaming(layer.id),
          },
          {
            label: t("design.layers.duplicate"),
            onSelect: () => actions.onDuplicate(layer.id),
          },
          {
            label: t("design.layers.remove"),
            danger: true,
            onSelect: () => actions.onRemove(layer.id),
          },
        ]}
      >
        <Icon name="more" size={14} />
      </ButtonMenu>
    </li>
  );
}

/** The board's elements as a tree, to pick, hide, rename, copy or delete. */
export function LayersTree({
  layers,
  selected,
  actions,
}: {
  layers: Layer[];
  /** The picked layers, one or several. */
  selected: number[];
  actions: LayerActions;
}) {
  const { t } = useTranslation("artifacts");
  const [renaming, setRenaming] = useState<number | undefined>(undefined);
  const drag = useLayerDrag(layers, actions.onMove);
  if (layers.length === 0) {
    return <p className="t3 px-2 text-xs">{t("design.layers.empty")}</p>;
  }
  return (
    <DndContext collisionDetection={pointerWithin} {...drag.context}>
      <ul className="grid max-h-64 gap-px overflow-y-auto">
        {layerRows(layers).map((row) => (
          <LayerItem
            key={row.layer.id}
            row={row}
            selected={selected.includes(row.layer.id)}
            renaming={renaming === row.layer.id}
            actions={actions}
            onRenaming={setRenaming}
            hint={
              drag.hint?.target === row.layer.id && drag.dragging !== undefined
                ? drag.hint
                : undefined
            }
            dragged={drag.dragging === row.layer.id}
          />
        ))}
      </ul>
    </DndContext>
  );
}
