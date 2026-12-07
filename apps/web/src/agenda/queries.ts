import {
  type AgendaItem,
  agendaSchema,
  type EventInput,
  plannedEventsSchema,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

const base = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}`;

export function useAgenda(workspaceId: string, from: Date, to: Date) {
  return useQuery<{ items: AgendaItem[] }>({
    queryKey: ["agenda", workspaceId, from.toISOString(), to.toISOString()],
    queryFn: () =>
      api(
        `${base(workspaceId)}/agenda?from=${from.toISOString()}&to=${to.toISOString()}`,
        agendaSchema,
      ),
    refetchInterval: 60_000,
  });
}

export function useEvents(workspaceId: string) {
  return useQuery({
    queryKey: ["agenda", workspaceId, "events"],
    queryFn: () =>
      api(`${base(workspaceId)}/planned-events`, plannedEventsSchema),
  });
}

/** Writes a new event, rewrites one (`id`), or deletes it (no `input`). */
export function useEventChange(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input?: EventInput }) => {
      if (id === undefined) {
        return api(`${base(workspaceId)}/planned-events`, plannedEventsSchema, {
          method: "POST",
          body: input,
        });
      }
      return api(
        `/api/planned-events/${encodeURIComponent(id)}`,
        plannedEventsSchema,
        {
          method: input ? "PUT" : "DELETE",
          ...(input && { body: input }),
        },
      );
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["agenda", workspaceId] }),
  });
}
