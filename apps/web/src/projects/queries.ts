import {
  type CreateProject,
  type Machine,
  machinesSchema,
  projectSchema,
  projectStatsSchema,
  projectsSchema,
  type UpdateProject,
  z,
} from "@felis/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api, apiVoid } from "../lib/api.ts";

const base = (workspaceId: string) =>
  `/api/workspaces/${encodeURIComponent(workspaceId)}/projects`;

export function useProjects(workspaceId: string) {
  return useQuery({
    queryKey: ["projects", workspaceId],
    queryFn: () => api(base(workspaceId), projectsSchema),
    enabled: workspaceId !== "",
  });
}

/** Under the projects' key: starting or stopping one reads its figures again. */
export function useProjectStats(workspaceId: string, projectId: string) {
  return useQuery({
    queryKey: ["projects", workspaceId, projectId, "stats"],
    queryFn: () =>
      api(
        `${base(workspaceId)}/${encodeURIComponent(projectId)}/stats`,
        projectStatsSchema,
      ),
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

const powerReplySchema = z.object({ project: projectSchema });

function useInvalidate(workspaceId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: ["projects", workspaceId] });
}

function usePower(workspaceId: string, action: "start" | "stop") {
  const invalidate = useInvalidate(workspaceId);
  return useMutation({
    mutationFn: (projectId: string) =>
      api(
        `${base(workspaceId)}/${encodeURIComponent(projectId)}/${action}`,
        powerReplySchema,
        { method: "POST", body: {} },
      ),
    onSettled: invalidate,
  });
}

export const useStartProject = (workspaceId: string) =>
  usePower(workspaceId, "start");

export const useStopProject = (workspaceId: string) =>
  usePower(workspaceId, "stop");

export function useUpdateProject(workspaceId: string, projectId: string) {
  const invalidate = useInvalidate(workspaceId);
  return useMutation({
    mutationFn: (body: UpdateProject) =>
      api(
        `${base(workspaceId)}/${encodeURIComponent(projectId)}`,
        projectSchema,
        {
          method: "PATCH",
          body,
        },
      ),
    onSuccess: invalidate,
  });
}

function useLifecycle(workspaceId: string, action: "archive" | "restore") {
  const invalidate = useInvalidate(workspaceId);
  return useMutation({
    mutationFn: (projectId: string) =>
      api(
        `${base(workspaceId)}/${encodeURIComponent(projectId)}/${action}`,
        powerReplySchema,
        { method: "POST", body: {} },
      ),
    onSuccess: invalidate,
  });
}

export const useArchiveProject = (workspaceId: string) =>
  useLifecycle(workspaceId, "archive");

export const useRestoreProject = (workspaceId: string) =>
  useLifecycle(workspaceId, "restore");

/** Deletes a project; the server wants its exact name as confirmation. */
export function useDeleteProject(workspaceId: string) {
  const invalidate = useInvalidate(workspaceId);
  return useMutation({
    mutationFn: (project: { id: string; name: string }) =>
      apiVoid(`${base(workspaceId)}/${encodeURIComponent(project.id)}`, {
        method: "DELETE",
        body: { confirm: project.name },
      }),
    onSuccess: invalidate,
  });
}
