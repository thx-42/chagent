import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import {
  computerScreenUrl,
  screenUrl,
  useComputer,
  useComputerControl,
  useControlComputer,
  useWorkspaceComputers,
} from "./queries.ts";

import { Screen } from "./screen.tsx";

type Common = { onClose: () => void };

type AgentPanel = Common & { agentId: string; agentName: string };
type ComputerPanel = Common & {
  computerId: string;
  computerName: string;
  workspaceId: string;
};

function ScreenPanelView({
  title,
  hint,
  held,
  taking,
  url,
  onTake,
  onClose,
}: {
  title: string;
  hint: string;
  held: boolean;
  taking: boolean;
  url: string;
  onTake: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("computer");
  const frame = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current?.open === false) dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={t("panel.screenLabel")}
      // While the human holds the computer, Escape belongs to it.
      onCancel={(event) => {
        event.stopPropagation();
        if (held) event.preventDefault();
      }}
      // A card may hold this dialog: closing it must not close the card.
      onClose={(event) => {
        event.stopPropagation();
        onClose();
      }}
      className="m-auto h-[92dvh] max-h-none w-[94vw] max-w-none flex-col rounded-md border border-line bg-bg p-0 text-ink shadow-soft backdrop:bg-black/60 open:flex max-md:h-dvh max-md:w-screen max-md:rounded-none"
    >
      <header
        className={`flex flex-wrap items-center gap-2 border-b px-3 py-2 ${held ? "border-accent bg-accent-soft" : "border-line bg-surface"}`}
      >
        <div className="mr-auto min-w-0">
          <h2 className="truncate text-sm font-semibold">{title}</h2>
          <small className={held ? "text-xs text-muted" : "text-xs text-ok"}>
            {hint}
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
          disabled={taking}
          onClick={onTake}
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
      <div ref={frame} className="m-3 flex min-h-0 flex-1 border border-ink">
        <Screen url={url} control={held} className="h-full w-full" />
      </div>
    </dialog>
  );
}

/** The agent's screen over most of the page, with the take-over controls. */
function AgentScreenPanel({ agentId, agentName, onClose }: AgentPanel) {
  const { t } = useTranslation("computer");
  const status = useComputer(agentId).data;
  const control = useComputerControl(agentId);
  const held = status?.takenOver ?? false;
  const shown = status?.computers.find(
    (entry) => entry.id === status.computerId,
  );
  const computer =
    shown === undefined
      ? ""
      : (shown.name ?? t("computers.number", { number: shown.number }));
  return (
    <ScreenPanelView
      title={
        held
          ? t("panel.held", { name: agentName })
          : t(status?.using ? "panel.title" : "panel.idleTitle", {
              name: agentName,
              computer,
            })
      }
      hint={
        held
          ? t("panel.heldHint")
          : t(`panel.state.${status?.state ?? "absent"}`)
      }
      held={held}
      taking={control.isPending}
      url={screenUrl(agentId)}
      onTake={() => control.mutate({ action: held ? "give" : "take" })}
      onClose={onClose}
    />
  );
}

/** A workspace computer's screen, shared by its agents. */
function ComputerScreenPanel({
  computerId,
  computerName,
  workspaceId,
  onClose,
}: ComputerPanel) {
  const { t } = useTranslation("computer");
  const computer = useWorkspaceComputers(workspaceId).data?.computers.find(
    (entry) => entry.id === computerId,
  );
  const control = useControlComputer();
  const held = computer?.takenOver ?? false;
  return (
    <ScreenPanelView
      title={
        held
          ? t("panel.held", { name: computerName })
          : t("panel.computerTitle", { name: computerName })
      }
      hint={
        held
          ? t("panel.heldHint")
          : t(`panel.state.${computer?.state ?? "absent"}`)
      }
      held={held}
      taking={control.isPending}
      url={computerScreenUrl(computerId)}
      onTake={() =>
        control.mutate({ computerId, action: held ? "give" : "take" })
      }
      onClose={onClose}
    />
  );
}

export function ScreenPanel(props: AgentPanel | ComputerPanel) {
  return "agentId" in props ? (
    <AgentScreenPanel {...props} />
  ) : (
    <ComputerScreenPanel {...props} />
  );
}
