import {
  type ProviderLimits,
  providerUsageListSchema,
  type WorkspaceLimits,
  workspaceLimitsViewSchema,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

const base = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}`;

/** The workspace's resource limits and what its started projects take (D-138). */
export function useWorkspaceLimits(workspaceId: string) {
  return useQuery({
    queryKey: ["workspace-limits", workspaceId],
    queryFn: () =>
      api(`${base(workspaceId)}/limits`, workspaceLimitsViewSchema),
    enabled: workspaceId !== "",
  });
}

export function useSetWorkspaceLimits(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (limits: WorkspaceLimits) =>
      api(`${base(workspaceId)}/limits`, workspaceLimitsViewSchema, {
        method: "PUT",
        body: limits,
      }),
    onSuccess: (view) => {
      queryClient.setQueryData(["workspace-limits", workspaceId], view);
      queryClient.invalidateQueries({ queryKey: ["vm-usage", workspaceId] });
    },
  });
}

/** Each provider's tokens this month, its cap and its prices. */
export function useProviderUsage(workspaceId: string) {
  return useQuery({
    queryKey: ["providers", workspaceId, "usage"],
    queryFn: () =>
      api(`${base(workspaceId)}/provider-usage`, providerUsageListSchema),
  });
}

export function useSetProviderLimits(workspaceId: string, providerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (limits: ProviderLimits) =>
      api(
        `${base(workspaceId)}/providers/${encodeURIComponent(providerId)}/limits`,
        providerUsageListSchema,
        { method: "PUT", body: limits },
      ),
    onSuccess: (list) =>
      queryClient.setQueryData(["providers", workspaceId, "usage"], list),
  });
}
