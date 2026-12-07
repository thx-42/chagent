import {
  type CreateProject,
  type Machine,
  machinesSchema,
  projectSchema,
  projectsSchema,
} from "@chagent/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "../lib/api.ts";

const base = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/projects`;

export function useProjects(workspaceId: string) {
  return useQuery({
    queryKey: ["projects", workspaceId],
    queryFn: () => api(base(workspaceId), projectsSchema),
  });
}

/**
 * The machines of the instance. Only an administrator may list them: for
 * anyone else the list is empty, and projects run on this server.
 */
export function useMachines() {
  return useQuery({
    queryKey: ["machines"],
    queryFn: async (): Promise<Machine[]> => {
      try {
        return (await api("/api/instance/machines", machinesSchema)).machines;
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) return [];
        throw error;
      }
    },
  });
}

export function useCreateProject(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateProject) =>
      api(base(workspaceId), projectSchema, { method: "POST", body }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["projects", workspaceId],
      });
    },
  });
}
