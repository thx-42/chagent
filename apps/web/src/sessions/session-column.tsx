import type { SidebarMember } from "@felis/shared";
import { useTranslation } from "react-i18next";
import { MembersList } from "../app-views/members-list.tsx";
import { DmProfile } from "../dms/dm-profile.tsx";
import { SessionPanel } from "./session-panel.tsx";
import { useSideView } from "./side-view.ts";

/** What the column is called, for those who cannot see it. */
export function useSideLabel(): string {
  const { t } = useTranslation("shell");
  const { view } = useSideView();
  return t(`side.${view}`);
}

/** Beside a conversation: its sessions, or the agents one talks with. */
export function SessionColumn({
  workspaceId,
  channelId,
  threadId,
  agentId,
  members,
}: {
  workspaceId: string;
  channelId: string;
  threadId: string;
  /** In a private chat. */
  agentId?: string | undefined;
  /** In a room. */
  members: readonly SidebarMember[];
}) {
  const { view } = useSideView();
  if (view === "sessions") {
    return (
      <SessionPanel
        workspaceId={workspaceId}
        channelId={channelId}
        threadId={threadId}
      />
    );
  }
  return agentId === undefined ? (
    <MembersList members={members} workspaceId={workspaceId} />
  ) : (
    <DmProfile agentId={agentId} />
  );
}
