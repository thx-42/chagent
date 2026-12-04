import type { RoomCategory, Sidebar, SidebarRoom } from "@chagent/shared";
import type { MenuEntry } from "./menu.tsx";
import { moveCategory, moveRoom, type Target } from "./room-api.ts";
import type { RoomDialogRequest } from "./room-dialog.tsx";

export type Actions = {
  ask: (request: RoomDialogRequest) => void;
  change: (change: () => Promise<void>) => void;
  /** Opens a temporary thread beside this conversation. */
  temporary: (threadId: string) => void;
};

/**
 * Where to put `id` to move it one step: before which sibling (`null`: last).
 * `undefined` when it is already at that end.
 */
export function step(
  ids: readonly string[],
  id: string,
  by: -1 | 1,
): string | null | undefined {
  const at = ids.indexOf(id);
  if (at === -1 || at + by < 0 || at + by >= ids.length) return undefined;
  return by === -1 ? (ids[at - 1] ?? null) : (ids[at + 2] ?? null);
}

function arrows(
  ids: readonly string[],
  id: string,
  move: (beforeId: string | null) => void,
): MenuEntry[] {
  return ([-1, 1] as const).map((by) => {
    const beforeId = step(ids, id, by);
    return {
      label: by === -1 ? "Monter" : "Descendre",
      disabled: beforeId === undefined,
      onSelect: () => {
        if (beforeId !== undefined) move(beforeId);
      },
    };
  });
}

export function editing(target: Target, { ask }: Actions): MenuEntry[] {
  return [
    { label: "Renommer", onSelect: () => ask({ kind: "rename", target }) },
    {
      label: "Supprimer",
      danger: true,
      onSelect: () => ask({ kind: "delete", target }),
    },
  ];
}

export function roomEntries(
  sidebar: Sidebar,
  room: SidebarRoom,
  actions: Actions,
): MenuEntry[] {
  const { id, categoryId } = room;
  const siblings = sidebar.rooms
    .filter((other) => other.categoryId === categoryId)
    .map((other) => other.id);
  const move = (to: string | null, beforeId: string | null) =>
    actions.change(() => moveRoom(id, { categoryId: to, beforeId }));
  const places = [{ id: null, name: "Sans catégorie" }, ...sidebar.categories];
  return [
    {
      label: "Fil temporaire",
      onSelect: () => actions.temporary(room.mainThreadId),
    },
    {
      label: "Modifier",
      onSelect: () => actions.ask({ kind: "edit", roomId: id }),
    },
    {
      label: "Déplacer vers",
      entries: places.map((place) => ({
        label: place.name,
        disabled: place.id === categoryId,
        onSelect: () => move(place.id, null),
      })),
    },
    ...arrows(siblings, id, (beforeId) => move(categoryId, beforeId)),
    ...editing({ type: "room", id, name: room.name ?? "sans nom" }, actions),
  ];
}

export function categoryEntries(
  sidebar: Sidebar,
  category: RoomCategory,
  actions: Actions,
): MenuEntry[] {
  const { id, name } = category;
  const ids = sidebar.categories.map((other) => other.id);
  return [
    {
      label: "Nouveau salon ici",
      onSelect: () => actions.ask({ kind: "room", categoryId: id }),
    },
    ...arrows(ids, id, (beforeId) =>
      actions.change(() => moveCategory(id, beforeId)),
    ),
    ...editing({ type: "category", id, name }, actions),
  ];
}
