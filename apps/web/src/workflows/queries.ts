import {
  workflowDetailSchema,
  workflowProposalSchema,
  workflowRunsSchema,
  workflowsSchema,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiVoid } from "../lib/api.ts";

const base = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}`;

export function useWorkflows(workspaceId: string) {
  return useQuery({
    queryKey: ["workflows", workspaceId],
    queryFn: () => api(`${base(workspaceId)}/workflows`, workflowsSchema),
  });
}

export function useWorkflow(workspaceId: string, id: string | undefined) {
  return useQuery({
    queryKey: ["workflow", workspaceId, id],
    queryFn: () =>
      api(
        `${base(workspaceId)}/workflows/${encodeURIComponent(id ?? "")}`,
        workflowDetailSchema,
      ),
    enabled: id !== undefined,
  });
}

export function useWorkflowRuns(workspaceId: string, id: string | undefined) {
  return useQuery({
    queryKey: ["workflow-runs", workspaceId, id],
    queryFn: () =>
      api(
        `${base(workspaceId)}/workflows/${encodeURIComponent(id ?? "")}/runs`,
        workflowRunsSchema,
      ),
    enabled: id !== undefined,
  });
}

export function useProposal(workspaceId: string, id: string) {
  return useQuery({
    queryKey: ["workflow-proposal", workspaceId, id],
    queryFn: () =>
      api(
        `${base(workspaceId)}/workflow-proposals/${encodeURIComponent(id)}`,
        workflowProposalSchema,
      ),
  });
}

/** Accepting saves the proposal as a workflow, turned on. */
export function useDecideProposal(workspaceId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (decision: "accept" | "decline") => {
      const path = `${base(workspaceId)}/workflow-proposals/${encodeURIComponent(id)}/${decision}`;
      if (decision === "decline") {
        await apiVoid(path, { method: "POST", body: {} });
        return;
      }
      await api(path, workflowDetailSchema, { body: {} });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["workflow-proposal", workspaceId, id],
      });
      await queryClient.invalidateQueries({
        queryKey: ["workflows", workspaceId],
      });
    },
  });
}
