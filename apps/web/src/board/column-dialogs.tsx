import type { Board, BoardColumn } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FormDialog,
  fieldClass,
  NameField,
} from "../app-views/form-dialog.tsx";
import { errorText } from "../settings/errors.ts";
import { useChangeColumn } from "./board-queries.ts";

/** A column's name and the description agents read before filing a card. */
export function ColumnEditDialog({
  workspaceId,
  column,
  onClose,
}: {
  workspaceId: string;
  column: BoardColumn;
  onClose: () => void;
}) {
  const { t } = useTranslation("rooms");
  const change = useChangeColumn(workspaceId);
  const [name, setName] = useState(column.name);
  const [description, setDescription] = useState(column.description);
  const canSubmit = name.trim().length > 0 && description.length <= 500;
  return (
    <FormDialog
      wide
      title={t("board.editColumn.title")}
      submitLabel={t("board.editColumn.submit")}
      canSubmit={canSubmit}
      state={{
        isPending: change.isPending,
        error: change.error ? new Error(errorText(change.error)) : null,
      }}
      onSubmit={() => {
        if (!canSubmit) return;
        change.mutate(
          {
            kind: "update",
            columnId: column.id,
            body: {
              name: name.trim(),
              description: description.trim(),
            },
          },
          { onSuccess: onClose },
        );
      }}
      onClose={onClose}
    >
      <NameField
        label={t("board.editColumn.name")}
        value={name}
        onChange={setName}
        maxLength={40}
      />
      <label className="flex flex-col gap-1 text-sm">
        <span>{t("board.editColumn.description")}</span>
        <textarea
          aria-label={t("board.editColumn.description")}
          placeholder={t("board.editColumn.descriptionPlaceholder")}
          value={description}
          maxLength={500}
          rows={4}
          onChange={(event) => setDescription(event.target.value)}
          className={`${fieldClass} py-2`}
        />
      </label>
      <p className="text-xs text-muted">
        {t("board.editColumn.descriptionHelp")}
      </p>
    </FormDialog>
  );
}

/** Deletes a column; its cards go to the column chosen here. */
export function ColumnDeleteDialog({
  workspaceId,
  board,
  column,
  onClose,
}: {
  workspaceId: string;
  board: Board;
  column: BoardColumn;
  onClose: () => void;
}) {
  const { t } = useTranslation("rooms");
  const change = useChangeColumn(workspaceId);
  const cards = board.cards.filter((card) => card.columnId === column.id);
  const others = board.columns.filter((entry) => entry.id !== column.id);
  const [target, setTarget] = useState(others[0]?.id ?? "");
  const needsTarget = cards.length > 0;
  const canSubmit = !needsTarget || target !== "";
  return (
    <FormDialog
      danger
      title={t("board.deleteColumn.title", { name: column.name })}
      submitLabel={t("board.deleteColumn.submit")}
      canSubmit={canSubmit}
      state={{
        isPending: change.isPending,
        error: change.error ? new Error(errorText(change.error)) : null,
      }}
      onSubmit={() => {
        if (!canSubmit) return;
        change.mutate(
          {
            kind: "delete",
            columnId: column.id,
            body: target === "" ? {} : { moveCardsTo: target },
          },
          { onSuccess: onClose },
        );
      }}
      onClose={onClose}
    >
      <p className="text-sm">
        {t(
          needsTarget
            ? "board.deleteColumn.warning"
            : "board.deleteColumn.emptyWarning",
        )}
      </p>
      {needsTarget ? (
        <label className="flex flex-col gap-1 text-sm">
          <span>{t("board.deleteColumn.moveTo")}</span>
          <select
            aria-label={t("board.deleteColumn.moveTo")}
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            className={fieldClass}
          >
            {others.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </FormDialog>
  );
}
