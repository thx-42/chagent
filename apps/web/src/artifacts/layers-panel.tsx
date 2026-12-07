import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ButtonMenu } from "../app-views/menu.tsx";
import { cn } from "../lib/cn.ts";
import { Icon } from "./design-icons.tsx";
import { type LayerRow, layerIcon, layerRows } from "./design-layers.ts";
import type { Layer } from "./design-queries.ts";

export type LayerActions = {
  onPick: (id: number) => void;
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
        if (event.key === "Enter") finish(event.currentTarget.value.trim());
        if (event.key === "Escape") finish(undefined);
      }}
    />
  );
}

function LayerItem({
  row,
  selected,
  renaming,
  actions,
  onRenaming,
}: {
  row: LayerRow;
  selected: boolean;
  renaming: boolean;
  actions: LayerActions;
  onRenaming: (id: number | undefined) => void;
}) {
  const { t } = useTranslation("artifacts");
  const { layer, depth } = row;
  const eye = layer.hidden ? t("design.layers.show") : t("design.layers.hide");
  return (
    <li
      className={cn("row flex h-8 items-center gap-1.5 pr-1", selected && "on")}
      style={{ paddingLeft: 6 + depth * 12 }}
    >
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
          aria-pressed={selected}
          onClick={() => actions.onPick(layer.id)}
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
  selected: number | undefined;
  actions: LayerActions;
}) {
  const { t } = useTranslation("artifacts");
  const [renaming, setRenaming] = useState<number | undefined>(undefined);
  if (layers.length === 0) {
    return <p className="t3 px-2 text-xs">{t("design.layers.empty")}</p>;
  }
  return (
    <ul className="grid max-h-64 gap-px overflow-y-auto">
      {layerRows(layers).map((row) => (
        <LayerItem
          key={row.layer.id}
          row={row}
          selected={row.layer.id === selected}
          renaming={renaming === row.layer.id}
          actions={actions}
          onRenaming={setRenaming}
        />
      ))}
    </ul>
  );
}
