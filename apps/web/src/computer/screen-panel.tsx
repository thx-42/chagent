import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import { useComputer, useComputerControl } from "./queries.ts";

import { Screen } from "./screen.tsx";

/** The agent's screen beside the conversation, with the take-over controls. */
export function ScreenPanel({
  agentId,
  agentName,
  onClose,
  className = "md:w-[520px] md:border-l",
}: {
  agentId: string;
  agentName: string;
  onClose: () => void;
  /** Its size and edges where it is placed: beside the messages by default. */
  className?: string;
}) {
  const { t } = useTranslation("computer");
  const status = useComputer(agentId).data;
  const control = useComputerControl(agentId);
  const frame = useRef<HTMLDivElement>(null);
  const held = status?.takenOver ?? false;
  return (
    <aside
      aria-label={t("panel.title", { name: agentName })}
      className={`flex min-h-0 flex-none flex-col border-line bg-bg ${className}`}
    >
      <header
        className={`flex flex-wrap items-center gap-2 border-b px-3 py-2 ${held ? "border-accent bg-accent-soft" : "border-line bg-surface"}`}
      >
        <div className="mr-auto min-w-0">
          <h2 className="truncate text-sm font-semibold">
            {held
              ? t("panel.held", { name: agentName })
              : t("panel.title", { name: agentName })}
          </h2>
          <small className={held ? "text-xs text-muted" : "text-xs text-ok"}>
            {held
              ? t("panel.heldHint")
              : t(`panel.state.${status?.state ?? "absent"}`)}
          </small>
        </div>
        <Button
          variant="secondary"
          className="min-h-9 px-3"
          onClick={() => void frame.current?.requestFullscreen()}
        >
          {t("panel.fullscreen")}
        </Button>
        <Button
          variant={held ? "secondary" : "primary"}
          className="min-h-9 px-3"
          disabled={control.isPending}
          onClick={() => control.mutate({ action: held ? "give" : "take" })}
        >
          {t(held ? "panel.give" : "panel.take")}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("panel.close")}
          onClick={onClose}
        >
          ×
        </Button>
      </header>
      <div ref={frame} className="m-3 aspect-[16/10] border border-ink">
        <Screen agentId={agentId} control={held} className="h-full w-full" />
      </div>
    </aside>
  );
}
