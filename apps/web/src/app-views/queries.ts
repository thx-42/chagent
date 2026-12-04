import { sidebarSchema } from "@chagent/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

export function useSidebar(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ["sidebar", workspaceId],
    queryFn: () =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId ?? "")}/sidebar`,
        sidebarSchema,
      ),
    enabled: workspaceId !== undefined && workspaceId !== "",
  });
}
