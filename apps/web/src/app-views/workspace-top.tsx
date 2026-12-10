import { useTranslation } from "react-i18next";
import { wovenClass } from "../ui/woven.ts";
import { CreateMenu } from "./create-menu.tsx";
import { ModeSwitch } from "./mode-switch.tsx";
import { WorkspaceFaceButton } from "./workspace-face-button.tsx";

/** The head of a workspace's column: who it is, and talking or coding. */
export function WorkspaceTop({
  workspaceId,
  name,
  mode,
}: {
  workspaceId: string;
  name: string;
  mode: "chat" | "code";
}) {
  const { t } = useTranslation("rooms");
  return (
    <>
      <header
        className={`${wovenClass} flex h-[76px] flex-none items-center gap-2.5 border-b border-line pl-[18px] pr-3.5`}
      >
        <WorkspaceFaceButton workspaceId={workspaceId} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold tracking-[-0.01em]">
            {name}
          </h2>
          <p className="text-xs text-ink-3">{t("spaces.workspace")}</p>
        </div>
        <CreateMenu workspaceId={workspaceId} />
      </header>
      <ModeSwitch
        workspaceId={workspaceId}
        mode={mode}
        className="mx-2.5 mt-3 flex-none"
      />
    </>
  );
}
