import {
  mcpAccessSchema,
  mcpConnectSchema,
  mcpServerListSchema,
  mcpServerStatusSchema,
  type SetMcpAccess,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiVoid } from "../../lib/api.ts";

export function mcpPath(workspaceId: string, rest: string): string {
  return `/api/workspaces/${encodeURIComponent(workspaceId)}/${rest}`;
}

function serverPath(workspaceId: string, name: string, rest = ""): string {
  return mcpPath(workspaceId, `mcp-servers/${encodeURIComponent(name)}${rest}`);
}

/** Reloads everything the MCP page shows for a workspace. */
export function useReloadMcp(workspaceId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: ["mcp", workspaceId] });
}

export function useMcpServers(workspaceId: string) {
  return useQuery({
    queryKey: ["mcp", workspaceId, "servers"],
    queryFn: () =>
      api(mcpPath(workspaceId, "mcp-servers"), mcpServerListSchema),
    select: (data) => data.servers,
  });
}

export function useMcpAccess(workspaceId: string) {
  return useQuery({
    queryKey: ["mcp", workspaceId, "access"],
    queryFn: () => api(mcpPath(workspaceId, "mcp-access"), mcpAccessSchema),
    select: (data) => data.agents,
  });
}

/** Sets all the servers and tool permissions of one agent. */
export function useSetMcpAccess(workspaceId: string) {
  const reload = useReloadMcp(workspaceId);
  return useMutation({
    mutationFn: ({ memberId, mcp }: SetMcpAccess & { memberId: string }) =>
      api(
        mcpPath(workspaceId, `mcp-access/${encodeURIComponent(memberId)}`),
        mcpAccessSchema,
        { method: "PUT", body: { mcp } },
      ),
    onSuccess: reload,
  });
}

/** The member ids of every agent: a server added here is theirs by default. */
export function useAllAgents(workspaceId: string): string[] {
  return useMcpAccess(workspaceId).data?.map((agent) => agent.memberId) ?? [];
}

/**
 * Sends the human to the service's authorization page, when needed; from a
 * chat card, `messageId` brings them back to it.
 */
export function useConnectServer(workspaceId: string, messageId?: string) {
  const reload = useReloadMcp(workspaceId);
  return useMutation({
    mutationFn: (name: string) =>
      api(serverPath(workspaceId, name, "/connect"), mcpConnectSchema, {
        body: messageId ? { messageId } : {},
      }),
    onSuccess: async ({ url }) => {
      if (url) window.location.assign(url);
      else await reload();
    },
  });
}

export function useCheckServer(workspaceId: string) {
  const reload = useReloadMcp(workspaceId);
  return useMutation({
    mutationFn: (name: string) =>
      api(serverPath(workspaceId, name, "/check"), mcpServerStatusSchema, {
        body: {},
      }),
    onSettled: reload,
  });
}

export function useRemoveServer(workspaceId: string) {
  const reload = useReloadMcp(workspaceId);
  return useMutation({
    mutationFn: (name: string) => apiVoid(serverPath(workspaceId, name)),
    onSuccess: reload,
  });
}
