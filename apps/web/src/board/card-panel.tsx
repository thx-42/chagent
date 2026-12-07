import type {
  BoardColumn,
  CardDetail,
  OrgGroup,
  SidebarMember,
  UpdateCard,
} from "@chagent/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../app-views/queries.ts";
import { useOrg } from "../org/org-queries.ts";
import { errorText } from "../settings/errors.ts";
import {
  useBoard,
  useCard,
  useChangeCard,
  useDeleteCard,
} from "./board-queries.ts";
import { CardActivity } from "./card-activity.tsx";
import { CardAssignees } from "./card-assignees.tsx";
import { CardDescription } from "./card-description.tsx";
import { CardPanelFooter } from "./card-panel-footer.tsx";

const iconButton =
  "grid size-8 flex-none place-items-center rounded-sm text-lg text-muted hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

function PanelHeader({
  card,
  onRename,
  onClose,
}: {
  card: CardDetail;
  onRename: (title: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("rooms");
  const [title, setTitle] = useState(card.title);
  useEffect(() => setTitle(card.title), [card.title]);
  const save = () => {
    const next = title.trim();
    if (next.length === 0 || next === card.title) {
      setTitle(card.title);
      return;
    }
    onRename(next);
    setTitle(next);
  };
  return (
    <header className="flex items-start gap-2 border-b border-line px-4 py-3">
      <label className="min-w-0 flex-1">
        <span className="sr-only">{t("board.card.title")}</span>
        <input
          value={title}
          maxLength={200}
          aria-label={t("board.card.title")}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={save}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            event.currentTarget.blur();
          }}
          className="w-full rounded-sm border border-transparent bg-transparent px-1 py-0.5 text-xl font-semibold text-ink hover:border-line focus-visible:border-accent focus-visible:outline-none"
        />
      </label>
      <button
        type="button"
        aria-label={t("board.card.close")}
        onClick={onClose}
        className={iconButton}
      >
        ×
      </button>
    </header>
  );
}

function ColumnField({
  columnId,
  columns,
  onChange,
}: {
  columnId: string;
  columns: readonly BoardColumn[];
  onChange: (columnId: string) => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="font-semibold">{t("board.card.column")}</span>
      <select
        value={columnId}
        aria-label={t("board.card.column")}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-8 min-w-0 flex-1 rounded-md border border-line bg-sunken px-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {columns.map((column) => (
          <option key={column.id} value={column.id}>
            {column.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function PanelContent({
  card,
  columns,
  members,
  groups,
  change,
  comment,
  remove,
  error,
  onClose,
}: {
  card: CardDetail;
  columns: readonly BoardColumn[];
  members: readonly SidebarMember[];
  groups: readonly OrgGroup[];
  change: ReturnType<typeof useChangeCard>;
  /** Its own mutation: a move meanwhile must not drop the draft's reset. */
  comment: ReturnType<typeof useChangeCard>;
  remove: ReturnType<typeof useDeleteCard>;
  error: Error | null;
  onClose: () => void;
}) {
  const update = (body: UpdateCard) =>
    change.mutate({ kind: "update", cardId: card.id, body });
  return (
    <>
      <PanelHeader
        card={card}
        onRename={(title) => update({ title })}
        onClose={onClose}
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <ColumnField
          columnId={card.columnId}
          columns={columns}
          onChange={(columnId) =>
            update({ move: { columnId, index: Number.MAX_SAFE_INTEGER } })
          }
        />
        <CardAssignees
          assignees={card.assignees}
          members={members}
          groups={groups}
          disabled={change.isPending}
          onChange={(assignees) => update({ assignees })}
        />
        <CardDescription
          description={card.description}
          onChange={(description) => update({ description })}
        />
        <CardActivity
          activity={card.activity}
          members={members}
          groups={groups}
        />
      </div>
      {error ? (
        <p
          role="alert"
          className="border-t border-line px-4 py-2 text-sm text-danger"
        >
          {errorText(error)}
        </p>
      ) : null}
      <CardPanelFooter
        archived={card.archived}
        pending={change.isPending || comment.isPending || remove.isPending}
        onSend={(body, onSent) =>
          comment.mutate(
            { kind: "comment", cardId: card.id, body: { body } },
            { onSuccess: onSent },
          )
        }
        onArchive={() => update({ archived: !card.archived })}
        onDelete={() => remove.mutate(card.id, { onSuccess: onClose })}
      />
    </>
  );
}

/** A card's detail, over the board, closing on the veil, × or Escape (D-132). */
export function CardPanel({
  workspaceId,
  cardId,
  onClose,
}: {
  workspaceId: string;
  cardId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation("rooms");
  const card = useCard(workspaceId, cardId);
  const board = useBoard(workspaceId, card.data?.boardId);
  const members = useSidebar(workspaceId).data?.members ?? [];
  const groups = useOrg(workspaceId).data?.groups ?? [];
  const change = useChangeCard(workspaceId);
  const comment = useChangeCard(workspaceId);
  const remove = useDeleteCard(workspaceId);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    panel.current?.focus();
  }, []);
  const error = card.error ?? change.error ?? comment.error ?? remove.error;
  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 z-10 cursor-default bg-sunken/70"
      />
      <aside
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t("board.card.panel")}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          onClose();
        }}
        className="absolute inset-y-0 right-0 z-20 flex w-[min(560px,100%)] flex-col border-l border-line bg-surface shadow-soft focus-visible:outline-none"
      >
        {card.data ? (
          <PanelContent
            card={card.data}
            columns={board.data?.columns ?? []}
            members={members}
            groups={groups}
            change={change}
            comment={comment}
            remove={remove}
            error={error}
            onClose={onClose}
          />
        ) : (
          <header className="flex items-center gap-2 border-b border-line px-4 py-3">
            <p className="min-w-0 flex-1 text-sm text-muted">
              {card.error ? errorText(card.error) : t("board.card.loading")}
            </p>
            <button
              type="button"
              aria-label={t("board.card.close")}
              onClick={onClose}
              className={iconButton}
            >
              ×
            </button>
          </header>
        )}
      </aside>
    </>
  );
}
