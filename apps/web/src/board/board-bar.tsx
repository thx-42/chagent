import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";

/** The board's title, its count and the archived cards switch. */
export function BoardBar({
  switcher,
  count,
  archived,
  error,
  onToggle,
}: {
  /** The board shown, and the menu to change it. */
  switcher: ReactNode;
  count: number;
  archived: boolean;
  error: Error | null;
  onToggle: () => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-1.5 text-sm">
      <h1 className="text-base font-bold">{t("board.title")}</h1>
      <span aria-hidden="true" className="text-muted">
        /
      </span>
      {switcher}
      <span className="text-muted">{t("board.cardCount", { count })}</span>
      <Button
        variant="secondary"
        className="ml-auto min-h-8 px-3"
        aria-pressed={archived}
        onClick={onToggle}
      >
        {t(archived ? "board.showBoard" : "board.showArchived")}
      </Button>
      {error ? (
        <p role="alert" className="w-full text-sm text-danger">
          {errorText(error)}
        </p>
      ) : null}
    </header>
  );
}
