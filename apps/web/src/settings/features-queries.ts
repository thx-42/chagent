import {
  type WorkspaceFeatures,
  workspaceFeaturesSchema,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

const path = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/features`;

/** The optional parts of a workspace; the code mode is off until it is wanted (D-184). */
export function useWorkspaceFeatures(workspaceId: string) {
  return useQuery({
    queryKey: ["workspace-features", workspaceId],
    queryFn: () => api(path(workspaceId), workspaceFeaturesSchema),
    enabled: workspaceId !== "",
    staleTime: 60_000,
  });
}

/** Whether the workspace shows the code mode: false while it is not known yet. */
export function useCodeMode(workspaceId: string): boolean {
  return useWorkspaceFeatures(workspaceId).data?.code === true;
}

export function useSetCodeMode(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: boolean) =>
      api(path(workspaceId), workspaceFeaturesSchema, {
        method: "PUT",
        body: { code } satisfies WorkspaceFeatures,
      }),
    onSuccess: (features) =>
      queryClient.setQueryData(["workspace-features", workspaceId], features),
  });
}
