import {
  type AddOfficial,
  mcpServersSchema,
  officialsSchema,
  registryDraftSchema,
  registrySearchSchema,
} from "@chagent/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api.ts";
import { mcpPath, useReloadMcp } from "./queries.ts";

/** The official servers the catalog can install. */
export function useOfficials(workspaceId: string) {
  return useQuery({
    queryKey: ["mcp", workspaceId, "officials"],
    queryFn: () => api(mcpPath(workspaceId, "mcp-officials"), officialsSchema),
    select: (data) => data.officials,
  });
}

export function useAddOfficial(workspaceId: string) {
  const reload = useReloadMcp(workspaceId);
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: AddOfficial }) =>
      api(
        mcpPath(workspaceId, `mcp-officials/${encodeURIComponent(id)}`),
        mcpServersSchema,
        { method: "POST", body: input },
      ),
    onSuccess: reload,
  });
}

export function useRegistry(workspaceId: string, query: string) {
  return useQuery({
    queryKey: ["mcp", workspaceId, "registry", query],
    queryFn: () =>
      api(
        mcpPath(workspaceId, `mcp-registry?q=${encodeURIComponent(query)}`),
        registrySearchSchema,
      ),
  });
}

/** Turns a registry entry into a prefilled custom form. */
export function useRegistryDraft(workspaceId: string) {
  return useMutation({
    mutationFn: (name: string) =>
      api(
        mcpPath(
          workspaceId,
          `mcp-registry-draft?name=${encodeURIComponent(name)}`,
        ),
        registryDraftSchema,
      ),
  });
}
