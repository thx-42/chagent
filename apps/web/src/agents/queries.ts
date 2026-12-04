import {
  agentDetailSchema,
  agentsSchema,
  type UpdateAgent,
  updateAgentSchema,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

export function useAgents() {
  return useQuery({
    queryKey: ["agents"],
    queryFn: () => api("/api/agents", agentsSchema),
  });
}

export function useAgent(agentId: string | undefined) {
  return useQuery({
    queryKey: ["agent", agentId],
    queryFn: () =>
      api(
        `/api/agents/${encodeURIComponent(agentId ?? "")}`,
        agentDetailSchema,
      ),
    enabled: agentId !== undefined && agentId !== "",
  });
}

export function useUpdateAgent(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateAgent) =>
      api(`/api/agents/${encodeURIComponent(agentId)}`, agentDetailSchema, {
        method: "PUT",
        body,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["agent", agentId] });
      await queryClient.invalidateQueries({ queryKey: ["agents"] });
      await queryClient.invalidateQueries({ queryKey: ["sidebar"] });
    },
  });
}

/** Validates the form payload against the server contract. */
export function parseUpdate(body: UpdateAgent) {
  return updateAgentSchema.safeParse(body);
}
