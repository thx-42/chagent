import {
  type MyPresence,
  myPresenceSchema,
  type PresenceChoice,
  statusesSchema,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "../lib/api.ts";

const beatMs = 30_000;
const mineKey = ["presence", "me"];

/** The status of every member of the workspace, by member id. */
export function useStatuses(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ["presence", "statuses", workspaceId],
    queryFn: () =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId ?? "")}/statuses`,
        statusesSchema,
      ),
    enabled: workspaceId !== undefined,
    refetchInterval: 5_000,
  }).data?.statuses;
}

/**
 * Says every half minute that this page is open, and whether its human
 * touched it since: that is what turns them idle after ten minutes.
 */
export function usePresenceBeat() {
  const queryClient = useQueryClient();
  useEffect(() => {
    let active = true;
    const touch = () => {
      active = true;
    };
    const beat = () => {
      const body = { active };
      active = false;
      api("/api/me/presence", myPresenceSchema, { method: "POST", body }).then(
        (mine) => {
          const before = queryClient.getQueryData<MyPresence>(mineKey);
          queryClient.setQueryData(mineKey, mine);
          // Coming back shows in the member list at once.
          if (before?.status !== mine.status) {
            queryClient.invalidateQueries({
              queryKey: ["presence", "statuses"],
            });
          }
        },
        // A missed beat is made up by the next one; keep its activity.
        () => {
          active ||= body.active;
        },
      );
    };
    const events = ["pointerdown", "pointermove", "keydown"] as const;
    for (const event of events) window.addEventListener(event, touch);
    beat();
    const timer = window.setInterval(beat, beatMs);
    return () => {
      window.clearInterval(timer);
      for (const event of events) window.removeEventListener(event, touch);
    };
  }, [queryClient]);
}

/** One's own status and choice, kept up to date by the beats. */
export function useMyPresence() {
  const queryClient = useQueryClient();
  const mine = useQuery({
    queryKey: mineKey,
    queryFn: () =>
      api("/api/me/presence", myPresenceSchema, {
        method: "POST",
        body: { active: true },
      }),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const choose = useMutation({
    mutationFn: (choice: PresenceChoice) =>
      api("/api/me/presence", myPresenceSchema, {
        method: "PUT",
        body: { choice },
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(mineKey, data);
      return queryClient.invalidateQueries({
        queryKey: ["presence", "statuses"],
      });
    },
  });
  return { mine: mine.data, choose };
}

/** The status of every agent one can reach, by agent id. */
export function useAgentStatuses() {
  return useQuery({
    queryKey: ["presence", "statuses", "agents"],
    queryFn: () => api("/api/me/agent-statuses", statusesSchema),
    refetchInterval: 5_000,
  }).data?.statuses;
}
