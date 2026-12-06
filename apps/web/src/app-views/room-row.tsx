import type { Sidebar, SidebarRoom } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ButtonMenu, RightClickMenu } from "./menu.tsx";
import { moveRoom } from "./room-api.ts";
import { draggableAs, dropTarget } from "./room-drag.ts";
import { type Actions, editing, roomEntries } from "./room-entries.ts";

export const linkClass =
  "flex min-h-[var(--touch)] min-w-0 items-center rounded-sm border border-transparent px-2 py-1.5 text-sm no-underline hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:min-h-0";
export const dotsClass =
  "grid size-[var(--touch)] flex-none place-items-center rounded-sm text-muted hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:size-7 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100 md:data-[state=open]:opacity-100";

function RoomName({
  workspaceId,
  room,
}: {
  workspaceId: string;
  room: SidebarRoom;
}) {
  const { t } = useTranslation("rooms");
  return (
    <Link
      to="/w/$workspaceId/t/$threadId"
      params={{ workspaceId, threadId: room.mainThreadId }}
      draggable={false}
      className={`${linkClass} flex-1 font-semibold`}
      activeProps={{ className: "!border-accent bg-accent-soft" }}
    >
      <span className="truncate"># {room.name ?? t("unnamed")}</span>
    </Link>
  );
}

/** A thread under its room; a right click renames or deletes it. */
function ThreadRow({
  workspaceId,
  thread,
  actions,
}: {
  workspaceId: string;
  thread: SidebarRoom["threads"][number];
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
          className={`${linkClass} text-muted`}
          activeProps={{ className: "!border-accent bg-accent-soft !text-ink" }}
        >
          <span className="truncate">↳ {title}</span>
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
          <RoomName workspaceId={workspaceId} room={room} />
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
              actions={actions}
            />
          ))}
      </ul>
    </li>
  );
}
