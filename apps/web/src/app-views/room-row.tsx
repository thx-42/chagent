import type { Sidebar, SidebarRoom } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { UnreadBadge } from "../dms/unread-badge.tsx";
import { ButtonMenu, RightClickMenu } from "./menu.tsx";
import { moveRoom } from "./room-api.ts";
import { draggableAs, dropTarget } from "./room-drag.ts";
import { type Actions, editing, roomEntries } from "./room-entries.ts";
import { WorkingIcon } from "./working-icon.tsx";

export const linkClass =
  "flex min-h-[var(--touch)] min-w-0 items-center gap-2 rounded-sm px-2.5 text-sm font-medium text-ink-2 no-underline hover:bg-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:min-h-8";
export const dotsClass =
  "grid size-[var(--touch)] flex-none place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:size-7 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100 md:data-[state=open]:opacity-100";

function RoomName({
  workspaceId,
  room,
  members,
}: {
  workspaceId: string;
  room: SidebarRoom;
  members: Sidebar["members"];
}) {
  const { t } = useTranslation("rooms");
  return (
    <Link
      to="/w/$workspaceId/t/$threadId"
      params={{ workspaceId, threadId: room.mainThreadId }}
      draggable={false}
      className={`${linkClass} flex-1 ${room.unread > 0 && !room.muted ? "font-semibold text-ink" : ""} ${room.muted ? "opacity-60" : ""}`}
      activeProps={{ className: "bg-hover !text-ink" }}
    >
      <span
        aria-hidden="true"
        className="w-[17px] text-center text-[15px] text-ink-3"
      >
        #
      </span>
      <span className="truncate">{room.name ?? t("unnamed")}</span>
      {room.muted ? (
        <span
          role="img"
          title={t("muted")}
          aria-label={t("muted")}
          className="text-xs"
        >
          🔕
        </span>
      ) : null}
      <span className="flex-1" />
      <WorkingIcon ids={room.working} members={members} />
      {room.muted ? null : <UnreadBadge count={room.unread} />}
    </Link>
  );
}

/** A thread under its room; a right click renames or deletes it. */
function ThreadRow({
  workspaceId,
  thread,
  muted,
  members,
  actions,
}: {
  workspaceId: string;
  thread: SidebarRoom["threads"][number];
  muted: boolean;
  members: Sidebar["members"];
  actions: Actions;
}) {
  const { id, title } = thread;
  return (
    <li>
      <RightClickMenu
        entries={editing({ type: "thread", id, name: title }, actions)}
      >
        <Link
          to="/w/$workspaceId/t/$threadId"
          params={{ workspaceId, threadId: id }}
          draggable={false}
          className={`${linkClass} pl-[37px] text-[13px] font-normal md:min-h-7`}
          activeProps={{ className: "bg-hover !text-ink" }}
        >
          <span className="flex-1 truncate">{title}</span>
          <WorkingIcon ids={thread.working} members={members} />
          {muted ? null : <UnreadBadge count={thread.unread} />}
        </Link>
      </RightClickMenu>
    </li>
  );
}

/** A room and its threads, with its menu. */
export function RoomRow({
  workspaceId,
  sidebar,
  room,
  actions,
}: {
  workspaceId: string;
  sidebar: Sidebar;
  room: SidebarRoom;
  actions: Actions;
}) {
  const { t } = useTranslation("rooms");
  const entries = roomEntries(sidebar, room, actions);
  const dropBefore = dropTarget({
    room: (id) => {
      const { categoryId } = room;
      if (id === room.id) return;
      actions.change(() => moveRoom(id, { categoryId, beforeId: room.id }));
    },
  });
  return (
    <li {...dropBefore}>
      <RightClickMenu entries={entries}>
        <div
          className="group flex items-center gap-1"
          {...draggableAs("room", room.id)}
        >
          <RoomName
            workspaceId={workspaceId}
            room={room}
            members={sidebar.members}
          />
          <ButtonMenu
            label={t("roomRow.actions", {
              name: room.name ?? t("unnamed"),
            })}
            entries={entries}
            className={dotsClass}
          >
            ⋯
          </ButtonMenu>
        </div>
      </RightClickMenu>
      <ul className="flex flex-col gap-0.5 pl-4">
        {room.threads
          .filter((thread) => !thread.temporary)
          .map((thread) => (
            <ThreadRow
              key={thread.id}
              workspaceId={workspaceId}
              thread={thread}
              muted={room.muted}
              members={sidebar.members}
              actions={actions}
            />
          ))}
      </ul>
    </li>
  );
}
