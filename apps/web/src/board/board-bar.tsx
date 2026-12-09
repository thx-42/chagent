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
    <header className="flex min-h-16 flex-none flex-wrap items-center gap-3 border-b border-line px-7 py-2">
      <h1 className="h1 text-[20px]">{t("board.title")}</h1>
      <span aria-hidden="true" className="t3 -mx-1">
        /
      </span>
      {switcher}
      <span className="t3 num text-[13px]">
        {t("board.cardCount", { count })}
      </span>
      <Button
        variant="secondary"
        size="sm"
        className="ml-auto"
        aria-pressed={archived}
        onClick={onToggle}
      >
        {t(archived ? "board.showBoard" : "board.showArchived")}
      </Button>
      {error ? (
        <p role="alert" className="w-full text-[13px] text-danger">
          {errorText(error)}
        </p>
      ) : null}
    </header>
  );
}
