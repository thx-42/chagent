import {
  memoriesSchema,
  memoryPreviewSchema,
  memorySchema,
  type SaveMemory,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiVoid } from "../lib/api.ts";

const base = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}`;

export function useMemories(workspaceId: string, owner: string | null) {
  return useQuery({
    queryKey: ["memories", workspaceId, owner],
    queryFn: () =>
      api(
        `${base(workspaceId)}/memories${owner ? `?owner=${encodeURIComponent(owner)}` : ""}`,
        memoriesSchema,
      ),
    refetchInterval: 10_000,
  });
}

export function useMemoryPreview(workspaceId: string, agentMemberId: string) {
  return useQuery({
    queryKey: ["memory-preview", workspaceId, agentMemberId],
    queryFn: () =>
      api(
        `${base(workspaceId)}/memory-preview?agent=${encodeURIComponent(agentMemberId)}`,
        memoryPreviewSchema,
      ),
    enabled: agentMemberId !== "",
    refetchInterval: 10_000,
  });
}

function useRefresh(workspaceId: string) {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({
      queryKey: ["memories", workspaceId],
    });
    await queryClient.invalidateQueries({
      queryKey: ["memory-preview", workspaceId],
    });
  };
}

/** Creates (no id) or changes a memory. */
export function useSaveMemory(workspaceId: string) {
  const refresh = useRefresh(workspaceId);
  return useMutation({
    mutationFn: (input: { id?: string; data: SaveMemory }) =>
      api(
        input.id
          ? `${base(workspaceId)}/memories/${encodeURIComponent(input.id)}`
          : `${base(workspaceId)}/memories`,
        memorySchema,
        { method: input.id ? "PUT" : "POST", body: input.data },
      ),
    onSettled: refresh,
  });
}

export function useForgetMemory(workspaceId: string) {
  const refresh = useRefresh(workspaceId);
  return useMutation({
    mutationFn: (id: string) =>
      apiVoid(`${base(workspaceId)}/memories/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
    onSettled: refresh,
  });
}
