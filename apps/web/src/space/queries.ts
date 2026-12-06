import { workspaceSchema } from "@chagent/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

/** One's own space: opened by the server the first time it is asked for. */
export function useSpace() {
  return useQuery({
    queryKey: ["space"],
    queryFn: () => api("/api/me/space", workspaceSchema, { body: {} }),
    staleTime: Number.POSITIVE_INFINITY,
  }).data;
}
