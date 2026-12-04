import {
  type CreateRoom,
  type CreateRoomCategory,
  createdRoomSchema,
  createRoomCategorySchema,
  createRoomSchema,
  createThreadSchema,
  type MoveRoom,
  moveRoomCategorySchema,
  moveRoomSchema,
  renameSchema,
  roomCategorySchema,
  threadSchema,
} from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, apiVoid } from "../lib/api.ts";

/** What can be renamed, moved or deleted in the room list. */
export type Target = {
  type: "room" | "category";
  id: string;
  name: string;
};

const encoded = encodeURIComponent;

function path(target: Pick<Target, "type" | "id">): string {
  const base = target.type === "room" ? "rooms" : "room-categories";
  return `/api/${base}/${encoded(target.id)}`;
}

export const rename = (target: Target, name: string) =>
  apiVoid(path(target), {
    method: "PATCH",
    body: renameSchema.parse({ name }),
  });

export const remove = (target: Target) => apiVoid(path(target));

export const moveRoom = (id: string, move: MoveRoom) =>
  apiVoid(`${path({ type: "room", id })}/move`, {
    method: "POST",
    body: moveRoomSchema.parse(move),
  });

export const moveCategory = (id: string, beforeId: string | null) =>
  apiVoid(`${path({ type: "category", id })}/move`, {
    method: "POST",
    body: moveRoomCategorySchema.parse({ beforeId }),
  });

export const createThread = (roomId: string, title: string) =>
  api(`/api/channels/${encoded(roomId)}/threads`, threadSchema, {
    body: createThreadSchema.parse({ title }),
  });

export const createRoom = (workspaceId: string, input: CreateRoom) =>
  api(`/api/workspaces/${encoded(workspaceId)}/rooms`, createdRoomSchema, {
    body: createRoomSchema.parse(input),
  });

export const createCategory = (
  workspaceId: string,
  input: CreateRoomCategory,
) =>
  api(
    `/api/workspaces/${encoded(workspaceId)}/room-categories`,
    roomCategorySchema,
    { body: createRoomCategorySchema.parse(input) },
  );

/** Runs a change to the rooms, then reloads the list before going on. */
export function useSidebarMutation<T>(
  workspaceId: string,
  onDone?: (result: T) => unknown,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: () => Promise<T>) => change(),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({
        queryKey: ["sidebar", workspaceId],
      });
      await onDone?.(result);
    },
  });
}
