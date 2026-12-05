import {
  agentSecretsSchema,
  agentSecretViewSchema,
  type SaveAgentSecret,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiVoid } from "../lib/api.ts";

const base = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/agent-secrets`;

export function useAgentSecrets(workspaceId: string) {
  return useQuery({
    queryKey: ["agent-secrets", workspaceId],
    queryFn: () => api(base(workspaceId), agentSecretsSchema),
    enabled: workspaceId !== "",
  });
}

function useRefresh(workspaceId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: ["agent-secrets", workspaceId] });
}

/** Creates or changes a login; its value is only ever sent, never read. */
export function useSaveAgentSecret(workspaceId: string) {
  const refresh = useRefresh(workspaceId);
  return useMutation({
    mutationFn: (input: { name: string; data: SaveAgentSecret }) =>
      api(
        `${base(workspaceId)}/${encodeURIComponent(input.name)}`,
        agentSecretViewSchema,
        { method: "PUT", body: input.data },
      ),
    onSettled: refresh,
  });
}

export function useDeleteAgentSecret(workspaceId: string) {
  const refresh = useRefresh(workspaceId);
  return useMutation({
    mutationFn: (name: string) =>
      apiVoid(`${base(workspaceId)}/${encodeURIComponent(name)}`, {
        method: "DELETE",
      }),
    onSettled: refresh,
  });
}
