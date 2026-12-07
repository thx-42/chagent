import type {
  Board,
  BoardCard,
  CardAssignee,
  OrgGroup,
  SidebarMember,
} from "@chagent/shared";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import "../org/org-tree.css";
import { Face } from "../picker/face.tsx";
import { Button } from "../ui/button.tsx";

const tag =
  "inline-flex items-center gap-1.5 rounded-sm border border-line px-2 py-0.5 text-xs";

function Assignee({
  assignee,
  members,
  groups,
}: {
  assignee: CardAssignee;
  members: readonly SidebarMember[];
  groups: readonly OrgGroup[];
}) {
  if (assignee.kind === "member") {
    const member = members.find((entry) => entry.id === assignee.memberId);
    return member ? (
      <span className="flex min-w-0 max-w-40 items-center">
        <Face one={member} size={20} />
      </span>
    ) : null;
  }
  const group = groups.find((entry) => entry.id === assignee.groupId);
  return group ? (
    <span className={`org-${group.color} ${tag}`}>
      <span aria-hidden className="org-dot h-2.5 w-2.5 rounded-full" />
      {group.name}
    </span>
  ) : null;
}

function CardBody({
  card,
  members,
  groups,
}: {
  card: BoardCard;
  members: readonly SidebarMember[];
  groups: readonly OrgGroup[];
}) {
  const { t } = useTranslation("rooms");
  const checklist = card.checklist;
  return (
    <>
      <span className="text-sm font-semibold">{card.title}</span>
      <span className="flex w-full items-center gap-2">
        {checklist.total > 0 ? (
          <span
            title={t("board.card.checklist", {
              done: checklist.done,
              total: checklist.total,
            })}
            className={cn(
              "text-xs",
              checklist.done === checklist.total ? "text-ok" : "text-muted",
            )}
          >
            ☑ {checklist.done}/{checklist.total}
          </span>
        ) : null}
        {card.comments > 0 ? (
          <span
            title={t("board.card.commentCount", { count: card.comments })}
            className="text-xs text-muted"
          >
            💬 {card.comments}
          </span>
        ) : null}
        <span className="ml-auto flex min-w-0 items-center justify-end gap-1">
          {card.assignees.map((assignee) => (
            <Assignee
              key={
                assignee.kind === "member"
                  ? `member:${assignee.memberId}`
                  : `group:${assignee.groupId}`
              }
              assignee={assignee}
              members={members}
              groups={groups}
            />
          ))}
        </span>
      </span>
    </>
  );
}

/** A card in its column: draggable, clickable to open it (D-132). */
export function BoardCardTile({
  card,
  members,
  groups,
  onOpen,
}: {
  card: BoardCard;
  members: readonly SidebarMember[];
  groups: readonly OrgGroup[];
  onOpen: (cardId: string) => void;
}) {
  const { t } = useTranslation("rooms");
  const sortable = useSortable({ id: card.id });
  return (
    <div
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Transform.toString(sortable.transform),
        transition: sortable.transition,
      }}
    >
      <button
        type="button"
        {...sortable.attributes}
        {...sortable.listeners}
        onClick={() => onOpen(card.id)}
        aria-label={t("board.card.open", { title: card.title })}
        className={cn(
          "flex w-full cursor-grab touch-none flex-col items-start gap-2 rounded-sm border border-line bg-surface p-3 text-left shadow-sm hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:cursor-grabbing",
          sortable.isDragging && "opacity-50",
        )}
      >
        <CardBody card={card} members={members} groups={groups} />
      </button>
    </div>
  );
}

/** The card shown under the pointer while it is dragged. */
export function CardGhost({
  card,
  members,
  groups,
}: {
  card: BoardCard;
  members: readonly SidebarMember[];
  groups: readonly OrgGroup[];
}) {
  return (
    <div className="flex w-64 flex-col items-start gap-2 rounded-sm border border-accent bg-surface p-3 shadow-soft">
      <CardBody card={card} members={members} groups={groups} />
    </div>
  );
}

/** The archived cards, read-only, each one restorable. */
export function ArchivedCards({
  board,
  busy,
  onRestore,
}: {
  board: Board;
  busy: boolean;
  onRestore: (cardId: string) => void;
}) {
  const { t } = useTranslation("rooms");
  if (board.cards.length === 0) {
    return <p className="p-6 text-sm text-muted">{t("board.archivedEmpty")}</p>;
  }
  return (
    <ul className="grid list-none gap-2 p-4 sm:grid-cols-2 xl:grid-cols-3">
      {board.cards.map((card) => {
        const column = board.columns.find(
          (entry) => entry.id === card.columnId,
        );
        return (
          <li
            key={card.id}
            className="flex flex-col gap-2 rounded-sm border border-line bg-surface p-3"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-sm font-semibold">{card.title}</h2>
              {column ? (
                <small className="text-xs text-muted">{column.name}</small>
              ) : null}
            </div>
            <Button
              variant="secondary"
              className="min-h-8 self-start px-3"
              disabled={busy}
              onClick={() => onRestore(card.id)}
            >
              {t("board.restore")}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
