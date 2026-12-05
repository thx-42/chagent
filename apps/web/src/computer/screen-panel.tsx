import { useRef } from "react";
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

type Common = {
  onClose: () => void;
  /** Its size and edges where it is placed: beside the messages by default. */
  className?: string;
};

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
  className = "md:w-[520px] md:border-l",
}: {
  title: string;
  hint: string;
  held: boolean;
  taking: boolean;
  url: string;
  onTake: () => void;
  onClose: () => void;
  className?: string;
}) {
  const { t } = useTranslation("computer");
  const frame = useRef<HTMLDivElement>(null);
  return (
    <aside
      aria-label={t("panel.screenLabel")}
      className={`flex min-h-0 flex-none flex-col border-line bg-bg ${className}`}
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
      <div ref={frame} className="m-3 aspect-[16/10] border border-ink">
        <Screen url={url} control={held} className="h-full w-full" />
      </div>
    </aside>
  );
}

/** The agent's screen beside the conversation, with the take-over controls. */
function AgentScreenPanel({
  agentId,
  agentName,
  onClose,
  className,
}: AgentPanel) {
  const { t } = useTranslation("computer");
  const status = useComputer(agentId).data;
  const control = useComputerControl(agentId);
  const held = status?.takenOver ?? false;
  return (
    <ScreenPanelView
      title={
        held
          ? t("panel.held", { name: agentName })
          : t("panel.title", { name: agentName })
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
      {...(className === undefined ? {} : { className })}
    />
  );
}

/** A workspace computer's screen, shared by its agents. */
function ComputerScreenPanel({
  computerId,
  computerName,
  workspaceId,
  onClose,
  className,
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
      {...(className === undefined ? {} : { className })}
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
