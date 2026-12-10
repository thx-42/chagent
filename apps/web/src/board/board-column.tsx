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
import type {
  Board,
  BoardColumn as ColumnData,
  OrgGroup,
  SidebarMember,
} from "@felis/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ButtonMenu } from "../app-views/menu.tsx";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";

const dots = (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12h.01M12 12h.01M19 12h.01" />
  </svg>
);

import { BoardCardTile } from "./board-card-tile.tsx";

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
    <header className="flex items-start gap-2 px-1.5 pb-3">
      <button
        type="button"
        {...drag.attributes}
        {...drag.listeners}
        aria-label={t("board.column.drag", { name: column.name })}
        className="min-w-0 flex-1 cursor-grab touch-none text-left"
      >
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{column.name}</span>
          <span className="t3 num text-[13px]">{count}</span>
        </span>
        {column.description.length > 0 ? (
          <span className="t3 line-clamp-2 block text-xs">
            {column.description}
          </span>
        ) : null}
      </button>
      <ButtonMenu
        label={t("board.column.actions", { name: column.name })}
        className="icon-btn size-[26px]"
        entries={[
          { label: t("board.column.rename"), onSelect: onEdit },
          {
            label: t("board.column.delete"),
            danger: true,
            onSelect: onDelete,
          },
        ]}
      >
        {dots}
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
    <div>
      {editing ? (
        <input
          ref={input}
          aria-label={t("board.addCardPlaceholder")}
          placeholder={t("board.addCardPlaceholder")}
          value={title}
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              commit();
            } else if (event.key === "Escape") {
              setEditing(false);
              setTitle("");
            }
          }}
          className="input"
        />
      ) : (
        <Button
          variant="ghost"
          className="h-8 w-full justify-start text-[13px] text-ink-3"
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
          variant="ghost"
          className="h-9 w-[170px] justify-start border border-dashed border-line-2 text-ink-3"
          onClick={() => setEditing(true)}
        >
          {t("board.addColumn")}
        </Button>
      </div>
    );
  }
  return (
    <div className="w-[170px] shrink-0 self-start">
      <input
        ref={input}
        aria-label={t("board.newColumn")}
        placeholder={t("board.newColumn")}
        value={name}
        maxLength={40}
        disabled={pending}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            commit();
          } else if (event.key === "Escape") {
            setEditing(false);
            setName("");
          }
        }}
        className="input"
      />
    </div>
  );
}

/** One column, full height, its cards scrolling inside it (D-132). */
export function BoardColumn({
  board,
  column,
  members,
  groups,
  onOpen,
  onEdit,
  onDelete,
  onAddCard,
}: {
  board: Board;
  column: ColumnData;
  members: readonly SidebarMember[];
  groups: readonly OrgGroup[];
  onOpen: (cardId: string) => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddCard: (columnId: string, title: string) => void;
}) {
  const sortable = useSortable({ id: column.id });
  const cards = board.cards.filter((card) => card.columnId === column.id);
  return (
    <section
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Transform.toString(sortable.transform),
        transition: sortable.transition,
      }}
      className={cn(
        "flex max-h-full w-[276px] shrink-0 flex-col",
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
        <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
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
      <div className="pt-2">
        <AddCard columnId={column.id} onAdd={onAddCard} />
      </div>
    </section>
  );
}
