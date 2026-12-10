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
        // Wider screens show them beside the conversation, from the top bar.
        <span className="lg:hidden">
          <MemberStack members={members} workspaceId={workspaceId} />
        </span>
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
