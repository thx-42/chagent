import type {
  Board,
  BoardColumn as ColumnData,
  OrgGroup,
  SidebarMember,
} from "@chagent/shared";
import type {
  DraggableAttributes,
  DraggableSyntheticListeners,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { ButtonMenu } from "../app-views/menu.tsx";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import { BoardCardTile } from "./board-card-tile.tsx";

const topColors = [
  "border-t-line",
  "border-t-accent",
  "border-t-warn",
  "border-t-ok",
];

type Drag = {
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners;
};

function ColumnHeader({
  column,
  count,
  onEdit,
  onDelete,
  drag,
}: {
  column: ColumnData;
  count: number;
  onEdit: () => void;
  onDelete: () => void;
  drag: Drag;
}) {
  const { t } = useTranslation("rooms");
  return (
    <header className="flex items-start gap-2 border-b border-line p-2">
      <button
        type="button"
        {...drag.attributes}
        {...drag.listeners}
        aria-label={t("board.column.drag", { name: column.name })}
        className="min-w-0 flex-1 cursor-grab touch-none text-left"
      >
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-bold">{column.name}</span>
          <span className="text-xs text-muted">{count}</span>
        </span>
        {column.description.length > 0 ? (
          <span className="line-clamp-2 block text-xs text-muted">
            {column.description}
          </span>
        ) : null}
      </button>
      <ButtonMenu
        label={t("board.column.actions", { name: column.name })}
        className="rounded-sm p-1 text-muted hover:bg-sunken hover:text-ink"
        entries={[
          { label: t("board.column.rename"), onSelect: onEdit },
          {
            label: t("board.column.delete"),
            danger: true,
            onSelect: onDelete,
          },
        ]}
      >
        ⋯
      </ButtonMenu>
    </header>
  );
}

function AddCard({
  columnId,
  onAdd,
}: {
  columnId: string;
  onAdd: (columnId: string, title: string) => void;
}) {
  const { t } = useTranslation("rooms");
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);
  const commit = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    onAdd(columnId, trimmed);
    setTitle("");
  };
  return (
    <div className="border-t border-line p-2">
      {editing ? (
        <input
          ref={input}
          aria-label={t("board.addCardPlaceholder")}
          placeholder={t("board.addCardPlaceholder")}
          value={title}
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit();
            } else if (event.key === "Escape") {
              setEditing(false);
              setTitle("");
            }
          }}
          className={fieldClass}
        />
      ) : (
        <Button
          variant="ghost"
          className="w-full justify-start px-2 text-muted"
          onClick={() => setEditing(true)}
        >
          {t("board.addCard")}
        </Button>
      )}
    </div>
  );
}

/** « + Colonne » : a new column, named inline; its description starts empty. */
export function AddColumn({
  onCreate,
  pending,
}: {
  onCreate: (name: string) => void;
  pending: boolean;
}) {
  const { t } = useTranslation("rooms");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);
  const commit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreate(trimmed);
    setEditing(false);
    setName("");
  };
  if (!editing) {
    return (
      <div className="shrink-0 self-start">
        <Button
          variant="secondary"
          className="min-h-9 px-3"
          onClick={() => setEditing(true)}
        >
          {t("board.addColumn")}
        </Button>
      </div>
    );
  }
  return (
    <div className="w-56 shrink-0 self-start">
      <input
        ref={input}
        aria-label={t("board.newColumn")}
        placeholder={t("board.newColumn")}
        value={name}
        maxLength={40}
        disabled={pending}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          } else if (event.key === "Escape") {
            setEditing(false);
            setName("");
          }
        }}
        className={fieldClass}
      />
    </div>
  );
}

/** One column, full height, its cards scrolling inside it (D-132). */
export function BoardColumn({
  board,
  column,
  index,
  members,
  groups,
  onOpen,
  onEdit,
  onDelete,
  onAddCard,
}: {
  board: Board;
  column: ColumnData;
  index: number;
  members: readonly SidebarMember[];
  groups: readonly OrgGroup[];
  onOpen: (cardId: string) => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddCard: (columnId: string, title: string) => void;
}) {
  const sortable = useSortable({ id: column.id });
  const cards = board.cards.filter((card) => card.columnId === column.id);
  const top = topColors[index % topColors.length] ?? "border-t-line";
  return (
    <section
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Transform.toString(sortable.transform),
        transition: sortable.transition,
      }}
      className={cn(
        "flex w-72 shrink-0 flex-col rounded-md border border-t-[3px] border-line bg-bg",
        top,
        sortable.isDragging && "opacity-60",
      )}
    >
      <ColumnHeader
        column={column}
        count={cards.length}
        onEdit={onEdit}
        onDelete={onDelete}
        drag={{
          attributes: sortable.attributes,
          listeners: sortable.listeners,
        }}
      />
      <SortableContext
        items={cards.map((card) => card.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
          {cards.map((card) => (
            <BoardCardTile
              key={card.id}
              card={card}
              members={members}
              groups={groups}
              onOpen={onOpen}
            />
          ))}
        </div>
      </SortableContext>
      <AddCard columnId={column.id} onAdd={onAddCard} />
    </section>
  );
}
