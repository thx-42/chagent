import {
  meSchema,
  providerModelsSchema,
  providerSchema,
  z,
} from "@chagent/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () => api("/api/me", meSchema),
  });
}

export function useProviders(workspaceId: string) {
  return useQuery({
    queryKey: ["providers", workspaceId],
    queryFn: () =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/providers`,
        z.array(providerSchema),
      ),
  });
}

export function useModels(providerId: string | undefined) {
  return useQuery({
    queryKey: ["models", providerId],
    queryFn: () =>
      api(
        `/api/providers/${encodeURIComponent(providerId ?? "")}/models`,
        providerModelsSchema,
      ),
    enabled: providerId !== undefined,
  });
}
