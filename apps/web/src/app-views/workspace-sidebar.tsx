import type { Sidebar } from "@felis/shared";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { SpaceLinks } from "../workflows/space-links.tsx";
import { RoomGroups } from "./room-groups.tsx";
import { WorkspaceTop } from "./workspace-top.tsx";

export function WorkspaceSidebar({
  workspaceId,
  workspaceName,
  workspaceColor,
  mode = "chat",
  sidebar,
}: {
  workspaceId: string;
  workspaceName: string;
  /** Faded behind the name (D-146). */
  workspaceColor?: string | undefined;
  /** The projects pages belong to the code mode. */
  mode?: "chat" | "code";
  sidebar: Sidebar | undefined;
}) {
  const { t } = useTranslation("rooms");
  return (
    <div
      className="flex min-h-full flex-col bg-panel"
      style={
        workspaceColor ? ({ "--ws": workspaceColor } as CSSProperties) : {}
      }
    >
      <WorkspaceTop
        workspaceId={workspaceId}
        name={workspaceName}
        mode={mode}
      />
      <nav
        aria-label={t("navLabel")}
        className="flex flex-1 flex-col gap-4 px-2.5 py-3"
      >
        <SpaceLinks workspaceId={workspaceId} />
        <RoomGroups workspaceId={workspaceId} sidebar={sidebar} />
      </nav>
    </div>
  );
}
