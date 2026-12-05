import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";

/** The canvas tools: select for now, and a button that opens the library. */
export function CanvasTools({
  libraryOpen,
  onToggleLibrary,
}: {
  libraryOpen: boolean;
  onToggleLibrary: () => void;
}) {
  const { t } = useTranslation("workflows");
  return (
    <div className="flow-tools" role="toolbar" aria-label={t("tools.label")}>
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9"
        aria-pressed={true}
        aria-label={t("tools.select")}
        title={t("tools.select")}
      >
        <span aria-hidden="true">↖</span>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9"
        aria-expanded={libraryOpen}
        aria-label={t("tools.add")}
        title={t("tools.add")}
        onClick={onToggleLibrary}
      >
        <span aria-hidden="true">+</span>
      </Button>
    </div>
  );
}
