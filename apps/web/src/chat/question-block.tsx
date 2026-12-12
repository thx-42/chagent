import type { ChoicesCard } from "@felis/shared";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";

/** What the agent asks, set apart from what it says. */
export function QuestionBlock({ card }: { card: ChoicesCard }) {
  const { t } = useTranslation("chat");
  return (
    <div
      className={cn(
        "mt-2 w-fit max-w-full rounded-md border border-line border-l-2 border-l-accent bg-panel px-3.5 py-2.5",
        card.dismissed && "border-l-line-2",
      )}
    >
      <p className="eyebrow">
        {card.dismissed ? t("question.skipped") : t("question.label")}
      </p>
      <p className="text-md font-semibold">{card.question}</p>
    </div>
  );
}
