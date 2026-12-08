import {
  roomUnreadSchema,
  sidebarSchema,
  threadProjectSchema,
} from "@chagent/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

/** One workspace's rooms and members; shared by the sidebar and the search. */
export function sidebarQuery(workspaceId: string | undefined) {
  return {
    queryKey: ["sidebar", workspaceId],
    queryFn: () =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId ?? "")}/sidebar`,
        sidebarSchema,
      ),
    // Who is working and what is unread change without any click.
    refetchInterval: 4_000,
  };
}

export function useSidebar(workspaceId: string | undefined) {
  return useQuery({
    ...sidebarQuery(workspaceId),
    enabled: workspaceId !== undefined && workspaceId !== "",
  });
}

/** Unread of the rooms of every workspace, silenced rooms left out. */
export function useRoomUnread(): Readonly<Record<string, number>> {
  return (
    useQuery({
      queryKey: ["room-unread"],
      queryFn: () => api("/api/me/room-unread", roomUnreadSchema),
      refetchInterval: 5_000,
    }).data?.workspaces ?? {}
  );
}

/** The project whose conversation a thread is: asked only for a thread outside the sidebar. */
export function useThreadProject(threadId: string) {
  return useQuery({
    queryKey: ["thread-project", threadId],
    queryFn: () =>
      api(
        `/api/threads/${encodeURIComponent(threadId)}/project`,
        threadProjectSchema,
      ),
    retry: false,
  });
}
