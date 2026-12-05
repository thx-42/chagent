import { type PresenceChoice, presenceChoiceSchema } from "@chagent/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ButtonMenu } from "../app-views/menu.tsx";

/** One's own photo: opens the choice of statuses. */
export function StatusMenu({
  current,
  onChoose,
  children,
}: {
  current: PresenceChoice | undefined;
  onChoose: (choice: PresenceChoice) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation("shell");
  return (
    <ButtonMenu
      label={t("status.change")}
      className="rounded-sm p-1 hover:bg-sunken"
      entries={presenceChoiceSchema.options.map((choice) => ({
        label: `${choice === current ? "✓ " : ""}${t(`status.choice.${choice}`)}`,
        onSelect: () => onChoose(choice),
      }))}
    >
      {children}
    </ButtonMenu>
  );
}
