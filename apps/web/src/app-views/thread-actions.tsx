import type { SidebarMember } from "@felis/shared";
import { SessionActions } from "../sessions/session-actions.tsx";
import { SessionDrawer } from "../sessions/session-drawer.tsx";
import { MemberStack } from "./member-stack.tsx";

/** At the end of a conversation's header. */
export function ThreadActions({
  workspaceId,
  threadId,
  channelId,
  members,
  temporary,
}: {
  workspaceId: string;
  threadId: string;
  channelId: string | undefined;
  /** Who is in the room; absent in a private chat. */
  members: SidebarMember[] | undefined;
  temporary: boolean;
}) {
  return (
    <>
      {members === undefined ? null : (
        <MemberStack members={members} workspaceId={workspaceId} />
      )}
      {channelId === undefined ? null : (
        <SessionDrawer
          workspaceId={workspaceId}
          channelId={channelId}
          threadId={threadId}
        />
      )}
      {temporary ? null : (
        <SessionActions workspaceId={workspaceId} threadId={threadId} />
      )}
    </>
  );
}
