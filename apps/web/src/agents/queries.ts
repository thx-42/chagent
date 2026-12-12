import {
  type AgentDelegate,
  agentBannerSchema,
  agentDetailSchema,
  agentsSchema,
  delegateSettingsSchema,
  type UpdateAgent,
  updateAgentSchema,
} from "@felis/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiBinary, apiVoid } from "../lib/api.ts";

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

/** The owner of a personal agent lets it answer other humans, or not. */
export function useSetAnswersOthers(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (answersOthers: boolean) =>
      apiVoid(`/api/agents/${encodeURIComponent(agentId)}/answers-others`, {
        method: "PUT",
        body: { answersOthers },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["agent", agentId] });
      await queryClient.invalidateQueries({ queryKey: ["agents"] });
      await queryClient.invalidateQueries({ queryKey: ["sidebar"] });
    },
  });
}

export function useAgentBanner(agentId: string) {
  const queryClient = useQueryClient();
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["agent", agentId] });
    await queryClient.invalidateQueries({ queryKey: ["agents"] });
    await queryClient.invalidateQueries({ queryKey: ["sidebar"] });
  };
  const upload = useMutation({
    mutationFn: (file: File) =>
      apiBinary(
        `/api/agents/${encodeURIComponent(agentId)}/banner`,
        agentBannerSchema,
        { method: "PUT", body: file, contentType: file.type },
      ),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: () =>
      api(
        `/api/agents/${encodeURIComponent(agentId)}/banner`,
        agentBannerSchema,
        { method: "DELETE" },
      ),
    onSuccess: invalidate,
  });
  return { upload, remove };
}

export function useSetDelegates(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (delegates: AgentDelegate[]) =>
      api(
        `/api/agents/${encodeURIComponent(agentId)}/delegates`,
        delegateSettingsSchema,
        { method: "PUT", body: { delegates } },
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["agent", agentId] }),
  });
}

/** Validates the form payload against the server contract. */
export function parseUpdate(body: UpdateAgent) {
  return updateAgentSchema.safeParse(body);
}
