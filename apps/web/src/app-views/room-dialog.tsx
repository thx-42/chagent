import { useParams } from "@tanstack/react-router";
import {
  NewCategoryDialog,
  NewRoomDialog,
  NewThreadDialog,
} from "./create-dialogs.tsx";
import { DeleteDialog, RenameDialog } from "./edit-dialogs.tsx";
import { useSidebar } from "./queries.ts";
import type { Target } from "./room-api.ts";

export type RoomDialogRequest =
  | { kind: "thread"; roomId?: string }
  | { kind: "room"; categoryId: string | null }
  | { kind: "category" }
  | { kind: "rename"; target: Target }
  | { kind: "delete"; target: Target };

/** The dialog asked for by a menu, if any. */
export function RoomDialog({
  workspaceId,
  request,
  onClose,
}: {
  workspaceId: string;
  request: RoomDialogRequest | undefined;
  onClose: () => void;
}) {
  const sidebar = useSidebar(workspaceId).data;
  const { threadId } = useParams({ strict: false });
  if (request === undefined || sidebar === undefined) return null;
  const common = { workspaceId, sidebar, onClose };
  switch (request.kind) {
    case "thread": {
      // The room asked for, else the one being read, else the first.
      const reading = sidebar.rooms.find((room) =>
        room.threads.some((thread) => thread.id === threadId),
      );
      const roomId = request.roomId ?? reading?.id ?? sidebar.rooms[0]?.id;
      if (roomId === undefined) return null;
      return <NewThreadDialog {...common} roomId={roomId} />;
    }
    case "room":
      return <NewRoomDialog {...common} categoryId={request.categoryId} />;
    case "category":
      return <NewCategoryDialog {...common} />;
    case "rename":
      return <RenameDialog {...common} target={request.target} />;
    case "delete":
      return <DeleteDialog {...common} target={request.target} />;
  }
}
