import type { Sidebar } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { wovenClass } from "../ui/woven.ts";
import { SpaceLinks } from "../workflows/space-links.tsx";
import { RoomGroups } from "./room-groups.tsx";

export function WorkspaceSidebar({
  workspaceId,
  workspaceName,
  sidebar,
}: {
  workspaceId: string;
  workspaceName: string;
  sidebar: Sidebar | undefined;
}) {
  const { t } = useTranslation("rooms");
  return (
    <div className="flex min-h-full flex-col bg-bg">
      <header className={`${wovenClass} flex-none border-b border-line p-4`}>
        <h2 className="truncate text-lg font-bold leading-tight">
          {workspaceName}
        </h2>
        <p className="text-xs text-muted">{t("spaces.workspace")}</p>
      </header>
      <nav
        aria-label={t("navLabel")}
        className="flex flex-1 flex-col gap-4 p-3"
      >
        <SpaceLinks workspaceId={workspaceId} />
        <RoomGroups workspaceId={workspaceId} sidebar={sidebar} />
      </nav>
    </div>
  );
}
