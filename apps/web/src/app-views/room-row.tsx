import type { Sidebar, SidebarRoom } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { ButtonMenu, RightClickMenu } from "./menu.tsx";
import { moveRoom } from "./room-api.ts";
import { draggableAs, dropTarget } from "./room-drag.ts";
import { type Actions, roomEntries } from "./room-entries.ts";

export const linkClass =
  "flex min-h-[var(--touch)] min-w-0 items-center rounded-md px-2 py-1.5 text-sm hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:min-h-0";
export const dotsClass =
  "grid size-[var(--touch)] flex-none place-items-center rounded-sm text-muted hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:size-7 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100 md:data-[state=open]:opacity-100";

function RoomName({
  workspaceId,
  room,
}: {
  workspaceId: string;
  room: SidebarRoom;
}) {
  const threadId = room.threads[0]?.id;
  const className = `${linkClass} flex-1 font-semibold md:font-normal`;
  const label = <span className="truncate"># {room.name ?? "sans nom"}</span>;
  return threadId === undefined ? (
    <Link
      to="/w/$workspaceId"
      params={{ workspaceId }}
      draggable={false}
      className={className}
    >
      {label}
    </Link>
  ) : (
    <Link
      to="/w/$workspaceId/t/$threadId"
      params={{ workspaceId, threadId }}
      draggable={false}
      className={className}
    >
      {label}
    </Link>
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
            label={`Actions du salon ${room.name ?? "sans nom"}`}
            entries={entries}
            className={dotsClass}
          >
            ⋯
          </ButtonMenu>
        </div>
      </RightClickMenu>
      <ul className="flex flex-col gap-0.5 pl-4">
        {room.threads.map((thread) => (
          <li key={thread.id}>
            <Link
              to="/w/$workspaceId/t/$threadId"
              params={{ workspaceId, threadId: thread.id }}
              draggable={false}
              className={linkClass}
              activeProps={{ className: "bg-accent-soft text-accent" }}
            >
              <span className="truncate">{thread.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}
