import type { BoardSummary } from "@chagent/shared";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog, NameField } from "../app-views/form-dialog.tsx";
import { errorText } from "../settings/errors.ts";
import { useChangeBoard } from "./board-queries.ts";

type Dialog = "create" | "rename" | "delete";

const itemClass =
  "flex h-8 cursor-pointer select-none items-center gap-2 rounded-sm px-2.5 text-[13px] outline-none data-[disabled]:cursor-default data-[highlighted]:bg-hover data-[disabled]:text-ink-3";

const chevron = (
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
    className="text-ink-3"
  >
    <path d="M7 10l5 5 5-5" />
  </svg>
);

/** Creates a board, or renames the current one. */
function BoardNameDialog({
  workspaceId,
  current,
  onDone,
  onClose,
}: {
  workspaceId: string;
  /** The board renamed; none for a new one. */
  current?: BoardSummary | undefined;
  onDone: (boardId: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("rooms");
  const change = useChangeBoard(workspaceId);
  const [name, setName] = useState(current?.name ?? "");
  const canSubmit = name.trim().length > 0;
  return (
    <FormDialog
      title={t(current ? "board.boards.renameTitle" : "board.boards.newTitle")}
      submitLabel={t(current ? "board.boards.rename" : "board.boards.create")}
      canSubmit={canSubmit}
      state={{
        isPending: change.isPending,
        error: change.error ? new Error(errorText(change.error)) : null,
      }}
      onSubmit={() =>
        change.mutate(
          current
            ? {
                kind: "update",
                boardId: current.id,
                body: { name: name.trim() },
              }
            : { kind: "create", body: { name: name.trim() } },
          {
            onSuccess: ({ boards }) =>
              onDone(current?.id ?? boards.at(-1)?.id ?? ""),
          },
        )
      }
      onClose={onClose}
    >
      <NameField
        label={t("board.boards.name")}
        value={name}
        onChange={setName}
        maxLength={60}
      />
    </FormDialog>
  );
}

/** Deletes the current board, with its columns and cards. */
function BoardDeleteDialog({
  workspaceId,
  current,
  cards,
  onDone,
  onClose,
}: {
  workspaceId: string;
  current: BoardSummary;
  cards: number;
  onDone: (boardId: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("rooms");
  const change = useChangeBoard(workspaceId);
  return (
    <FormDialog
      danger
      title={t("board.boards.deleteTitle", { name: current.name })}
      submitLabel={t("board.boards.delete")}
      state={{
        isPending: change.isPending,
        error: change.error ? new Error(errorText(change.error)) : null,
      }}
      onSubmit={() =>
        change.mutate(
          { kind: "delete", boardId: current.id },
          { onSuccess: ({ boards }) => onDone(boards[0]?.id ?? "") },
        )
      }
      onClose={onClose}
    >
      <p className="text-sm">
        {t("board.boards.deleteHelp", { count: cards })}
      </p>
    </FormDialog>
  );
}

/** The board shown, and the menu to switch, add, rename or delete one (D-133). */
export function BoardSwitcher({
  workspaceId,
  boards,
  current,
  cards,
  onSelect,
}: {
  workspaceId: string;
  boards: readonly BoardSummary[];
  current: BoardSummary;
  /** The cards of the current board, told before deleting it. */
  cards: number;
  onSelect: (boardId: string) => void;
}) {
  const { t } = useTranslation("rooms");
  const [dialog, setDialog] = useState<Dialog>();
  const close = () => setDialog(undefined);
  const done = (boardId: string) => {
    close();
    onSelect(boardId);
  };
  return (
    <>
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger
          aria-label={t("board.boards.switch", { name: current.name })}
          className="btn btn-ghost -ml-1.5 h-8 gap-1 px-2.5 text-[17px] font-semibold text-ink"
        >
          {current.name}
          {chevron}
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="start"
            sideOffset={4}
            className="pop z-30 min-w-56 p-1 text-ink"
          >
            <DropdownMenu.RadioGroup
              value={current.id}
              onValueChange={onSelect}
            >
              {boards.map((board) => (
                <DropdownMenu.RadioItem
                  key={board.id}
                  value={board.id}
                  className={itemClass}
                >
                  <span className="w-3 text-accent">
                    <DropdownMenu.ItemIndicator>●</DropdownMenu.ItemIndicator>
                  </span>
                  {board.name}
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Item
              className={itemClass}
              onSelect={() => setDialog("create")}
            >
              {t("board.boards.new")}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={itemClass}
              onSelect={() => setDialog("rename")}
            >
              {t("board.boards.renameItem", { name: current.name })}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={`${itemClass} text-danger`}
              disabled={boards.length < 2}
              onSelect={() => setDialog("delete")}
            >
              {t(
                boards.length < 2
                  ? "board.boards.lastBoard"
                  : "board.boards.deleteItem",
                { name: current.name },
              )}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {dialog === "create" || dialog === "rename" ? (
        <BoardNameDialog
          workspaceId={workspaceId}
          current={dialog === "rename" ? current : undefined}
          onDone={done}
          onClose={close}
        />
      ) : null}
      {dialog === "delete" ? (
        <BoardDeleteDialog
          workspaceId={workspaceId}
          current={current}
          cards={cards}
          onDone={done}
          onClose={close}
        />
      ) : null}
    </>
  );
}
