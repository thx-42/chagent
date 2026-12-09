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
import { CardSessions } from "../code/card-sessions.tsx";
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

const closeIcon = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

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
    <header className="flex items-start gap-3 px-6 pb-3.5 pt-[22px]">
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
          className="input h-11 border-transparent px-2.5 text-[21px] font-semibold tracking-[-0.02em]"
        />
      </label>
      <button
        type="button"
        aria-label={t("board.card.close")}
        onClick={onClose}
        className="icon-btn flex-none"
      >
        {closeIcon}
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
    <label className="flex items-center gap-2 text-[13px]">
      <span className="eyebrow w-[76px]">{t("board.card.column")}</span>
      <select
        value={columnId}
        aria-label={t("board.card.column")}
        onChange={(event) => onChange(event.target.value)}
        className="input h-8 min-w-0 flex-1 text-[13px]"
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
  workspaceId,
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
  workspaceId: string;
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
      <div className="flex min-h-0 flex-1 flex-col gap-[22px] overflow-y-auto px-6 pt-1.5">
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
        <CardSessions workspaceId={workspaceId} card={card} />
        <CardActivity
          activity={card.activity}
          members={members}
          groups={groups}
        />
      </div>
      {error ? (
        <p
          role="alert"
          className="border-t border-line px-6 py-2 text-[13px] text-danger"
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
        className="absolute inset-0 z-10 cursor-default bg-bg/70"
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
        className="pop absolute inset-y-0 right-0 z-20 flex w-[min(640px,100%)] flex-col rounded-l-lg rounded-r-none border-r-0 bg-panel focus-visible:outline-none"
      >
        {card.data ? (
          <PanelContent
            workspaceId={workspaceId}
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
          <header className="flex items-center gap-2 px-6 py-4">
            <p className="t3 min-w-0 flex-1 text-[13px]">
              {card.error ? errorText(card.error) : t("board.card.loading")}
            </p>
            <button
              type="button"
              aria-label={t("board.card.close")}
              onClick={onClose}
              className="icon-btn"
            >
              {closeIcon}
            </button>
          </header>
        )}
      </aside>
    </>
  );
}
